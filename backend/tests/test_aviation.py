import asyncio
import json
import time

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api import intelligence as api
from app.intelligence.aviation import BoundingBox, OpenSkyProvider, normalize_state
from app.intelligence.providers import ProviderError
from app.intelligence.service import IngestionService, Settings, create_service
from app.main import app


def box(**changes):
    return BoundingBox(**(dict(south=45.0, west=6.0, north=48.0, east=10.0) | changes))


def state(**changes):
    row = [
        "abc123",
        " TEST1  ",
        "Switzerland",
        int(time.time()) - 90,
        int(time.time()),
        8.5,
        47.4,
        9800.0,
        False,
        220.0,
        90.0,
        -2.5,
        None,
        10000.0,
    ]
    for key, value in changes.items():
        row[int(key)] = value
    return row


def test_normalization_missing_and_units():
    obj = normalize_state(state())
    assert obj.id == "abc123" and obj.name == "TEST1"
    assert obj.altitude == 10000 and obj.speed == 220
    assert obj.aircraft.barometric_altitude_m == 9800
    assert obj.aircraft.vertical_rate_mps == -2.5
    assert obj.aircraft.registration is None
    assert obj.observed_at.utcoffset().total_seconds() == 0
    obj = normalize_state(
        state(**{"1": None, "7": None, "9": None, "10": None, "11": None, "13": None})
    )
    assert obj.name == "abc123" and obj.altitude is None
    assert obj.heading is None and obj.aircraft.callsign is None


@pytest.mark.parametrize(
    "index,value",
    [
        (0, "bad"),
        (3, None),
        (3, float("inf")),
        (3, time.time() + 600),
        (5, 181.0),
        (6, 91.0),
        (6, True),
        (7, float("nan")),
        (8, "false"),
        (9, -1.0),
        (10, 360.0),
        (11, float("inf")),
    ],
)
def test_invalid_state(index, value):
    with pytest.raises((ValidationError, ValueError)):
        normalize_state(state(**{str(index): value}))


@pytest.mark.parametrize(
    "changes",
    [
        dict(south=91.0),
        dict(south=48.0),
        dict(west=10.0),
        dict(east=180.0, west=-180.0),
        dict(east=50.0),
        dict(south=float("nan")),
        dict(west=True),
    ],
)
def test_invalid_coverage(changes):
    with pytest.raises(ValidationError):
        box(**changes)


def test_antimeridian():
    bbox = box(south=-1.0, north=1.0, west=179.0, east=-179.0)
    assert len(bbox.parts()) == 2
    assert bbox.contains(0, 179.5) and bbox.contains(0, -179.5)
    assert not bbox.contains(0, 0)
    assert (
        sum((p["lomax"] - p["lomin"]) * (p["lamax"] - p["lamin"]) for p in bbox.parts())
        == 4
    )


def mock_transport(monkeypatch, handler):
    original = httpx.AsyncClient
    monkeypatch.setattr(
        httpx,
        "AsyncClient",
        lambda **kwargs: original(transport=httpx.MockTransport(handler), **kwargs),
    )


def test_adapter_auth_partial_dedup_and_quota(monkeypatch):
    calls = []

    def handler(request):
        calls.append(request)
        if request.method == "POST":
            assert b"client_secret=secret" in request.content
            return httpx.Response(
                200, json={"access_token": "token", "expires_in": 1800}
            )
        assert request.headers["authorization"] == "Bearer token"
        assert dict(request.url.params)["lamin"] == "45.0"
        return httpx.Response(
            200, json={"states": [state(), state(), state(**{"5": 181.0}), ["broken"]]}
        )

    mock_transport(monkeypatch, handler)

    async def run():
        provider = OpenSkyProvider("id", "secret", box(), daily_credits=1)
        service = IngestionService(Settings(), provider)
        result = await service.refresh()
        assert result.total == 1 and result.source.rejected_records == 2
        assert time.time() - result.objects[0].observed_at.timestamp() >= 89
        assert not result.stale  # Snapshot age differs from observation age.
        service._next_request = 0
        result = await service.refresh()
        assert result.stale and result.source.error == "daily_quota"
        assert len(calls) == 2

    asyncio.run(run())


@pytest.mark.parametrize(
    "status,headers,code",
    [
        (429, {"X-Rate-Limit-Retry-After-Seconds": "900"}, "rate_limit"),
        (401, {}, "authentication"),
        (403, {}, "authentication"),
        (503, {}, "unavailable"),
    ],
)
def test_safe_failures(monkeypatch, status, headers, code):
    mock_transport(
        monkeypatch,
        lambda request: httpx.Response(status, headers=headers, text="secret"),
    )

    async def run():
        provider = OpenSkyProvider("id", "secret", box())
        provider._token, provider._token_until = "token", float("inf")
        with pytest.raises(ProviderError) as error:
            await provider.fetch()
        assert error.value.code == code
        assert "secret" not in str(error.value)
        if status == 429:
            assert error.value.retry_after == 900

    asyncio.run(run())


@pytest.mark.parametrize(
    "payload", [{}, {"states": "bad"}, {"states": [state()] * 1001}]
)
def test_invalid_batch(monkeypatch, payload):
    mock_transport(monkeypatch, lambda request: httpx.Response(200, json=payload))

    async def run():
        provider = OpenSkyProvider("id", "secret", box())
        provider._token_until = float("inf")
        with pytest.raises(ProviderError):
            await provider.fetch()

    asyncio.run(run())


def test_settings_opt_in_and_restricted_refresh(monkeypatch):
    monkeypatch.setenv("ATLAS_OPENSKY_ENABLED", "true")
    monkeypatch.delenv("ATLAS_INTELLIGENCE_FIXTURE", raising=False)
    with pytest.raises(ValueError):
        create_service()
    monkeypatch.setenv("ATLAS_OPENSKY_LICENSE_CONFIRMED", "true")
    monkeypatch.setenv("ATLAS_OPENSKY_CLIENT_ID", "id")
    monkeypatch.setenv("ATLAS_OPENSKY_CLIENT_SECRET", "secret")
    monkeypatch.setenv("ATLAS_OPENSKY_BBOX", json.dumps(box().model_dump()))
    service = create_service()
    assert service.settings.interval >= 60 and service.settings.retries == 0
    monkeypatch.setattr(api, "service", service)
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/intelligence/refresh",
            headers={"Origin": "https://attacker.example"},
        )
        assert response.status_code == 403
        assert service._next_request == 0  # No upstream call.
    monkeypatch.setenv("ATLAS_INTELLIGENCE_FIXTURE", "true")
    with pytest.raises(ValueError):
        create_service()
