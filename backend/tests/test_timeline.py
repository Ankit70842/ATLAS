import asyncio
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api import intelligence, maritime, satellites, seismic
from app.api.timeline import HistoryQuery, demo_history
from app.intelligence.models import IntelligenceObject
from app.intelligence.providers import FixtureProvider
from app.intelligence.temporal import AircraftHistory
from app.main import app

client = TestClient(app)


@pytest.fixture
def aircraft():
    return IntelligenceObject(
        id="abc123",
        category="aircraft",
        name="Test",
        latitude=47.0,
        longitude=8.0,
        observed_at="2026-01-01T12:00:00Z",
        source="test",
        aircraft={"icao24": "abc123"},
    )


def test_history_utc_and_validation():
    query = HistoryQuery(start="2026-01-01T13:00:00+01:00", end="2026-01-01T12:00:00Z")
    assert query.start == query.end
    assert query.start.tzinfo == UTC
    for fields in [
        dict(start="2026-01-01T12:00:00"),
        dict(start="2026-01-01T12:00:00Z"),
        dict(start="2026-02-01T00:00:00Z", end="2026-01-01T00:00:00Z"),
        dict(start="2026-01-01T00:00:00Z", end="2026-03-01T00:00:00Z"),
        dict(limit=5001),
    ]:
        with pytest.raises(ValidationError):
            HistoryQuery(**fields)


def test_retention_order_dedup_and_age(aircraft):
    history = AircraftHistory()
    now = aircraft.observed_at
    points = [
        aircraft.model_copy(update={"observed_at": now - timedelta(seconds=i)})
        for i in range(100)
    ]
    history.add(list(reversed(points)) + points, now)
    assert len(history.records) == 60
    assert min(
        v.object.observed_at for v in history.records.values()
    ) == now - timedelta(seconds=59)
    # Returned data does not alias a mutable ingestion object.
    aircraft.latitude = 0.0
    assert next(iter(history.records.values())).object.latitude == 47.0
    history.prune(now + timedelta(hours=3))
    assert not history.records


def test_count_byte_and_future_bounds(aircraft):
    history = AircraftHistory()
    history.max_records = 2
    now = aircraft.observed_at
    history.add(
        [
            aircraft.model_copy(update={"observed_at": now - timedelta(seconds=i)})
            for i in range(5)
        ],
        now,
    )
    assert len(history.records) == 2
    history.max_bytes = 1
    history.prune(now)
    assert not history.records
    history.add(
        [aircraft.model_copy(update={"observed_at": now + timedelta(minutes=1)})], now
    )
    assert not history.records


def test_real_ingestion_retains_observations(monkeypatch):
    from app.intelligence.service import IngestionService, Settings

    service = IngestionService(Settings(), FixtureProvider())
    monkeypatch.setattr(intelligence, "service", service)
    asyncio.run(service.refresh())
    assert len(service.aircraft_history.records) == 4
    assert all(
        v.kind == "synthetic" and v.ingested_at is not None
        for v in service.aircraft_history.records.values()
    )


def test_demo_api_has_gaps_provenance_and_actual_selected_time():
    response = client.get("/api/v1/timeline/history?demo=true")
    assert response.status_code == 200
    data = response.json()
    assert data["demo"] and len(data["events"]) == 3
    assert all(v["kind"] == "synthetic" for v in data["observations"])
    assert all(v["object"]["category"] == "aircraft" for v in data["observations"])
    start = datetime.fromisoformat(data["start"])
    aircraft_times = {
        datetime.fromisoformat(v["object"]["observed_at"])
        for v in data["observations"]
        if v["object"]["category"] == "aircraft"
    }
    assert start + timedelta(minutes=5) not in aircraft_times
    assert data["weather"]["points"][0]["valid_at"] == data["start"]
    a = client.get(
        "/api/v1/timeline/satellites", params={"at": data["start"], "demo": True}
    ).json()
    b = client.get(
        "/api/v1/timeline/satellites",
        params={"at": (start + timedelta(minutes=1)).isoformat(), "demo": True},
    ).json()
    assert len(a["objects"]) == 1
    assert a["objects"][0]["satellite"]["propagated_at"] == data["start"]
    assert a["objects"][0]["latitude"] != b["objects"][0]["latitude"]
    assert "not an observation" in a["kind"]
    outside = client.get(
        "/api/v1/timeline/satellites",
        params={"at": (start + timedelta(days=15)).isoformat(), "demo": True},
    ).json()
    assert outside["objects"] == [] and outside["failed"] == 1


@pytest.mark.parametrize(
    "query",
    [
        "start=bad&end=bad",
        "start=2026-01-01T00:00:00&end=2026-01-02T00:00:00Z",
        "limit=5001",
        "start=2026-01-01T00:00:00Z&end=2026-03-01T00:00:00Z",
    ],
)
def test_api_invalid_ranges(query):
    assert client.get(f"/api/v1/timeline/history?{query}").status_code == 422


def test_local_restriction_and_prediction_timestamp():
    assert (
        client.get(
            "/api/v1/timeline/history", headers={"origin": "https://other.example"}
        ).status_code
        == 403
    )
    assert (
        client.get("/api/v1/timeline/satellites?at=2026-01-01T00:00:00").status_code
        == 422
    )


def test_history_excludes_dormant_ais_store_without_fetch(monkeypatch):
    from app.intelligence.maritime_demo import MaritimeFixtureProvider
    from app.intelligence.maritime_history import MaritimeService
    from app.intelligence.service import Settings

    service = MaritimeService(Settings(), MaritimeFixtureProvider())
    asyncio.run(service.refresh())
    monkeypatch.setattr(maritime, "service", service)
    monkeypatch.setattr(
        service.provider,
        "fetch",
        lambda: pytest.fail("Timeline must not fetch providers"),
    )
    result = client.get("/api/v1/timeline/history?limit=3").json()
    vessels = [
        v for v in result["observations"] if v["object"]["category"] == "maritime"
    ]
    assert vessels == []
    assert all("maritime" not in source["id"] for source in result["sources"])


def test_empty_sources_are_honest(monkeypatch):
    from app.intelligence.maritime_history import MaritimeService
    from app.intelligence.service import IngestionService, Settings

    monkeypatch.setattr(intelligence, "service", IngestionService(Settings()))
    monkeypatch.setattr(maritime, "service", MaritimeService(Settings()))
    monkeypatch.setattr(satellites, "service", IngestionService(Settings()))
    monkeypatch.setattr(seismic, "services", {})
    result = client.get("/api/v1/timeline/history").json()
    assert (
        result["start"] is None and not result["observations"] and not result["events"]
    )
    assert result["weather"] is None
    assert (
        client.get("/api/v1/timeline/satellites?at=2026-01-01T00:00:00Z").json()[
            "objects"
        ]
        == []
    )


def test_demo_repeatable():
    a, b = asyncio.run(demo_history()), asyncio.run(demo_history())
    assert a.observations == b.observations
    assert a.events == b.events
    assert a.start == b.start


@pytest.mark.parametrize("demo", [False, True])
def test_selected_aircraft_trail_is_local_bounded_and_pruned(
    monkeypatch, aircraft, demo
):
    from types import SimpleNamespace

    now = aircraft.observed_at if demo else datetime.now(UTC)
    history = AircraftHistory()
    points = [
        aircraft.model_copy(update={"observed_at": now - timedelta(seconds=i * 10)})
        for i in range(80)
    ]
    history.add(points, now, demo)
    service = SimpleNamespace(
        aircraft_history=history,
        snapshot=lambda: SimpleNamespace(
            source=SimpleNamespace(demo=demo),
            last_success_at=datetime.now(UTC),
            objects=points,
        ),
    )
    monkeypatch.setattr(intelligence, "resolve", lambda *args: service)
    response = client.get("/api/v1/intelligence/aircraft/test/abc123/trail")
    assert response.status_code == 200
    data = response.json()
    assert data["kind"] == ("synthetic" if demo else "observed")
    assert len(data["points"]) == 60
    assert data["points"] == sorted(data["points"], key=lambda p: p["observed_at"])
    assert (
        client.get("/api/v1/intelligence/aircraft/test/ffffff/trail").json()["points"]
        == []
    )
    assert (
        client.get("/api/v1/intelligence/aircraft/test/invalid/trail").status_code
        == 400
    )
    history.records = {
        key: value.model_copy(
            update={
                "object": value.object.model_copy(
                    update={"observed_at": now - timedelta(hours=3)}
                )
            }
        )
        for key, value in history.records.items()
    }
    assert (
        client.get("/api/v1/intelligence/aircraft/test/abc123/trail").json()["points"]
        == []
    )
