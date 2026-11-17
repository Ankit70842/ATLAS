"""SQLite library in LocalAppData, bounded history and user-owned references.

Only adsb.lol (ODbL), CelesTrak locally used GP/predictions, and explicit Demo
fixtures are retained. OpenSky retention is deliberately disabled. No network I/O.
"""

import json
import os
import sqlite3
import threading
import time
import uuid
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from functools import lru_cache
from pathlib import Path

from app.intelligence.models import IntelligenceObject

SCHEMA = 3
MAX_RECORDS = 20000
MAX_BYTES = 32 * 1024 * 1024
ATTRIBUTION = {
    "adsblol": "adsb.lol contributors - ODbL 1.0; https://www.adsb.lol/docs/open-data/api",
    "celestrak": "CelesTrak GP data; SGP4 prediction, not observed telemetry; https://celestrak.org/usage-policy.php",
    "demo-fixture": "ATLAS synthetic demonstration; never live",
    "demo-orbits": "ATLAS synthetic reference orbit; never live",
}


class LibraryError(Exception):
    pass


def default_path():
    return (
        Path(os.environ.get("LOCALAPPDATA", str(Path.home())))
        / "ATLAS"
        / "library"
        / "tracking.sqlite3"
    )


class LibraryStore:
    def __init__(self, path=None):
        self.path = Path(path) if path is not None else default_path()
        self.error = ""
        self._lock = threading.RLock()
        self._ready = False
        self._satellite_samples = {}

    @contextmanager
    def connect(self):
        with self._lock:
            db = None
            try:
                self.path.parent.mkdir(parents=True, exist_ok=True)
                db = sqlite3.connect(self.path, timeout=2)
                db.row_factory = sqlite3.Row
                db.execute("PRAGMA foreign_keys=ON")
                db.execute("PRAGMA secure_delete=ON")
                if not self._ready:
                    if db.execute("PRAGMA quick_check").fetchone()[0] != "ok":
                        raise LibraryError(
                            "History database needs recovery; original file was not replaced."
                        )
                    self.migrate(db)
                    self._ready = True
                db.execute("PRAGMA max_page_count=16384")  # 64 MiB at 4096 bytes/page.
                with db:
                    yield db
            except (OSError, sqlite3.Error, ValueError) as exc:
                self.error = "Local library unavailable. Live data is unaffected; check disk access/space or restore a backup with ATLAS closed."
                raise LibraryError(self.error) from exc
            except LibraryError as exc:
                self.error = str(exc)
                raise
            finally:
                if db is not None:
                    db.close()

    def migrate(self, db):
        version = db.execute("PRAGMA user_version").fetchone()[0]
        if version > SCHEMA:
            raise LibraryError(
                "Library was created by a newer ATLAS; use that version. No data changed."
            )
        if not version:
            db.execute("PRAGMA auto_vacuum=INCREMENTAL")
        db.execute("BEGIN IMMEDIATE")
        try:
            if version < 1:
                db.execute(
                    "CREATE TABLE records(id INTEGER PRIMARY KEY AUTOINCREMENT, namespace TEXT NOT NULL, category TEXT NOT NULL, source TEXT NOT NULL, object_id TEXT NOT NULL, observed_at TEXT NOT NULL, ingested_at TEXT NOT NULL, fresh_until TEXT NOT NULL, kind TEXT NOT NULL, attribution TEXT NOT NULL, payload TEXT NOT NULL, UNIQUE(namespace,source,category,object_id,observed_at))"
                )
                db.execute(
                    "CREATE INDEX records_identity ON records(namespace,category,source,object_id,observed_at)"
                )
                db.execute(
                    "CREATE INDEX records_time ON records(namespace,observed_at)"
                )
                db.execute("CREATE INDEX records_ingested ON records(ingested_at)")
                db.execute(
                    "CREATE TABLE settings(id INTEGER PRIMARY KEY, hours INTEGER NOT NULL)"
                )
                db.execute("INSERT INTO settings VALUES(1,24)")
                db.execute(
                    "CREATE TABLE elements(source TEXT, object_id TEXT, epoch TEXT, ingested_at TEXT, payload TEXT, PRIMARY KEY(source,object_id,epoch))"
                )
            if version < 2:
                db.execute(
                    "CREATE TABLE watchlists(id TEXT PRIMARY KEY, title TEXT NOT NULL, created_at TEXT NOT NULL, modified_at TEXT NOT NULL)"
                )
                db.execute(
                    "CREATE TABLE watch_entries(list_id TEXT NOT NULL REFERENCES watchlists(id) ON DELETE CASCADE, category TEXT NOT NULL, source TEXT NOT NULL, object_id TEXT NOT NULL, PRIMARY KEY(list_id,category,source,object_id))"
                )
                db.execute(
                    "CREATE TABLE investigations(id TEXT PRIMARY KEY, title TEXT NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL, modified_at TEXT NOT NULL, revision INTEGER NOT NULL)"
                )
            if version < 3:
                db.execute(
                    "UPDATE records SET object_id=substr(object_id,7) WHERE category='satellite' AND object_id LIKE 'norad-%'"
                )
            db.execute(f"PRAGMA user_version={SCHEMA}")
            db.commit()
        except Exception:
            db.rollback()
            raise

    def prune(self, db):
        hours = db.execute("SELECT hours FROM settings WHERE id=1").fetchone()[0]
        cutoff = (datetime.now(UTC) - timedelta(hours=hours)).isoformat()
        db.execute("DELETE FROM records WHERE ingested_at<?", (cutoff,))
        db.execute("DELETE FROM elements WHERE ingested_at<?", (cutoff,))
        db.execute(
            "DELETE FROM records WHERE id NOT IN (SELECT id FROM records ORDER BY id DESC LIMIT ?)",
            (MAX_RECORDS,),
        )
        # Delete oldest batches until the logical history budget is satisfied.
        while (
            db.execute(
                "SELECT COALESCE(SUM(length(payload)),0) FROM records"
            ).fetchone()[0]
            > MAX_BYTES
        ):
            db.execute(
                "DELETE FROM records WHERE id IN (SELECT id FROM records ORDER BY id LIMIT 500)"
            )
        db.execute(
            "DELETE FROM elements WHERE rowid NOT IN (SELECT rowid FROM elements ORDER BY ingested_at DESC LIMIT 1000)"
        )

    def capture(self, objects, demo=False, elements=()):
        now = datetime.now(UTC)
        accepted = []
        for obj in objects[:500]:
            if obj.source not in ATTRIBUTION or obj.category not in (
                "aircraft",
                "satellite",
            ):
                continue
            synthetic = obj.source.startswith("demo-")
            if synthetic != demo:
                continue
            if (
                obj.category == "aircraft"
                and not obj.aircraft
                or obj.category == "satellite"
                and not obj.satellite
            ):
                continue
            if len(obj.model_dump_json().encode()) > 16384:
                continue
            key = (obj.source, obj.id)
            if (
                obj.satellite
                and time.monotonic() - self._satellite_samples.get(key, -1e9) < 60
            ):
                continue
            accepted.append(obj)
        if not accepted:
            return
        try:
            with self.connect() as db:
                for obj in accepted:
                    kind = (
                        "synthetic"
                        if demo
                        else "prediction"
                        if obj.satellite
                        else "observation"
                    )
                    db.execute(
                        "INSERT OR IGNORE INTO records(namespace,category,source,object_id,observed_at,ingested_at,fresh_until,kind,attribution,payload) VALUES(?,?,?,?,?,?,?,?,?,?)",
                        (
                            "demo" if demo else "live",
                            obj.category,
                            obj.source,
                            obj.satellite.norad_id
                            if obj.satellite
                            else obj.aircraft.icao24,
                            obj.observed_at.isoformat(),
                            now.isoformat(),
                            (
                                obj.observed_at
                                + timedelta(seconds=120 if obj.satellite else 60)
                            ).isoformat(),
                            kind,
                            ATTRIBUTION[obj.source],
                            obj.model_dump_json(),
                        ),
                    )
                for element, _ in elements[:100]:
                    if demo:
                        continue
                    db.execute(
                        "INSERT OR IGNORE INTO elements VALUES(?,?,?,?,?)",
                        (
                            "celestrak",
                            str(element.NORAD_CAT_ID),
                            element.EPOCH.isoformat(),
                            now.isoformat(),
                            element.model_dump_json(),
                        ),
                    )
                self.prune(db)
            self.error = ""
            for obj in accepted:
                if obj.satellite:
                    self._satellite_samples[(obj.source, obj.id)] = time.monotonic()
            if len(self._satellite_samples) > 200:
                self._satellite_samples.clear()
        except LibraryError:
            pass  # Retention failure must never relabel/fail a valid live fetch.

    def status(self):
        with self.connect() as db:
            self.prune(db)
            count = db.execute("SELECT count(*) FROM records").fetchone()[0]
            hours = db.execute("SELECT hours FROM settings WHERE id=1").fetchone()[0]
            elements = db.execute("SELECT count(*) FROM elements").fetchone()[0]
        return dict(
            path=str(self.path),
            schema=SCHEMA,
            hours=hours,
            records=count,
            elements=elements,
            bytes=self.path.stat().st_size,
            max_bytes=64 * 1024 * 1024,
            max_records=MAX_RECORDS,
            error=self.error,
            policy="adsb.lol ODbL and CelesTrak local GP/predictions; OpenSky retention disabled. No credentials. Exports remain restricted.",
        )

    def history(
        self,
        namespace="live",
        category=None,
        source=None,
        object_id=None,
        before=None,
        limit=100,
        record_ids=None,
    ):
        conditions, params = ["namespace=?"], [namespace]
        for column, value in (
            ("category", category),
            ("source", source),
            ("object_id", object_id),
        ):
            if value is not None:
                conditions.append(column + "=?")
                params.append(value)
        if before is not None:
            conditions.append("id<?")
            params.append(before)
        if record_ids is not None:
            if not record_ids:
                return []
            conditions.append("id IN (" + ",".join("?" for _ in record_ids) + ")")
            params.extend(record_ids)
        with self.connect() as db:
            self.prune(db)
            rows = db.execute(
                "SELECT * FROM records WHERE "
                + " AND ".join(conditions)
                + " ORDER BY id DESC LIMIT ?",
                (*params, limit),
            ).fetchall()
        try:
            return [self.record(row) for row in rows]
        except ValueError as exc:
            self.error = "Invalid stored observation; restore a backup with ATLAS closed. Original data was not replaced."
            raise LibraryError(self.error) from exc

    def retention(self, hours):
        with self.connect() as db:
            db.execute("UPDATE settings SET hours=? WHERE id=1", (hours,))
            self.prune(db)
        return self.status()

    def clear(self):
        with self.connect() as db:
            db.execute("DELETE FROM records")
            db.execute("DELETE FROM elements")
        self._satellite_samples.clear()
        self.error = ""
        return self.status()

    def lists(self):
        with self.connect() as db:
            self.prune(db)
            lists = [
                dict(r)
                for r in db.execute(
                    "SELECT * FROM watchlists ORDER BY modified_at DESC LIMIT 20"
                )
            ]
            for item in lists:
                entries = []
                for r in db.execute(
                    "SELECT category,source,object_id FROM watch_entries WHERE list_id=? ORDER BY category,object_id LIMIT 100",
                    (item["id"],),
                ):
                    entry = dict(r)
                    row = db.execute(
                        "SELECT * FROM records WHERE namespace=? AND category=? AND source=? AND object_id=? ORDER BY observed_at DESC LIMIT 1",
                        (
                            "demo" if entry["source"].startswith("demo-") else "live",
                            entry["category"],
                            entry["source"],
                            entry["object_id"],
                        ),
                    ).fetchone()
                    entry["last_known"] = self.record(row) if row else None
                    entries.append(entry)
                item["entries"] = entries
        return lists

    @staticmethod
    def record(row):
        return dict(
            record_id=row["id"],
            kind=row["kind"],
            object=IntelligenceObject.model_validate_json(row["payload"]).model_dump(
                mode="json"
            ),
            ingested_at=row["ingested_at"],
            fresh_until=row["fresh_until"],
            attribution=row["attribution"],
            saved=True,
        )

    def name_list(self, title, list_id=None):
        now = datetime.now(UTC).isoformat()
        with self.connect() as db:
            if list_id:
                if not db.execute(
                    "UPDATE watchlists SET title=?,modified_at=? WHERE id=?",
                    (title, now, list_id),
                ).rowcount:
                    raise LibraryError("Watchlist no longer exists.")
            else:
                if db.execute("SELECT count(*) FROM watchlists").fetchone()[0] >= 20:
                    raise LibraryError("Maximum 20 watchlists reached.")
                list_id = str(uuid.uuid4())
                db.execute(
                    "INSERT INTO watchlists VALUES(?,?,?,?)", (list_id, title, now, now)
                )
        return list_id

    def entry(self, list_id, identity, remove=False):
        with self.connect() as db:
            if not db.execute(
                "SELECT 1 FROM watchlists WHERE id=?", (list_id,)
            ).fetchone():
                raise LibraryError("Watchlist no longer exists.")
            values = (list_id, identity.category, identity.source, identity.object_id)
            if remove:
                db.execute(
                    "DELETE FROM watch_entries WHERE list_id=? AND category=? AND source=? AND object_id=?",
                    values,
                )
            else:
                if (
                    db.execute(
                        "SELECT count(*) FROM watch_entries WHERE list_id=?", (list_id,)
                    ).fetchone()[0]
                    >= 100
                ):
                    raise LibraryError("Maximum 100 objects per watchlist.")
                db.execute(
                    "INSERT OR IGNORE INTO watch_entries VALUES(?,?,?,?)", values
                )
            db.execute(
                "UPDATE watchlists SET modified_at=? WHERE id=?",
                (datetime.now(UTC).isoformat(), list_id),
            )

    def investigations(self):
        with self.connect() as db:
            return [
                dict(
                    id=r["id"],
                    **json.loads(r["payload"]),
                    created_at=r["created_at"],
                    modified_at=r["modified_at"],
                    revision=r["revision"],
                )
                for r in db.execute(
                    "SELECT * FROM investigations ORDER BY modified_at DESC LIMIT 50"
                )
            ]

    def save_investigation(self, data, investigation_id=None):
        now = datetime.now(UTC).isoformat()
        payload = data.model_dump()
        revision = payload.pop("revision")
        with self.connect() as db:
            if not investigation_id and not payload["record_ids"]:
                for identity in data.identities:
                    row = db.execute(
                        "SELECT id FROM records WHERE namespace=? AND category=? AND source=? AND object_id=? ORDER BY observed_at DESC LIMIT 1",
                        (
                            data.namespace,
                            identity.category,
                            identity.source,
                            identity.object_id,
                        ),
                    ).fetchone()
                    if row and row["id"] not in payload["record_ids"]:
                        payload["record_ids"].append(row["id"])
            if investigation_id:
                result = db.execute(
                    "UPDATE investigations SET title=?,payload=?,modified_at=?,revision=revision+1 WHERE id=? AND revision=?",
                    (data.title, json.dumps(payload), now, investigation_id, revision),
                )
                if not result.rowcount:
                    raise LibraryError(
                        "Investigation changed or was deleted. Reload before saving; your notes have not been overwritten."
                    )
            else:
                if (
                    db.execute("SELECT count(*) FROM investigations").fetchone()[0]
                    >= 50
                ):
                    raise LibraryError("Maximum 50 investigations reached.")
                investigation_id = str(uuid.uuid4())
                db.execute(
                    "INSERT INTO investigations VALUES(?,?,?,?,?,?)",
                    (investigation_id, data.title, json.dumps(payload), now, now, 1),
                )
        return investigation_id

    def delete(self, family, identity):
        if family not in ("watchlists", "investigations"):
            raise ValueError("Invalid collection")
        with self.connect() as db:
            db.execute(f"DELETE FROM {family} WHERE id=?", (identity,))


@lru_cache(maxsize=1)
def library():
    return LibraryStore()
