import asyncio
from copy import deepcopy
from datetime import datetime, timedelta
from unittest.mock import patch

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api import seismic as api
from app.intelligence.providers import ProviderError
from app.intelligence.seismic import (
    DEMO_CLOCK,
    RequestGuard,
    SeismicEvent,
    SeismicFilters,
    SeismicService,
    USGSProvider,
    create_seismic_services,
    milliseconds,
    normalize_batch,
)
from app.intelligence.seismic_demo import (
    SeismicFixtureProvider,
    fixture_feature,
    fixture_geojson,
)
from app.intelligence.service import RefreshLimited
from app.main import app


def event():
    return normalize_batch(fixture_geojson(), "synthetic-seismic")[0][0]


@pytest.mark.parametrize(
    "key,value",
    [
        ("latitude", float("nan")),
        ("longitude", 181.0),
        ("latitude", True),
        ("magnitude", float("inf")),
        ("depth_km", float("nan")),
        ("tsunami_flag", True),
        ("id", "bad/id"),
        ("detail_url", "https://earthquake.usgs.gov.evil.test/earthquakes/eventpage/x"),
        ("detail_url", "javascript:alert(1)"),
    ],
)
def test_schema_validation(key, value):
    with pytest.raises(ValidationError):
        SeismicEvent.model_validate(event().model_dump() | {key: value})


def test_units_timestamps_optional_fields_and_safe_links():
    features = fixture_geojson()
    parsed, rejected, generated, truncated = normalize_batch(
        features, "synthetic-seismic"
    )
    assert rejected == 0 and generated == DEMO_CLOCK and not truncated
    assert "demo-deleted" not in {e.id for e in parsed}
    shallow = next(e for e in parsed if e.id == "demo-shallow")
    assert shallow.depth_km == -1.2 and shallow.magnitude_type == "ml"
    missing = next(e for e in parsed if e.id == "demo-missing")
    assert (
        missing.magnitude is None
        and missing.felt_reports is None
        and missing.depth_km is None
    )
    revised = SeismicEvent.model_validate(
        shallow.model_dump() | {"updated_at": "2026-01-31T17:30:00+05:30"}
    )
    assert revised.updated_at == DEMO_CLOCK
    with pytest.raises(ValueError):
        milliseconds(True)
    with pytest.raises(ValidationError):
        SeismicEvent.model_validate(
            shallow.model_dump() | {"occurred_at": "2026-01-01"}
        )
    features["features"][0]["properties"]["url"] = (
        "https://earthquake.usgs.gov/earthquakes/eventpage/us123/origin"
    )
    assert next(
        e for e in normalize_batch(features, "usgs")[0] if e.id == "demo-main"
    ).detail_url.endswith("/origin")
    features["features"][0]["properties"]["url"] = "https://evil.example"
    assert (
        next(
            e for e in normalize_batch(features, "usgs")[0] if e.id == "demo-main"
        ).detail_url
        is None
    )


def test_partial_invalid_dedup_revisions_and_deletion_order():
    payload = fixture_geojson(2)
    payload["features"].append({"type": "Feature", "id": "bad"})
    parsed, rejected, _, _ = normalize_batch(payload, "usgs")
    assert rejected == 1
    assert next(e for e in parsed if e.id == "demo-main").magnitude == 5.7
    reverse = deepcopy(payload)
    reverse["features"].reverse()
    assert normalize_batch(reverse, "usgs")[0] == parsed
    assert not any(e.id == "demo-deleted" for e in parsed)
    payload["features"] = [
        dict(
            type="Feature",
            id="deleted",
            geometry=None,
            properties={
                "status": "deleted",
                "updated": int(DEMO_CLOCK.timestamp() * 1000),
            },
        )
    ]
    assert normalize_batch(payload, "usgs")[0] == []
    payload["features"] = [{"broken": True}]
    with pytest.raises(ProviderError):
        normalize_batch(payload, "usgs")
    payload["features"] = [fixture_feature("x")] * 1001
    with pytest.raises(ProviderError):
        normalize_batch(payload, "usgs")


def test_shared_cache_coalescing_revisions_deleted_and_ttl():
    class SlowFixture(SeismicFixtureProvider):
        async def fetch(self):
            await asyncio.sleep(0.01)
            return await super().fetch()

    async def check():
        provider = SlowFixture(1)
        service = SeismicService(1, provider)
        a, b = await asyncio.gather(service.refresh(), service.refresh())
        assert a == b and provider.cycle == 1
        a.objects.clear()
        assert service.snapshot().objects
        with pytest.raises(RefreshLimited):
            await service.refresh()
        assert not service.snapshot().stale
        service._expires = 0
        assert service.snapshot().stale
        service._next_request = 0
        revised = await service.refresh()
        assert next(e for e in revised.objects if e.id == "demo-main").magnitude == 5.7
        assert not any(e.id == "demo-retired" for e in revised.objects)
        provider.scenario = "error"
        service._next_request = 0
        failed = await service.refresh()
        assert (
            failed.source.status == "error"
            and failed.stale
            and failed.objects == revised.objects
        )

    asyncio.run(check())


@pytest.mark.parametrize("days", [1, 7, 30])
def test_api_windows_and_filters(days):
    services = {
        day: SeismicService(day, SeismicFixtureProvider(day)) for day in (1, 7, 30)
    }
    with patch.object(api, "services", services), TestClient(app) as client:
        assert client.get(f"/api/v1/seismic/events?days={days}").json()["events"] == []
        result = client.post(f"/api/v1/seismic/refresh?days={days}")
        assert result.status_code == 200, result.text
        body = result.json()
        assert body["source"]["demo"] and body["window_days"] == days
        assert all(
            DEMO_CLOCK - timedelta(days=days)
            <= datetime.fromisoformat(e["occurred_at"].replace("Z", "+00:00"))
            <= DEMO_CLOCK
            for e in body["events"]
        )
        filtered = client.get(
            f"/api/v1/seismic/events?days={days}&min_magnitude=4&max_depth=20&limit=2"
        ).json()
        assert len(filtered["events"]) <= 2 and filtered["matched"] >= len(
            filtered["events"]
        )
        assert all(
            e["magnitude"] >= 4 and e["depth_km"] <= 20 for e in filtered["events"]
        )
        region = client.get(
            f"/api/v1/seismic/events?days={days}&south=-25&north=-15&west=170&east=-170"
        ).json()
        assert [e["id"] for e in region["events"]] == ["demo-dateline"]
        missing = client.get(
            f"/api/v1/seismic/events?days={days}&search=demo-missing&min_magnitude=0"
        ).json()
        assert missing["events"] == []
        assert client.get(f"/api/v1/seismic/sources?days={days}").status_code == 200
        assert client.post(f"/api/v1/seismic/refresh?days={days}").status_code == 429
        assert (
            client.post(
                f"/api/v1/seismic/refresh?days={days}",
                headers={"Origin": "https://evil.example"},
            ).status_code
            == 403
        )


@pytest.mark.parametrize(
    "query",
    [
        "days=2",
        "days=31",
        "min_magnitude=nan",
        "min_depth=5&max_depth=-5",
        "south=10",
        "south=20&north=10&west=0&east=10",
        "limit=1001",
        "max_depth=inf",
        "url=https://evil.example",
    ],
)
def test_api_invalid_parameters(query):
    with TestClient(app) as client:
        assert client.get("/api/v1/seismic/events?" + query).status_code == 422


def test_mocked_usgs_request_and_global_guard():
    calls = []

    def handler(request):
        calls.append(request)
        assert request.url.host == "earthquake.usgs.gov"
        assert (
            request.url.params["limit"] == "1000"
            and request.url.params["eventtype"] == "earthquake"
        )
        assert request.url.params["includedeleted"] == "true"
        start = datetime.fromisoformat(request.url.params["starttime"])
        end = datetime.fromisoformat(request.url.params["endtime"])
        assert end - start == timedelta(days=7)
        return httpx.Response(200, json=fixture_geojson())

    async def run():
        guard = RequestGuard()
        provider = USGSProvider(7, guard, httpx.MockTransport(handler))
        await provider.fetch()
        with pytest.raises(ProviderError):
            await USGSProvider(1, guard, httpx.MockTransport(handler)).fetch()
        assert len(calls) == 1

    asyncio.run(run())


@pytest.mark.parametrize(
    "failure", ["429", "500", "302", "timeout", "oversized", "malformed"]
)
def test_provider_failures_no_fallback(failure):
    def handler(request):
        if failure == "timeout":
            raise httpx.ReadTimeout("private details")
        if failure == "oversized":
            return httpx.Response(200, content=b" " * 2000001)
        if failure == "malformed":
            return httpx.Response(200, content=b"{invalid")
        return httpx.Response(int(failure), headers={"Retry-After": "3600"})

    async def run():
        guard = RequestGuard()
        service = SeismicService(
            1, USGSProvider(1, guard, httpx.MockTransport(handler))
        )
        snapshot = await service.refresh()
        assert (
            snapshot.source.status == "error"
            and not snapshot.source.demo
            and not snapshot.objects
        )
        assert "private" not in snapshot.model_dump_json()
        if failure == "429":
            assert guard.next_request > 0

    asyncio.run(run())


def test_scenarios_and_configuration(monkeypatch):
    for scenario in ("empty", "stale", "error"):
        snapshot = asyncio.run(
            SeismicService(1, SeismicFixtureProvider(1, scenario)).refresh()
        )
        assert snapshot.source.demo
        if scenario == "empty":
            assert snapshot.objects == []
        if scenario == "stale":
            assert snapshot.stale
        if scenario == "error":
            assert snapshot.source.status == "error"
    monkeypatch.setenv("ATLAS_SEISMIC_MODE", "invalid")
    with pytest.raises(ValueError):
        create_seismic_services()
    monkeypatch.setenv("ATLAS_SEISMIC_MODE", "off")
    assert create_seismic_services()[1].snapshot().source.status == "unconfigured"
    with pytest.raises(ValidationError):
        SeismicFilters(days=2)


def test_no_content_is_honest_empty_catalog():
    provider = USGSProvider(
        1, RequestGuard(), httpx.MockTransport(lambda request: httpx.Response(204))
    )
    snapshot = asyncio.run(SeismicService(1, provider).refresh())
    assert snapshot.objects == [] and snapshot.source.status == "ready"
    assert snapshot.generated_at is None
