import asyncio
import time
from datetime import UTC, datetime, timedelta
from email.utils import format_datetime

import httpx
import pytest

from app.intelligence.adsblol import RegionalAircraftProvider, retry_delay
from app.intelligence.aircraft_quota import AircraftQuota
from app.intelligence.aircraft_regions import RegionalAircraftService
from app.intelligence.aviation import BoundingBox
from app.intelligence.providers import ProviderError
from app.intelligence.service import Settings


def box(lat, lon):
    return BoundingBox(
        south=lat - 2,
        north=lat + 2,
        west=(lon - 2 + 180) % 360 - 180,
        east=(lon + 2 + 180) % 360 - 180,
    )


def test_switch_during_cooldown_never_returns_other_region_and_cache_is_bounded():
    calls = []

    def handle(request):
        calls.append(str(request.url))
        lat = float(request.url.path.split("/")[3])
        lon = float(request.url.path.split("/")[5])
        return httpx.Response(
            200,
            json={
                "now": time.time(),
                "ac": [
                    {
                        "hex": "abc123",
                        "lat": lat,
                        "lon": lon,
                        "alt_geom": 10000,
                        "seen_pos": 2,
                    },
                    {
                        "hex": "abc124",
                        "lat": lat + 0.1,
                        "lon": lon + 0.1,
                        "alt_baro": 20000,
                        "seen_pos": 3,
                    },
                    {
                        "hex": "abc124",
                        "lat": lat + 0.1,
                        "lon": lon + 0.1,
                        "alt_baro": 20000,
                        "seen_pos": 5,
                    },
                    {"hex": "abc125", "lat": 999, "lon": lon, "seen_pos": 1},
                ],
            },
        )

    provider = RegionalAircraftProvider(transport=httpx.MockTransport(handle))
    service = RegionalAircraftService(
        Settings(interval=180, ttl=180, retries=0), provider
    )

    async def run():
        london, india = box(51, 0), box(29, 77)
        first, same = await asyncio.gather(
            service.refresh_region(london), service.refresh_region(london)
        )
        assert first == same and len(calls) == 1
        assert len(first.objects) == 2
        assert first.objects[0].altitude == pytest.approx(3048)
        second = await service.refresh_region(india)
        assert not second.objects and second.last_success_at is None
        assert second.aircraft_region.south == 27
        assert "cooldown" in second.source.error
        assert len(calls) == 1
        assert service.region_snapshot(london).objects == first.objects
        service._next_request = provider.next_attempt = 0
        third = await service.refresh_region(india)
        assert third.total == 2 and third.objects[0].latitude == 29
        assert third.objects != first.objects
        assert len(service.aircraft_history.records) == 4
        assert len(calls) == 2
        for lat in range(10, 20):
            service._next_request = provider.next_attempt = 0
            await service.refresh_region(box(lat, 0))
        assert len(service._regions) == 8
        assert service.region_snapshot(london).objects == []

    asyncio.run(run())


def test_dateline_empty_success_and_failure_are_separate_regions():
    responses = iter(
        [
            httpx.Response(200, json={"now": time.time(), "ac": []}),
            httpx.Response(429, headers={"Retry-After": "900"}),
        ]
    )
    provider = RegionalAircraftProvider(
        transport=httpx.MockTransport(lambda _: next(responses))
    )
    service = RegionalAircraftService(Settings(interval=180, retries=0), provider)

    async def run():
        first = await service.refresh_region(box(0, 180))
        assert first.source.status == "ready" and first.total == 0
        assert first.aircraft_region.west == 178 and first.aircraft_region.east == -178
        service._next_request = provider.next_attempt = 0
        second = await service.refresh_region(box(29, 77))
        assert second.source.status == "error" and second.source.error == "rate_limit"
        assert second.aircraft_region.retry_after_seconds >= 899
        assert second.objects == [] and second.last_success_at is None
        assert service.region_snapshot(box(0, 180)).source.status == "ready"

    asyncio.run(run())


def test_persistent_quota_restart_backoff_utc_reset_and_fail_closed(
    tmp_path, monkeypatch
):
    path = tmp_path / "usage.sqlite3"
    clock = [time.time()]
    monkeypatch.setattr("app.intelligence.aircraft_quota.time.time", lambda: clock[0])
    quota = AircraftQuota(path)
    assert quota.reserve() == 1
    with pytest.raises(ProviderError, match="regional_cooldown"):
        AircraftQuota(path).reserve()
    clock[0] += 181
    assert AircraftQuota(path).reserve() == 2
    quota.backoff(900)
    clock[0] += 181
    with pytest.raises(ProviderError, match="regional_cooldown"):
        AircraftQuota(path).reserve()
    import sqlite3

    with sqlite3.connect(path) as db:
        db.execute("UPDATE usage SET spent=480, next=0")
    with pytest.raises(ProviderError, match="daily_quota"):
        quota.reserve()
    with sqlite3.connect(path) as db:
        db.execute("UPDATE usage SET day='2000-01-01'")
    assert quota.reserve() == 1
    path.write_bytes(b"invalid database")
    with pytest.raises(ProviderError, match="local_quota_unavailable"):
        quota.reserve()


def test_retry_after_seconds_and_http_date():
    assert retry_delay("900") == 900
    assert retry_delay("NaN") == 3600
    assert retry_delay("invalid") == 3600
    assert (
        898
        <= retry_delay(format_datetime(datetime.now(UTC) + timedelta(seconds=900)))
        <= 900
    )
