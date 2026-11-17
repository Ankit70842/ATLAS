import asyncio
from datetime import timedelta
from unittest.mock import patch

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api import maritime as api
from app.intelligence.aviation import BoundingBox
from app.intelligence.maritime import AISHubProvider, MaritimeSettings, normalize_vessel
from app.intelligence.maritime_demo import DEMO_AS_OF, MaritimeFixtureProvider
from app.intelligence.maritime_history import (
    MAX_POINTS,
    MAX_VESSELS,
    MaritimeService,
    VesselHistory,
)
from app.intelligence.models import IntelligenceObject, MaritimeDetails
from app.intelligence.providers import ProviderError
from app.intelligence.service import RefreshLimited, Settings

# Legacy AIS contracts remain tested in an explicitly isolated application.
app = FastAPI()
app.include_router(api.router)


def row(**changes):
    return (
        dict(
            MMSI=244700312,
            TIME="2026-01-01 12:00:00 GMT",
            LATITUDE=51.9,
            LONGITUDE=4.2,
            NAME=" EXAMPLE ",
            SOG=10.0,
            COG=312.6,
            HEADING=511,
            NAVSTAT=0,
            TYPE=70,
            IMO=9741815,
            CALLSIGN=" TEST ",
            DEST="PORT",
            ETA="01-01 14:30",
        )
        | changes
    )


def observation(**changes):
    return normalize_vessel(row(**changes), now=DEMO_AS_OF)


@pytest.mark.parametrize(
    "identity", ["000000000", "12345678", "1234567890", "a12345678", True, 123456789]
)
def test_mmsi_schema(identity):
    with pytest.raises(ValidationError):
        MaritimeDetails(mmsi=identity)


def test_identity_timestamp_units_and_sentinels():
    obj = observation()
    assert obj.id == obj.maritime.mmsi == "244700312"
    assert obj.name == "EXAMPLE"
    assert obj.observed_at == DEMO_AS_OF
    assert obj.speed == pytest.approx(10 * 1852 / 3600)
    assert obj.heading is None
    assert obj.maritime.course_deg == 312.6
    assert obj.maritime.imo == "9741815"
    obj = observation(
        NAME="@@@@",
        SOG=102.3,
        COG=360,
        HEADING=511,
        NAVSTAT=15,
        TYPE=0,
        IMO=1234568,
        ETA="00-00 24:60",
        DEST=None,
    )
    assert obj.name == "244700312"  # Identifier fallback, not an invented vessel name.
    assert obj.maritime.vessel_name is None
    assert obj.speed is obj.maritime.course_deg is obj.heading is None
    assert obj.maritime.navigation_status is obj.maritime.vessel_type is None
    assert obj.maritime.imo is obj.maritime.eta_utc is None
    assert observation(MMSI=1234567).id == "001234567"
    with pytest.raises(ValidationError):
        IntelligenceObject.model_validate(observation().model_dump() | {"id": "other"})


@pytest.mark.parametrize(
    "change",
    [
        {"LATITUDE": 91},
        {"LONGITUDE": 181},
        {"LATITUDE": float("nan")},
        {"LATITUDE": True},
        {"TIME": "invalid"},
        {"TIME": "2026-01-01 12:01:00 GMT"},
        {"MMSI": 0},
        {"MMSI": True},
        {"MMSI": "bad"},
    ],
)
def test_invalid_positions_reject(change):
    with pytest.raises((ValueError, TypeError)):
        observation(**change)


def test_invalid_optional_fields_are_unavailable():
    obj = observation(
        SOG=float("inf"),
        COG=-1,
        HEADING=500,
        NAVSTAT=True,
        TYPE="70",
        ETA="02-30 12:00",
    )
    assert obj.speed is obj.heading is obj.maritime.course_deg is None
    assert (
        obj.maritime.navigation_status
        is obj.maritime.vessel_type
        is obj.maritime.eta_utc
        is None
    )
    missing = {
        k: v for k, v in row().items() if k in ("MMSI", "TIME", "LATITUDE", "LONGITUDE")
    }
    assert normalize_vessel(missing, now=DEMO_AS_OF).name == "244700312"


def test_history_order_duplicates_conflicts_bounds_and_isolation():
    h = VesselHistory()
    records = [
        observation(
            TIME=(DEMO_AS_OF - timedelta(minutes=m)).strftime("%Y-%m-%d %H:%M:%S GMT")
        )
        for m in range(65)
    ]
    h.add(records[::-1] + records + [{"bad": True}], "aishub", DEMO_AS_OF)
    trail = h.trail("244700312", DEMO_AS_OF)
    assert len(trail) == MAX_POINTS
    assert [o.observed_at for o in trail] == sorted(set(o.observed_at for o in trail))
    assert h.latest(DEMO_AS_OF)[0].observed_at == DEMO_AS_OF
    h.add(
        [observation(LONGITUDE=4.3), observation(LONGITUDE=4.4)], "aishub", DEMO_AS_OF
    )
    winner = h.latest(DEMO_AS_OF)[0]
    h.add(
        [observation(LONGITUDE=4.4), observation(LONGITUDE=4.3)], "aishub", DEMO_AS_OF
    )
    assert h.latest(DEMO_AS_OF)[0] == winner
    winner.latitude = 0
    assert h.latest(DEMO_AS_OF)[0].latitude == 51.9
    assert h.trail("244700312", DEMO_AS_OF + timedelta(hours=3)) == []
    h.add([observation(MMSI=200000000 + i) for i in range(510)], "aishub", DEMO_AS_OF)
    assert len(h.latest(DEMO_AS_OF)) == MAX_VESSELS
    h.add([observation(MMSI=300000000)], "wrong-source", DEMO_AS_OF)
    assert h.trail("300000000", DEMO_AS_OF) == []


def settings(**changes):
    return MaritimeSettings(
        mode="aishub",
        api_key="test-secret",
        license_confirmed=True,
        bbox=BoundingBox(south=51.0, west=4.0, north=52.0, east=5.0),
        **changes,
    )


def mock_client(handler):
    real = httpx.AsyncClient
    return patch(
        "app.intelligence.maritime.httpx.AsyncClient",
        side_effect=lambda **kw: real(transport=httpx.MockTransport(handler), **kw),
    )


def test_provider_partial_duplicate_and_history_integration():
    async def run():
        def handler(request):
            assert request.url.host == "data.aishub.net"
            assert request.url.params["format"] == "1"
            return httpx.Response(
                200,
                json=[
                    {"ERROR": False, "FORMAT": "HUMAN"},
                    [row(), row(), row(LATITUDE=91)],
                ],
            )

        p = AISHubProvider(settings())
        with mock_client(handler):
            service = MaritimeService(Settings(interval=60, retries=0), p)
            # Fixture normalization time is fixed; history must use that clock in this test.
            service.clock = lambda: DEMO_AS_OF
            result = await service.refresh()
            assert result.total == 1
            assert result.source.rejected_records == 1
            assert len(service.history.trail("244700312", DEMO_AS_OF)) == 1
            with pytest.raises(RefreshLimited):
                await service.refresh()

    asyncio.run(run())


@pytest.mark.parametrize(
    "status,code",
    [
        (429, "rate_limit"),
        (403, "authentication"),
        (503, "provider_unavailable"),
        (301, "provider_unavailable"),
    ],
)
def test_provider_failure_and_safe_rate_limits(status, code):
    async def run():
        calls = []

        def handler(request):
            calls.append(request)
            return httpx.Response(
                status, headers={"Retry-After": "120"}, text="test-secret"
            )

        with mock_client(handler):
            p = AISHubProvider(settings())
            with pytest.raises(ProviderError) as exc:
                await p.fetch()
            assert exc.value.code == code
            assert "secret" not in str(exc.value)
            with pytest.raises(ProviderError):
                await p.fetch()
            assert len(calls) == 1

    asyncio.run(run())


@pytest.mark.parametrize(
    "data,code",
    [
        ([{"ERROR": True, "ERROR_MESSAGE": "Too frequent requests!"}], "rate_limit"),
        ([{"ERROR": True, "ERROR_MESSAGE": "test-secret"}], "provider_rejected"),
        ([{"ERROR": False, "FORMAT": "AIS"}, []], "invalid_format"),
        ([{"ERROR": False, "FORMAT": "HUMAN"}, [{}] * 501], "batch_limit"),
        ({}, "invalid_response"),
    ],
)
def test_invalid_provider_responses(data, code):
    async def run():
        with mock_client(lambda request: httpx.Response(200, json=data)):
            with pytest.raises(ProviderError) as exc:
                await AISHubProvider(settings()).fetch()
            assert exc.value.code == code

    asyncio.run(run())


def test_split_coverage_global_quota_and_no_camera_requests():
    async def run():
        s = settings(daily_requests=2)
        s.bbox = BoundingBox(south=0.0, west=179.0, north=1.0, east=-179.0)
        p = AISHubProvider(s)
        calls = []

        def handler(request):
            calls.append(request)
            return httpx.Response(200, json=[{"ERROR": False, "FORMAT": "HUMAN"}, []])

        with mock_client(handler):
            await p.fetch()
            p._next = 0
            await p.fetch()
            assert calls[0].url.params["lonmin"] == "179.0"
            assert calls[1].url.params["lonmin"] == "-180.0"
            p._next = 0
            with pytest.raises(ProviderError, match="daily_quota"):
                await p.fetch()
            assert len(calls) == 2

    asyncio.run(run())


def test_transport_timeout_cancel_and_retained_history():
    async def run():
        p = AISHubProvider(settings())
        service = MaritimeService(Settings(retries=0), p)
        service.clock = lambda: DEMO_AS_OF
        service.history.add([observation()], "aishub", DEMO_AS_OF)
        with mock_client(
            lambda request: (_ for _ in ()).throw(httpx.ReadTimeout("test-secret"))
        ):
            result = await service.refresh()
            assert result.source.error == "network"
            assert result.total == 1

        async def hang(request):
            await asyncio.Event().wait()

        p._next = 0
        with mock_client(hang):
            task = asyncio.create_task(p.fetch())
            await asyncio.sleep(0)
            task.cancel()
            with pytest.raises(asyncio.CancelledError):
                await task

    asyncio.run(run())


def test_demo_api_bounds_security_off_and_cooldown(monkeypatch):
    service = MaritimeService(Settings(interval=10), MaritimeFixtureProvider())
    monkeypatch.setattr(api, "service", service)
    with TestClient(app) as client:
        root = "/api/v1/intelligence/maritime"
        assert client.get(root + "/objects").json()["objects"] == []
        result = client.post(root + "/refresh").json()
        assert result["source"]["demo"] is True
        assert result["total"] == 6
        assert client.post(root + "/refresh").status_code == 429
        trail = client.get(root + "/999000001/trail").json()
        assert len(trail["points"]) == 5
        assert trail["demo"] is True
        assert client.get(root + "/0/trail").status_code == 422
        assert client.get(root + "/000000000/trail").status_code == 422
        for suffix in ("/objects", "/999000001/trail"):
            assert (
                client.get(
                    root + suffix, headers={"Origin": "https://evil.example"}
                ).status_code
                == 403
            )
        assert (
            client.post(
                root + "/refresh", headers={"Sec-Fetch-Site": "cross-site"}
            ).status_code
            == 403
        )
        monkeypatch.setattr(api, "service", MaritimeService(Settings()))
        assert (
            client.get(root + "/objects").json()["source"]["status"] == "unconfigured"
        )


def test_configuration_requires_authorized_bounded_provider(monkeypatch):
    with pytest.raises(ValidationError):
        MaritimeSettings(mode="aishub")
    with pytest.raises(ValidationError):
        BoundingBox(south=0.0, west=-180.0, north=80.0, east=179.0)
    monkeypatch.setenv("ATLAS_MARITIME_MODE", "invalid")
    with pytest.raises(ValidationError):
        MaritimeSettings.environment()


def test_demo_trail_exercises_visible_motion_and_antimeridian():
    records = asyncio.run(MaritimeFixtureProvider().fetch())
    cargo = [obj for obj in records if obj.id == "999000001"]
    assert cargo[-1].latitude == 51.93
    assert cargo[-1].longitude == pytest.approx(4.2)
    assert cargo[-1].longitude - cargo[0].longitude > 0.05
    assert all(obj.metadata["demonstration"] for obj in records)
    dateline = [obj.longitude for obj in records if obj.id == "999000006"]
    assert any(lon > 179 for lon in dateline) and any(lon < -179 for lon in dateline)
