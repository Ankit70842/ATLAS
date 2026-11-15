import asyncio
import json
import time
from datetime import UTC, datetime
from unittest.mock import AsyncMock, MagicMock

import httpx
import pytest
from fastapi.testclient import TestClient

from app.intelligence.adsblol import RegionalAircraftProvider, normalize_aircraft
from app.intelligence.aisstream import AISStreamProvider, normalize_vessel
from app.intelligence.aviation import BoundingBox
from app.intelligence.data_modes import pool
from app.intelligence.providers import ProviderError
from app.intelligence.service import IngestionService, Settings
from app.main import app


def aircraft(**updates):
    return dict(
        hex="abc123",
        flight=" TEST1 ",
        lat=20,
        lon=25,
        alt_baro=10000,
        gs=100,
        track=90,
        seen_pos=2,
        **updates,
    )


def test_aircraft_units_identity_and_position_time():
    obj = normalize_aircraft(aircraft(), 1800000000)
    assert obj.id == "abc123" and obj.name == "TEST1"
    assert obj.altitude == pytest.approx(3048)
    assert obj.speed == pytest.approx(51.4444)
    assert obj.observed_at.timestamp() == 1799999998
    assert obj.heading == 90 and obj.metadata == {}


@pytest.mark.parametrize("age", [None, True, -1, 301, float("nan")])
def test_aircraft_missing_stale_or_invalid_position_is_rejected(age):
    row = aircraft()
    row["seen_pos"] = age
    with pytest.raises(ValueError):
        normalize_aircraft(row, time.time())


def test_regional_fallback_bounded_cache_cooldown_and_empty_success():
    calls = []

    def handle(request):
        calls.append(str(request.url))
        return httpx.Response(
            200,
            json={
                "now": time.time() * 1000,
                "ac": [aircraft(), {**aircraft(), "lat": 40}],
            },
        )

    primary = AsyncMock()
    primary.fetch.side_effect = ProviderError("authentication")
    provider = RegionalAircraftProvider(primary, httpx.MockTransport(handle))
    service = IngestionService(Settings(interval=180, retries=0), provider)

    async def run():
        result = await service.refresh()
        assert result.source.id == "adsblol" and not result.source.demo
        assert result.total == 1 and "not worldwide" in result.source.coverage
        assert calls == ["https://api.adsb.lol/v2/lat/20.00/lon/25.00/dist/180"]
        with pytest.raises(ProviderError, match="regional_cooldown"):
            await provider.fetch()
        assert len(calls) == 1
        provider.next_attempt = provider.primary_next = 0
        provider.primary.fetch.side_effect = None
        provider.primary.fetch.return_value = []
        provider.primary.id = "opensky"
        assert await provider.fetch() == []
        assert len(calls) == 1  # Successful zero results do not trigger fallback.

    asyncio.run(run())


@pytest.mark.parametrize("status", [429, 500])
def test_aircraft_failure_backoff_and_stale_retention(status):
    failed = False

    def handle(request):
        return (
            httpx.Response(status, headers={"Retry-After": "900"})
            if failed
            else httpx.Response(200, json={"now": time.time(), "ac": [aircraft()]})
        )

    provider = RegionalAircraftProvider(transport=httpx.MockTransport(handle))
    service = IngestionService(Settings(interval=1, retries=0), provider)

    async def run():
        nonlocal failed
        first = await service.refresh()
        assert first.total == 1
        failed = True
        service._next_request = provider.next_attempt = 0
        result = await service.refresh()
        assert result.stale and result.source.status == "error"
        assert result.objects == first.objects
        assert provider.next_attempt - time.monotonic() >= (
            899 if status == 429 else 119
        )

    asyncio.run(run())


def test_modes_isolate_fixtures_offline_and_retained_timeline(monkeypatch, tmp_path):
    monkeypatch.setattr(
        "app.intelligence.satellites.CACHE_PATH", tmp_path / "cache.json"
    )
    pool.cache_clear()
    with TestClient(app) as client:
        demo = {"X-Atlas-Data-Mode": "demo"}
        offline = {"X-Atlas-Data-Mode": "offline"}
        result = client.post("/api/v1/intelligence/refresh", headers=demo).json()
        assert result["source"]["demo"] and result["objects"]
        for endpoint in ["intelligence/satellites/refresh", "seismic/refresh?days=1"]:
            result = client.post("/api/v1/" + endpoint, headers=demo)
            assert result.status_code == 200 and result.json()["source"]["demo"]
        result = client.get("/api/v1/intelligence/objects", headers=offline).json()
        assert result["objects"] == [] and not result["source"]["demo"]
        assert (
            client.post("/api/v1/intelligence/refresh", headers=offline).status_code
            == 409
        )
        assert (
            client.post("/api/v1/seismic/refresh", headers=offline).status_code == 409
        )
        assert (
            client.get(
                "/api/v1/intelligence/objects", headers={"X-Atlas-Data-Mode": "bad"}
            ).status_code
            == 422
        )
        history = client.get("/api/v1/timeline/history", headers=demo).json()
        assert history["observations"]
        assert history["demo"]
        assert any(
            v["object"]["source"] == "demo-fixture" for v in history["observations"]
        )
        assert (
            client.get("/api/v1/timeline/history", headers=offline).json()[
                "observations"
            ]
            == []
        )
    pool.cache_clear()


@pytest.mark.parametrize("lat,lon", [(90, 180), (-90, -180), (47.4, 8.6)])
def test_camera_focus_bounds_and_no_request_on_cooldown(monkeypatch, lat, lon):
    provider = RegionalAircraftProvider()
    provider.fetch = AsyncMock(return_value=[])
    service = IngestionService(Settings(interval=180), provider)
    monkeypatch.setattr("app.api.intelligence.resolve", lambda *args: service)
    with TestClient(app) as client:
        headers = {
            "X-Atlas-Data-Mode": "live",
            "X-Atlas-Latitude": str(lat),
            "X-Atlas-Longitude": str(lon),
        }
        assert (
            client.post("/api/v1/intelligence/refresh", headers=headers).status_code
            == 200
        )
        assert provider.bbox.north - provider.bbox.south == 4
        assert (provider.bbox.east - provider.bbox.west) % 360 == 4
        assert (
            client.post("/api/v1/intelligence/refresh", headers=headers).status_code
            == 200
        )
        assert provider.fetch.await_count == 1
        headers["X-Atlas-Latitude"] = "nan"
        assert (
            client.post("/api/v1/intelligence/refresh", headers=headers).status_code
            == 422
        )


def vessel_message():
    return {
        "MessageType": "PositionReport",
        "MetaData": {
            "MMSI": 123456789,
            "ShipName": " TEST SHIP ",
            "time_utc": datetime.now(UTC).strftime("%Y-%m-%d %H:%M:%S.%f +0000 UTC"),
        },
        "Message": {
            "PositionReport": {
                "Latitude": 20,
                "Longitude": 25,
                "Sog": 10,
                "Cog": 90,
                "TrueHeading": 0,
                "NavigationalStatus": 0,
            }
        },
    }


def test_vessel_observations_names_and_north_heading():
    bbox = BoundingBox(south=18, north=22, west=23, east=27)
    obj = normalize_vessel(vessel_message(), bbox, datetime.now(UTC))
    assert obj.name == "TEST SHIP" and obj.heading == 0
    assert obj.id == "123456789" and obj.speed == pytest.approx(5.14444)


def test_aisstream_server_auth_subscription_deduplication_and_clean_close():
    class Socket:
        sent = []

        def __init__(self):
            self.messages = [
                json.dumps({"MessageType": "SubscriptionConfirmation"}),
                json.dumps(vessel_message()),
            ]

        async def send(self, message):
            self.sent.append(json.loads(message))

        async def recv(self):
            if self.messages:
                return self.messages.pop(0)
            await asyncio.sleep(10)

    socket = Socket()

    class Connection:
        async def __aenter__(self):
            return socket

        async def __aexit__(self, *args):
            pass

    provider = AISStreamProvider(
        "private-test-key", lambda *args, **kwargs: Connection()
    )

    async def run():
        with pytest.raises(ProviderError, match="connecting"):
            await provider.fetch()
        for _ in range(10):
            await asyncio.sleep(0)
        assert len(provider.records) == 1
        assert len(await provider.fetch()) == 1
        assert socket.sent[0]["APIKey"] == "private-test-key"
        assert socket.sent[0]["BoundingBoxes"] == [[[18.0, 23.0], [22.0, 27.0]]]
        await provider.close()
        assert provider.task is None and not provider.confirmed

    asyncio.run(run())


def test_aisstream_rejected_key_halts_without_reconnect():
    class Socket:
        async def send(self, message):
            pass

        async def recv(self):
            return '{"error":"Invalid API key"}'

    connector = MagicMock()

    class Connection:
        async def __aenter__(self):
            return Socket()

        async def __aexit__(self, *args):
            pass

    def connect(*args, **kwargs):
        connector()
        return Connection()

    provider = AISStreamProvider("private-test-key", connect)

    async def run():
        provider.lease = time.monotonic() + 30
        await provider.run()
        assert provider.halted and provider.error == "aisstream_authentication"
        with pytest.raises(ProviderError, match="authentication"):
            await provider.fetch()

    asyncio.run(run())
    assert connector.call_count == 1


def test_aisstream_reconnect_uses_bounded_exponential_backoff(monkeypatch):
    attempts, delays = [], []

    def connect(*args, **kwargs):
        attempts.append(kwargs)
        raise OSError("network failure with sensitive details")

    provider = AISStreamProvider("private-test-key", connect)

    async def sleep(delay):
        delays.append(delay)
        if len(delays) == 2:
            provider.lease = 0

    monkeypatch.setattr("app.intelligence.aisstream.asyncio.sleep", sleep)

    async def run():
        provider.lease = time.monotonic() + 100
        await provider.run()

    asyncio.run(run())
    assert delays == [2, 4] and len(attempts) == 2
    assert attempts[0]["max_queue"] == 16 and attempts[0]["max_size"] == 65536
    assert provider.error == "aisstream_disconnected"


def test_keyless_quota_and_malformed_response_do_not_fabricate_aircraft():
    provider = RegionalAircraftProvider(
        transport=httpx.MockTransport(
            lambda request: httpx.Response(
                200, json={"ac": [{"invalid": True}], "now": time.time()}
            )
        )
    )

    async def run():
        with pytest.raises(ProviderError, match="adsblol_unavailable"):
            await provider.fetch()
        provider.next_attempt = 0
        provider.used = 480
        with pytest.raises(ProviderError, match="daily_quota"):
            await provider.fetch()

    asyncio.run(run())


def test_offline_weather_uses_expired_local_cache_without_calling_provider():
    from app.intelligence.weather import WeatherQuery, WeatherService

    service = WeatherService("demo")
    query = WeatherQuery(latitude=47, longitude=8)

    async def run():
        first = await service.query(query)
        key = (47, 8, False)
        service.cache[key] = (0, first)
        service.mode = "live"
        service.fetch = AsyncMock(
            side_effect=AssertionError("Offline must never fetch")
        )
        assert (await service.query(query, cached_only=True)).points == first.points
        assert (
            await service.query(WeatherQuery(latitude=0, longitude=0), cached_only=True)
        ).points == []
        service.fetch.assert_not_awaited()

    asyncio.run(run())


def test_aisstream_service_error_reconnects_without_claiming_invalid_key(monkeypatch):
    class Socket:
        async def send(self, message):
            pass

        async def recv(self):
            return '{"error":"Service temporarily unavailable"}'

    class Connection:
        async def __aenter__(self):
            return Socket()

        async def __aexit__(self, *args):
            pass

    provider = AISStreamProvider(
        "private-test-key", lambda *args, **kwargs: Connection()
    )
    delays = []

    async def sleep(delay):
        delays.append(delay)
        provider.lease = 0

    monkeypatch.setattr("app.intelligence.aisstream.asyncio.sleep", sleep)

    async def run():
        provider.lease = time.monotonic() + 30
        await provider.run()

    asyncio.run(run())
    assert delays == [2] and not provider.halted
    assert provider.error == "aisstream_disconnected"
