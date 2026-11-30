"""Opt-in GDELT metadata with per-provider bounded persistent backoff.

No polling, article requests, credentials, geocoding or unrelated API refreshes.
Only GDELT dataset metadata is retained (7 days / 1,000 records / 2 MB).
"""

import asyncio
import hashlib
import json
import math
import os
import re
import time
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from pathlib import Path

import httpx

from .model import (
    EventRecord,
    deduplicate,
    normalize_articles,
    normalize_export,
    source_url,
)

LATEST = "https://data.gdeltproject.org/gdeltv2/lastupdate.txt"
DOC = "https://api.gdeltproject.org/api/v2/doc/doc"
INTERVAL = 900
MAX_BYTES = 2_000_000
RETENTION = 7 * 86400


class EventService:
    def __init__(self, path=None):
        self.path = (
            Path(path)
            if path
            else Path(os.environ.get("LOCALAPPDATA", str(Path.home())))
            / "ATLAS"
            / "events"
            / "metadata.json"
        )
        self.lock = asyncio.Lock()
        self.rows = []
        self.providers = {
            name: {
                "last_success_at": None,
                "next_attempt": 0,
                "error": None,
                "failures": 0,
                "fetch_ms": None,
                "normalize_ms": None,
            }
            for name in ("GDELT Events", "GDELT DOC")
        }
        self.storage_error = None
        self.loaded = False

    def prune(self):
        cutoff = time.time() - RETENTION
        valid = []
        for row in self.rows:
            try:
                row = EventRecord.model_validate(row).model_dump()
                if (
                    row["provider"] not in self.providers
                    or not row["links"]
                    or not all(source_url(link["url"]) for link in row["links"])
                ):
                    continue
                if datetime.fromisoformat(row["discovered_at"]).timestamp() < cutoff:
                    continue
                valid.append(row)
            except (KeyError, ValueError, TypeError):
                continue
        self.rows = sorted(
            deduplicate(valid), key=lambda r: r["discovered_at"], reverse=True
        )[:1000]
        while self.rows and len(json.dumps(self.rows).encode()) > 1_800_000:
            self.rows.pop()

    def load(self):
        if self.loaded:
            return
        self.loaded = True
        try:
            if not self.path.exists():
                return
            if self.path.stat().st_size > MAX_BYTES:
                raise ValueError("Cache exceeds limit")
            data = json.loads(self.path.read_text("utf-8"))
            if data.get("schema") != 1 or not isinstance(data.get("items"), list):
                raise ValueError("Invalid cache")
            self.rows = data["items"][:1000]
            for key, state in self.providers.items():
                saved = data.get("providers", {}).get(key, {})
                if isinstance(saved, dict):
                    for field in ("next_attempt", "failures"):
                        value = saved.get(field)
                        if (
                            isinstance(value, (int, float))
                            and math.isfinite(value)
                            and value >= 0
                        ):
                            state[field] = value
                    success = saved.get("last_success_at")
                    if isinstance(success, str):
                        datetime.fromisoformat(success)
                        state["last_success_at"] = success
                    state["error"] = (
                        "Retained after restart; refresh to check provider."
                    )
            self.prune()
        except (OSError, ValueError, TypeError, KeyError):
            self.rows = []
            self.storage_error = (
                "Event cache unreadable; original file retained. Session data only."
            )

    def save(self):
        if self.storage_error:
            return
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            data = json.dumps(
                {"schema": 1, "items": self.rows, "providers": self.providers},
                allow_nan=False,
            )
            if len(data.encode()) > MAX_BYTES:
                raise ValueError("Cache exceeds limit")
            temporary = self.path.with_suffix(".tmp")
            temporary.write_text(data, encoding="utf-8")
            temporary.replace(self.path)
        except (OSError, ValueError):
            self.storage_error = "Event cache could not be saved; session data only."

    async def get(self, client, url, state, params=None, limit=MAX_BYTES):
        async with client.stream("GET", url, params=params) as response:
            if response.status_code in (429, 503):
                retry = response.headers.get("retry-after", "900")
                try:
                    delay = float(retry)
                except ValueError:
                    try:
                        delay = (
                            parsedate_to_datetime(retry) - datetime.now(UTC)
                        ).total_seconds()
                    except (ValueError, TypeError, OverflowError):
                        delay = INTERVAL
                if math.isfinite(delay):
                    state["next_attempt"] = max(
                        state["next_attempt"], time.time() + max(0, delay)
                    )
            response.raise_for_status()
            raw = bytearray()
            async for chunk in response.aiter_bytes():
                raw.extend(chunk)
                if len(raw) > limit:
                    raise ValueError("Provider response exceeds limit")
            return bytes(raw)

    async def fetch(self, name, state):
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(20, connect=8),
            follow_redirects=False,
            headers={
                "User-Agent": "ATLAS-Local-Preview/0.2 (GDELT metadata; no article scraping)"
            },
        ) as client:
            started = time.perf_counter()
            if name == "GDELT DOC":
                raw = await self.get(
                    client,
                    DOC,
                    state,
                    {
                        "query": '(conflict OR diplomacy OR earthquake OR "airport closure" OR "power outage" OR sanctions)',
                        "mode": "artlist",
                        "format": "json",
                        "maxrecords": 100,
                        "timespan": "24h",
                        "sort": "datedesc",
                    },
                )
            else:
                latest = (await self.get(client, LATEST, state, limit=4096)).decode()
                match = re.search(
                    r"^([0-9]+) ([a-f0-9]{32}) https?://data\.gdeltproject\.org/gdeltv2/([0-9]{14})\.export\.CSV\.zip$",
                    latest,
                    re.M,
                )
                if not match or int(match[1]) > 1_000_000:
                    raise ValueError("Invalid or oversized export manifest")
                raw = await self.get(
                    client,
                    f"https://data.gdeltproject.org/gdeltv2/{match[3]}.export.CSV.zip",
                    state,
                    limit=1_000_000,
                )
                if (
                    len(raw) != int(match[1])
                    or hashlib.md5(raw, usedforsecurity=False).hexdigest() != match[2]
                ):
                    raise ValueError("Export integrity mismatch")
            state["fetch_ms"] = (time.perf_counter() - started) * 1000
            started = time.perf_counter()
            rows = (
                normalize_articles(json.loads(raw))
                if name == "GDELT DOC"
                else normalize_export(raw)
            )
            state["normalize_ms"] = (time.perf_counter() - started) * 1000
            return rows

    async def snapshot(self, mode, refresh=False):
        async with self.lock:
            self.load()
            self.prune()
            if mode == "demo":
                return {
                    "items": [],
                    "providers": {},
                    "status": "No synthetic news supplied",
                    "storage_error": self.storage_error,
                }
            if mode == "live" and refresh:

                async def update(name, state):
                    if time.time() < state["next_attempt"]:
                        return
                    state["next_attempt"] = time.time() + INTERVAL
                    self.save()  # Budget survives a restart or interrupted request.
                    try:
                        rows = await self.fetch(name, state)
                        self.rows = deduplicate(rows + self.rows)
                        state.update(
                            last_success_at=datetime.now(UTC).isoformat(),
                            error=None,
                            failures=0,
                        )
                    except (
                        httpx.HTTPError,
                        ValueError,
                        TypeError,
                        KeyError,
                        UnicodeError,
                        OSError,
                    ) as exc:
                        state["failures"] += 1
                        state["next_attempt"] = max(
                            state["next_attempt"],
                            time.time()
                            + min(21600, INTERVAL * 2 ** min(state["failures"] - 1, 5)),
                        )
                        state["error"] = (
                            f"Provider unavailable ({type(exc).__name__}); retained metadata only."
                        )

                await asyncio.gather(
                    *(update(name, state) for name, state in self.providers.items())
                )
                self.prune()
                self.save()
            states = {
                name: {
                    **state,
                    "retry_after_seconds": max(
                        0, math.ceil(state["next_attempt"] - time.time())
                    ),
                    "stale": mode == "offline"
                    or bool(state["error"])
                    or time.time() >= state["next_attempt"],
                }
                for name, state in self.providers.items()
            }
            return {
                "items": self.rows,
                "providers": states,
                "status": "Retained metadata only"
                if mode == "offline"
                else "Source-linked reports; not live observations",
                "storage_error": self.storage_error,
                "retention": "GDELT metadata: 7 days / 1,000 records / 2 MB. No article text, images or media.",
            }
