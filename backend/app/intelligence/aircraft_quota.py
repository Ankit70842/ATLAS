"""Conservative per-user adsb.lol ledger shared by local ATLAS processes.

No observation data or credentials. Provider-side shared-IP accounting is authoritative.
"""

import os
import sqlite3
import time
from datetime import UTC, datetime
from pathlib import Path

from app.intelligence.providers import ProviderError


def quota_path():
    return (
        Path(os.environ.get("LOCALAPPDATA", Path.home()))
        / "ATLAS"
        / "aircraft-usage.sqlite3"
    )


class AircraftQuota:
    def __init__(self, path=None):
        self.path = Path(path) if path is not None else quota_path()
        self.used = 0

    def reserve(self):
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            with sqlite3.connect(self.path, timeout=2) as db:
                db.execute(
                    "CREATE TABLE IF NOT EXISTS usage (id INTEGER PRIMARY KEY, day TEXT, spent INTEGER, next REAL)"
                )
                db.execute("BEGIN IMMEDIATE")
                row = db.execute(
                    "SELECT day, spent, next FROM usage WHERE id=1"
                ).fetchone()
                now = time.time()
                day = datetime.now(UTC).date().isoformat()
                spent = row[1] if row and row[0] == day else 0
                self.used = spent
                delay = max(0, row[2] - now) if row else 0
                if spent >= 480:
                    raise ProviderError("daily_quota", retry_after=86400)
                if delay:
                    raise ProviderError("regional_cooldown", retry_after=delay)
                db.execute(
                    "INSERT OR REPLACE INTO usage VALUES (1, ?, ?, ?)",
                    (day, spent + 1, now + 180),
                )
                self.used = spent + 1
                return self.used
        except (OSError, sqlite3.Error) as exc:
            raise ProviderError("local_quota_unavailable", retry_after=300) from exc

    def backoff(self, seconds):
        try:
            with sqlite3.connect(self.path, timeout=2) as db:
                db.execute(
                    "UPDATE usage SET next=MAX(next, ?) WHERE id=1",
                    (time.time() + seconds,),
                )
        except (OSError, sqlite3.Error) as exc:
            raise ProviderError("local_quota_unavailable", retry_after=300) from exc
