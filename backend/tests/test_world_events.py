"""Explicitly synthetic boundary fixtures plus a separately sourced real export."""

import asyncio
import io
from datetime import UTC, datetime, timedelta
from zipfile import ZipFile

import httpx
import pytest
from fastapi.testclient import TestClient

from app.events.model import (
    canonical_url,
    deduplicate,
    normalize_articles,
    normalize_export,
    normalize_hazards,
    source_url,
)
from app.events.service import EventService
from app.main import app


def article(url="https://news.example.org/story", **updates):
    return {
        "title": "SYNTHETIC airport closure",
        "url": url,
        "seendate": datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ"),
        "sourcecountry": "India",
        **updates,
    }


def export(geo="4", lat="28.6", lon="77.2", identity="123"):
    row = [""] * 61
    for i, value in {
        0: identity,
        1: "20250102",
        6: "SYNTHETIC ACTOR",
        16: "SYNTHETIC TARGET",
        25: "1",
        28: "19",
        51: geo,
        52: "Synthetic city reference",
        53: "IN",
        56: lat,
        57: lon,
        59: "20261119121500",
        60: "https://news.example.org/action",
    }.items():
        row[i] = value
    buffer = io.BytesIO()
    with ZipFile(buffer, "w") as archive:
        archive.writestr("test.export.CSV", "\t".join(row))
    return buffer.getvalue()


def test_discovery_never_becomes_publication_or_event_country():
    row = normalize_articles({"articles": [article()]})[0]
    assert row["published_at"] is None and row["occurred_at"] is None
    assert row["discovered_at"] and row["location"] is None and row["country"] is None
    assert row["category"] == "transportation"
    assert "inference" in row["category_method"]


@pytest.mark.parametrize(
    "geo,precision",
    [
        ("1", "country centroid"),
        ("2", "region reference"),
        ("4", "city / landmark reference"),
        ("0", "unlocated"),
    ],
)
def test_only_action_geometry_with_explicit_precision(geo, precision):
    row = normalize_export(export(geo=geo))[0]
    assert row["geo_precision"] == precision
    assert (row["location"] is None) == (geo == "0")
    assert row["occurred_at"].startswith("2025-01-02")
    assert row["discovered_at"].startswith("2026-11-19")
    assert row["published_at"] is None
    assert "unverified" in row["verification"]


@pytest.mark.parametrize("lat,lon", [("NaN", "0"), ("91", "0"), ("0", "181"), ("", "")])
def test_bad_coordinates_keep_unlocated_record(lat, lon):
    assert normalize_export(export(lat=lat, lon=lon))[0]["location"] is None


def test_conservative_url_dedup_and_distinct_incidents():
    rows = normalize_articles(
        {
            "articles": [
                article(),
                article(url="https://news.example.org/story?utm_source=copy#frag"),
                article(url="https://other.example.org/story"),
            ]
        }
    )
    assert len(rows) == 2
    assert len(rows[0]["links"]) == 2
    first = normalize_export(export())[0]
    other = normalize_export(export(identity="456"))[0]
    assert len(deduplicate([first, other, first])) == 2
    assert "verified" not in first["verification"].replace("unverified", "")
    assert (
        canonical_url("https://news.example.org/a?b=2&utm_x=a&a=1#x")
        == "https://news.example.org/a?a=1&b=2"
    )


@pytest.mark.parametrize(
    "url",
    [
        "javascript:alert(1)",
        "file:///C:/secret",
        "https://u:p@example.org/",
        "https://127.0.0.1/a",
        "https://localhost/a",
        "https://device.local/a",
        "https://example.org:8002/",
        "https://example.org\\@evil.org/",
        "https://example.org/\n",
    ],
)
def test_external_url_boundary(url):
    assert source_url(url) is None


def test_malformed_records_and_envelopes():
    assert (
        normalize_articles(
            {
                "articles": [
                    None,
                    {},
                    article(seendate="unknown"),
                    article(url="javascript:bad"),
                ]
            }
        )
        == []
    )
    with pytest.raises(ValueError):
        normalize_articles({"invalid": []})
    with pytest.raises(ValueError):
        normalize_export(b"not a zip")


def test_hazard_geometry_is_not_onset_or_publication():
    row = normalize_hazards(
        [
            {
                "id": "hazard:TEST",
                "name": "Synthetic",
                "url": "https://eonet.gsfc.nasa.gov/api/v3/events/TEST",
                "latitude": 1,
                "longitude": 2,
                "observed_at": "2026-01-01T00:00:00Z",
            }
        ],
        "2026-01-02T00:00:00Z",
    )[0]
    assert row["published_at"] is None
    assert row["occurrence_precision"] == "geometry time; not event onset"
    assert row["discovered_at"] == "2026-01-02T00:00:00Z"


def test_cache_retention_restart_and_no_demo_offline_requests(tmp_path, monkeypatch):
    async def run():
        service = EventService(tmp_path / "events.json")
        calls = []

        async def fetch(name, state):
            calls.append(name)
            return (
                normalize_articles({"articles": [article()]})
                if name == "GDELT DOC"
                else []
            )

        monkeypatch.setattr(service, "fetch", fetch)
        await service.snapshot("offline", True)
        await service.snapshot("demo", True)
        assert not calls
        snapshot = await service.snapshot("live", True)
        assert len(snapshot["items"]) == 1 and len(calls) == 2
        await asyncio.gather(*(service.snapshot("live", True) for _ in range(5)))
        assert len(calls) == 2
        restored = EventService(service.path)
        monkeypatch.setattr(restored, "fetch", fetch)
        snapshot = await restored.snapshot("offline")
        assert (
            len(snapshot["items"]) == 1 and snapshot["providers"]["GDELT DOC"]["stale"]
        )
        await restored.snapshot("live", True)
        assert len(calls) == 2
        restored.rows[0]["discovered_at"] = (
            datetime.now(UTC) - timedelta(days=8)
        ).isoformat()
        assert not (await restored.snapshot("offline"))["items"]

    asyncio.run(run())


def test_outage_empty_and_corrupt_cache(tmp_path, monkeypatch):
    async def run():
        path = tmp_path / "events.json"
        path.write_text("broken", encoding="utf-8")
        service = EventService(path)
        assert (await service.snapshot("offline"))["storage_error"]
        assert path.read_text() == "broken"
        service = EventService(tmp_path / "healthy.json")

        async def fail(name, state):
            raise httpx.ReadTimeout("test")

        monkeypatch.setattr(service, "fetch", fail)
        snapshot = await service.snapshot("live", True)
        assert all(
            p["stale"] and p["retry_after_seconds"] >= 899
            for p in snapshot["providers"].values()
        )
        assert snapshot["items"] == []

    asyncio.run(run())


def test_retry_after_response_and_request_size_cap(tmp_path):
    async def run():
        service = EventService(tmp_path / "test.json")
        state = {"next_attempt": 0}
        async with httpx.AsyncClient(
            transport=httpx.MockTransport(
                lambda _: httpx.Response(429, headers={"Retry-After": "3600"})
            )
        ) as client:
            with pytest.raises(httpx.HTTPStatusError):
                await service.get(client, "https://example.org/", state)
            assert state["next_attempt"] > datetime.now(UTC).timestamp() + 3590
        async with httpx.AsyncClient(
            transport=httpx.MockTransport(
                lambda _: httpx.Response(200, content=b"12345")
            )
        ) as client:
            with pytest.raises(ValueError):
                await service.get(client, "https://example.org/", state, limit=4)

    asyncio.run(run())


def test_api_read_is_cache_only_and_local(tmp_path, monkeypatch):
    from app.api import events as api

    service = EventService(tmp_path / "events.json")
    monkeypatch.setattr(api, "events", service)

    async def unexpected(*args):
        pytest.fail("Read/offline/demo must not fetch")

    monkeypatch.setattr(service, "fetch", unexpected)
    with TestClient(
        app, base_url="http://127.0.0.1", client=("127.0.0.1", 50000)
    ) as client:
        for method, path, mode in [
            ("GET", "/api/v1/events", "live"),
            ("POST", "/api/v1/events/refresh", "offline"),
            ("POST", "/api/v1/events/refresh", "demo"),
        ]:
            response = client.request(method, path, headers={"X-Atlas-Data-Mode": mode})
            assert response.status_code == 200
    with TestClient(
        app, base_url="http://127.0.0.1", client=("203.0.113.2", 50000)
    ) as client:
        assert client.get("/api/v1/events").status_code == 403
