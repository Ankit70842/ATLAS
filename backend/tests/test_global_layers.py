import asyncio
import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.api import global_layers as api
from app.global_layers.service import (
    HazardService,
    catalog,
    normalize_events,
    reference,
)
from app.main import app


def event(identity="EONET_1", coordinates=None, date="2026-11-18T12:00:00Z"):
    return {
        "id": identity,
        "title": "Source event",
        "closed": None,
        "categories": [{"id": "wildfires"}],
        "geometry": [
            {"type": "Point", "coordinates": coordinates or [10, 20], "date": date}
        ],
    }


def test_bundled_provenance_and_source_coordinates():
    data = catalog()
    assert len(data["airports"]) > 5000
    assert len(data["ports"]) > 1000
    assert len(data["cameras"]) == 22
    assert all(len(p["sha256"]) == 64 for p in data["provenance"])
    delhi = next(r for r in data["airports"] if r["id"] == "airport:VIDP")
    assert delhi["latitude"] == pytest.approx(28.55563)
    assert delhi["longitude"] == pytest.approx(77.09519)
    assert all(c["url"].startswith("https://www.nps.gov/") for c in data["cameras"])
    for kind in ("airports", "ports"):
        assert len({r["id"] for r in data[kind]}) == len(data[kind])
        assert all(
            abs(r["latitude"]) <= 90 and abs(r["longitude"]) <= 180 for r in data[kind]
        )


def test_dateline_bounds_limit_and_deterministic_order():
    result = reference("airports", 0, 179, 30)
    assert result == reference("airports", 0, 179, 30)
    assert len(result["items"]) <= 400
    assert any(r["longitude"] < -170 for r in result["items"])
    assert all(
        abs((r["longitude"] - 179 + 180) % 360 - 180) <= 30 for r in result["items"]
    )
    dense = reference("airports", 45, 0, 30)
    assert dense["truncated"] and len(dense["items"]) == 400


@pytest.mark.parametrize(
    "query",
    ["latitude=91", "longitude=181", "span=31", "latitude=nan", "longitude=inf"],
)
def test_invalid_area(query):
    with TestClient(app) as client:
        assert client.get("/api/v1/global/catalog/airports?" + query).status_code == 422


def test_local_boundary_and_no_maritime_activation():
    with TestClient(app) as client:
        assert (
            client.get(
                "/api/v1/global/cameras", headers={"sec-fetch-site": "cross-site"}
            ).status_code
            == 403
        )
        assert client.get("/api/v1/global/catalog/airports").status_code == 200
        assert client.get("/api/v1/global/cameras").json()["items"]
        assert not any("maritime" in p for p in app.openapi()["paths"])


def test_latest_geometry_validation_and_no_polygon_invention():
    good = event()
    good["geometry"].insert(
        0, {"type": "Point", "coordinates": [11, 21], "date": "2026-11-17T12:00:00Z"}
    )
    polygon = event("EONET_polygon")
    polygon["geometry"].append(
        {"type": "Polygon", "coordinates": [], "date": "2026-11-19T12:00:00Z"}
    )
    bad = [
        event("bad/id"),
        event("bad_pos", [181, 0]),
        event("no_tz", date="2026-11-18T12:00:00"),
        polygon,
        {},
    ]
    rows = normalize_events({"events": [good, good, *bad]})
    assert len(rows) == 1 and rows[0]["longitude"] == 10
    assert rows[0]["observed_at"] == "2026-11-18T12:00:00+00:00"
    with pytest.raises(ValueError):
        normalize_events({"other": []})


def test_cache_concurrency_offline_demo_and_failure(monkeypatch):
    async def exercise():
        service = HazardService()
        calls = []

        async def fetch():
            calls.append(1)
            await asyncio.sleep(0)
            return normalize_events({"events": [event()]})

        monkeypatch.setattr(service, "fetch", fetch)
        assert not (await service.snapshot("offline"))["items"]
        await asyncio.gather(*(service.snapshot("live") for _ in range(5)))
        assert len(calls) == 1
        assert (await service.snapshot("offline"))["stale"]
        assert not (await service.snapshot("demo"))["items"]
        service.next_attempt = 0

        async def failure():
            calls.append(1)
            raise httpx.ConnectError("failure")

        monkeypatch.setattr(service, "fetch", failure)
        stale = await service.snapshot("live")
        assert stale["items"] and stale["error"] and stale["stale"]
        await service.snapshot("live")
        assert len(calls) == 2

    asyncio.run(exercise())


@pytest.mark.parametrize("retry", ["3600", "Thu, 01 Jan 2037 00:00:00 GMT"])
def test_429_backoff(monkeypatch, retry):
    async def exercise():
        service = HazardService()
        transport = httpx.MockTransport(
            lambda request: httpx.Response(429, headers={"Retry-After": retry})
        )
        original = httpx.AsyncClient
        monkeypatch.setattr(
            httpx,
            "AsyncClient",
            lambda transport=transport, **kw: original(transport=transport, **kw),
        )
        result = await service.snapshot("live")
        assert result["error"] and result["retry_after_seconds"] > 3500

    asyncio.run(exercise())


def test_bounded_download_and_valid_empty(monkeypatch):
    async def exercise():
        original = httpx.AsyncClient
        for body, expected in [
            (b"x" * 2_000_001, True),
            (json.dumps({"events": []}).encode(), False),
        ]:
            transport = httpx.MockTransport(
                lambda request, body=body: httpx.Response(200, content=body)
            )
            monkeypatch.setattr(
                httpx,
                "AsyncClient",
                lambda transport=transport, **kw: original(transport=transport, **kw),
            )
            result = await HazardService().snapshot("live")
            assert bool(result["error"]) is expected
            assert result["items"] == []
            if not expected:
                assert result["status"] == "ready"

    asyncio.run(exercise())


def test_default_endpoint_never_fetches(monkeypatch):
    service = HazardService()
    monkeypatch.setattr(api, "hazards", service)

    async def forbidden():
        pytest.fail("Unexpected network request")

    monkeypatch.setattr(service, "fetch", forbidden)
    with TestClient(app) as client:
        assert client.get("/api/v1/global/hazards").json()["status"] == "unavailable"
        assert (
            client.get(
                "/api/v1/global/hazards", headers={"x-atlas-data-mode": "invalid"}
            ).status_code
            == 422
        )
