import sqlite3
from datetime import UTC, datetime, timedelta
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.intelligence.adsblol import normalize_aircraft
from app.library.models import Identity, Investigation
from app.library.store import LibraryError, LibraryStore
from app.main import app


def aircraft(identity="abc123", source="adsblol", age=0):
    obj = normalize_aircraft(
        dict(
            hex=identity,
            lat=33,
            lon=-97,
            seen_pos=age,
            alt_geom=30000,
            gs=450,
            track=90,
            flight=" REAL1 ",
        ),
        datetime.now(UTC).timestamp(),
    )
    return obj.model_copy(update={"source": source})


def test_restart_dedup_provider_policy_and_freshness(tmp_path):
    path = tmp_path / "tracking.sqlite3"
    first = LibraryStore(path)
    obj = aircraft()
    first.capture([obj, obj, aircraft(source="opensky")])
    second = LibraryStore(path)
    rows = second.history()
    assert len(rows) == 1 and rows[0]["object"]["id"] == "abc123"
    assert rows[0]["kind"] == "observation" and "ODbL" in rows[0]["attribution"]
    assert rows[0]["object"]["altitude"] == 9144
    assert (
        rows[0]["object"]["observed_at"] == obj.model_dump(mode="json")["observed_at"]
    )
    stamp = rows[0]["ingested_at"]
    second.capture([obj])
    assert second.history()[0]["ingested_at"] == stamp
    assert second.status()["hours"] == 24
    assert "credential" not in {
        r[0]
        for r in sqlite3.connect(path).execute(
            "SELECT name FROM sqlite_master WHERE type='table'"
        )
    }


def test_watchlists_investigations_revision_clear_and_retention(tmp_path):
    path = tmp_path / "db"
    store = LibraryStore(path)
    store.capture([aircraft()])
    record = store.history()[0]
    identity = Identity(category="aircraft", source="adsblol", object_id="abc123")
    list_id = store.name_list("Flights")
    store.entry(list_id, identity)
    store.entry(list_id, identity)
    saved = Investigation(
        title="Review",
        description="Description",
        notes="<script> notes stay text",
        identities=[identity],
        record_ids=[record["record_id"]],
        region=dict(south=31, north=35, west=-99, east=-95),
    )
    identifier = store.save_investigation(saved)
    again = LibraryStore(path)
    assert len(again.lists()[0]["entries"]) == 1
    assert again.lists()[0]["entries"][0]["last_known"]["object"]["id"] == "abc123"
    data = again.investigations()[0]
    assert data["notes"] == saved.notes and data["region"]["west"] == -99
    update = saved.model_copy(update={"title": "Renamed", "revision": 1})
    again.save_investigation(update, identifier)
    with pytest.raises(LibraryError, match="changed"):
        again.save_investigation(update, identifier)
    with again.connect() as db:
        db.execute(
            "UPDATE records SET ingested_at=?",
            ((datetime.now(UTC) - timedelta(hours=2)).isoformat(),),
        )
    again.retention(1)
    assert again.history() == []
    assert again.investigations()[0]["record_ids"] == [record["record_id"]]
    assert again.lists()[0]["entries"][0]["last_known"] is None
    again.clear()
    assert again.lists() and again.investigations()
    again.delete("investigations", identifier)
    again.delete("watchlists", list_id)
    assert again.investigations() == [] and again.lists() == []


def test_migration_corruption_future_schema_failed_writes_and_limits(
    tmp_path, monkeypatch
):
    from app.library import store as module

    path = tmp_path / "db"
    instance = LibraryStore(path)
    instance.status()
    with instance.connect() as db:
        db.execute("DROP TABLE watch_entries")
        db.execute("DROP TABLE watchlists")
        db.execute("DROP TABLE investigations")
        db.execute("PRAGMA user_version=1")
    assert LibraryStore(path).status()["schema"] == 3
    with sqlite3.connect(path) as db:
        db.execute("PRAGMA user_version=99")
    with pytest.raises(LibraryError, match="newer"):
        LibraryStore(path).status()
    broken = tmp_path / "broken"
    broken.write_bytes(b"not sqlite")
    original = broken.read_bytes()
    with pytest.raises(LibraryError):
        LibraryStore(broken).status()
    assert broken.read_bytes() == original
    monkeypatch.setattr(module, "MAX_RECORDS", 3)
    clean = LibraryStore(tmp_path / "clean")
    clean.capture([aircraft(f"{i:06x}") for i in range(5)])
    assert clean.status()["records"] == 3
    with patch(
        "app.library.store.sqlite3.connect",
        side_effect=sqlite3.OperationalError("disk full"),
    ):
        clean.capture(
            [aircraft()]
        )  # Live ingestion remains valid, status exposes failure.
        assert clean.error
        with pytest.raises(LibraryError):
            clean.status()
    assert clean.status()["records"] == 3


def test_api_boundaries_pagination_and_saved_history(isolated_library):
    isolated_library.capture([aircraft(f"{i:06x}") for i in range(105)])
    with TestClient(app, base_url="http://127.0.0.1") as client:
        headers = {
            "X-Atlas-Library": "1",
            "Origin": "http://127.0.0.1",
            "Sec-Fetch-Site": "same-origin",
        }
        assert client.get("/api/v1/library/status").status_code == 403
        assert (
            client.get(
                "/api/v1/library/status",
                headers={**headers, "Origin": "http://127.0.0.1:9999"},
            ).status_code
            == 403
        )
        assert (
            client.get(
                "/api/v1/library/status",
                headers={**headers, "Sec-Fetch-Site": "cross-site"},
            ).status_code
            == 403
        )
        page = client.get("/api/v1/library/records", headers=headers).json()
        assert len(page) == 50
        second = client.get(
            "/api/v1/library/records",
            params={"before": page[-1]["record_id"]},
            headers=headers,
        ).json()
        assert set(r["record_id"] for r in page).isdisjoint(
            r["record_id"] for r in second
        )
        history = client.get("/api/v1/library/history", headers=headers).json()
        assert (
            history["archive"]
            and not history["demo"]
            and len(history["observations"]) == 105
        )
        anchored = client.get(
            "/api/v1/library/history",
            params={"before": page[-1]["record_id"]},
            headers=headers,
        ).json()
        assert anchored["observations"] and all(
            r["record_id"] < page[-1]["record_id"] for r in anchored["observations"]
        )
        assert (
            client.put(
                "/api/v1/library/retention", json={"hours": 169}, headers=headers
            ).status_code
            == 422
        )
        assert (
            client.post(
                "/api/v1/library/watchlists", content="x" * 70000, headers=headers
            ).status_code
            == 413
        )
        identifier = client.post(
            "/api/v1/library/watchlists", json={"title": "Local"}, headers=headers
        ).json()
        assert (
            client.post(
                f"/api/v1/library/watchlists/{identifier}/entries",
                headers=headers,
                json={
                    "category": "aircraft",
                    "source": "opensky",
                    "object_id": "abc123",
                },
            ).status_code
            == 422
        )
        assert (
            client.delete("/api/v1/library/history", headers=headers).status_code == 200
        )
        assert (
            client.get("/api/v1/library/history", headers=headers).json()[
                "observations"
            ]
            == []
        )


def test_satellite_saved_predictions_gp_metadata_and_non_reused_references(tmp_path):
    from app.intelligence.orbits import propagate
    from app.intelligence.satellites import SatelliteProvider, SatelliteSettings

    provider = SatelliteProvider(SatelliteSettings(mode="demo"))
    element, sat = provider.elements[0]
    obj = propagate(element, sat, element.EPOCH, "celestrak")
    path = tmp_path / "satellite.sqlite3"
    instance = LibraryStore(path)
    instance.capture([obj], elements=provider.elements)
    first = instance.history()[0]
    assert first["kind"] == "prediction" and first["object"]["satellite"]
    assert instance.status()["elements"] == 1
    assert (
        instance.history(category="satellite", object_id=obj.satellite.norad_id)[0][
            "object"
        ]["id"]
        == obj.id
    )
    list_id = instance.name_list("Satellites")
    instance.entry(
        list_id,
        Identity(
            category="satellite", source="celestrak", object_id=obj.satellite.norad_id
        ),
    )
    assert instance.lists()[0]["entries"][0]["last_known"]["object"]["id"] == obj.id
    instance.capture([obj], elements=provider.elements)
    assert len(instance.history()) == 1
    restarted = LibraryStore(path)
    assert restarted.history()[0]["object"] == first["object"]
    restarted.clear()
    restarted.capture([obj], elements=provider.elements)
    assert restarted.history()[0]["record_id"] > first["record_id"]
    assert restarted.history(record_ids=[first["record_id"]]) == []
    with restarted.connect() as db:
        db.execute("UPDATE records SET payload='invalid json'")
    with pytest.raises(LibraryError, match="Invalid stored"):
        restarted.history()


def test_satellite_cache_moves_outside_release_without_resetting_guard(
    tmp_path, monkeypatch
):
    import json

    from app.intelligence import satellites

    old = tmp_path / "old/.satellite-cache.json"
    old.parent.mkdir()
    state = {
        "next_attempt": 9999999999,
        "halted": True,
        "loaded_at": None,
        "records": [],
    }
    old.write_text(json.dumps(state))
    original = old.read_bytes()
    target = tmp_path / "user/ATLAS/cache/satellites.json"
    monkeypatch.setattr(satellites, "CACHE_PATH", target)
    monkeypatch.setattr(satellites, "USER_CACHE_PATH", target)
    monkeypatch.setattr(satellites, "LEGACY_CACHE_PATH", old)
    provider = satellites.SatelliteProvider(
        satellites.SatelliteSettings(mode="celestrak")
    )
    assert provider.halted and provider.next_attempt == 9999999999
    assert target.read_bytes() == original and old.read_bytes() == original


def test_identity_only_investigation_captures_available_reference_without_changing_notes(
    tmp_path,
):
    instance = LibraryStore(tmp_path / "auto.sqlite3")
    instance.capture([aircraft()])
    draft = Investigation(
        title="  Case  ",
        notes="\n  Preserve exact whitespace.  \n",
        identities=[
            Identity(category="aircraft", source="adsblol", object_id="abc123")
        ],
    )
    instance.save_investigation(draft)
    saved = instance.investigations()[0]
    assert saved["title"] == "Case"
    assert saved["notes"] == draft.notes
    assert saved["record_ids"] == [instance.history()[0]["record_id"]]
