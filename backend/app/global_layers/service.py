import asyncio
import json
import math
import re
import time
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from functools import lru_cache
from pathlib import Path

import httpx

EONET = "https://eonet.gsfc.nasa.gov/api/v3/events"
INTERVAL = 900
MAX_BYTES = 2_000_000
CATEGORIES = "wildfires,severeStorms,volcanoes,floods"


@lru_cache(maxsize=1)
def catalog():
    return json.loads(Path(__file__).with_name("catalog.json").read_text("utf-8"))


def reference(kind, latitude, longitude, span):
    data = catalog()
    rows = [
        row
        for row in data[kind]
        if abs(row["latitude"] - latitude) <= span
        and abs((row["longitude"] - longitude + 180) % 360 - 180) <= span
    ]
    rows.sort(
        key=lambda r: (
            (r["latitude"] - latitude) ** 2
            + (
                ((r["longitude"] - longitude + 180) % 360 - 180)
                * math.cos(math.radians(latitude))
            )
            ** 2,
            r["id"],
        )
    )
    return {
        "items": rows[:400],
        "matched": len(rows),
        "catalog_total": len(data[kind]),
        "truncated": len(rows) > 400,
        "retrieved_at": data["retrieved_at"],
        "provenance": data["provenance"][:2],
        "area": {"latitude": latitude, "longitude": longitude, "span": span},
        "status": "bundled reference",
    }


def normalize_events(payload):
    if not isinstance(payload, dict) or not isinstance(payload.get("events"), list):
        raise ValueError("Invalid event envelope")
    rows = {}
    for event in payload["events"][:200]:
        try:
            identity = event["id"]
            if not re.fullmatch(r"[A-Za-z0-9_-]{1,100}", identity):
                continue
            if event.get("closed") is not None:
                continue
            categories = [c["id"] for c in event["categories"]]
            if not set(categories).intersection(CATEGORIES.split(",")):
                continue
            # Use the latest dated geometry, never an older point in place of
            # a newer polygon. Polygon centroids would invent a point location.
            geometry = max(
                event["geometry"],
                key=lambda g: datetime.fromisoformat(g["date"].replace("Z", "+00:00")),
            )
            if geometry["type"] != "Point":
                continue
            lon, lat = geometry["coordinates"]
            if (
                type(lon) not in (float, int)
                or type(lat) not in (float, int)
                or not math.isfinite(lon + lat)
                or abs(lon) > 180
                or abs(lat) > 90
            ):
                continue
            date = datetime.fromisoformat(geometry["date"].replace("Z", "+00:00"))
            if date.tzinfo is None:
                continue
            rows[identity] = {
                "id": "hazard:" + identity,
                "name": str(event["title"])[:300],
                "kind": "hazards",
                "latitude": lat,
                "longitude": lon,
                "detail": ", ".join(categories)[:200],
                "observed_at": date.astimezone(UTC).isoformat(),
                "source": "NASA EONET",
                "url": EONET + "/" + identity,
            }
        except (KeyError, TypeError, ValueError, OverflowError):
            continue
    return list(rows.values())


class HazardService:
    """One process-wide upstream request per 15 minutes, including failures.

    No background polling, redirects, client-selected URLs or silent fixtures.
    Offline is a cache-only read; retained points carry original dates.
    """

    def __init__(self):
        self.lock = asyncio.Lock()
        self.items = []
        self.last_success = None
        self.next_attempt = 0.0
        self.error = None

    async def fetch(self):
        async with httpx.AsyncClient(timeout=20, follow_redirects=False) as client:
            async with client.stream(
                "GET",
                EONET,
                params={
                    "status": "open",
                    "days": 30,
                    "limit": 200,
                    "category": CATEGORIES,
                },
                headers={"User-Agent": "ATLAS-Local-Preview/0.2 (public metadata)"},
            ) as response:
                if response.status_code == 429:
                    retry = response.headers.get("retry-after", "900")
                    try:
                        delay = float(retry)
                    except ValueError:
                        try:
                            delay = (
                                parsedate_to_datetime(retry) - datetime.now(UTC)
                            ).total_seconds()
                        except (TypeError, ValueError, OverflowError):
                            delay = INTERVAL
                    if math.isfinite(delay):
                        self.next_attempt = max(self.next_attempt, time.time() + delay)
                response.raise_for_status()
                raw = bytearray()
                async for chunk in response.aiter_bytes():
                    raw.extend(chunk)
                    if len(raw) > MAX_BYTES:
                        raise ValueError("Response exceeds limit")
                return normalize_events(json.loads(raw))

    async def snapshot(self, mode):
        if mode == "demo":
            return {
                "items": [],
                "status": "unavailable in Demo",
                "stale": False,
                "last_success_at": None,
                "retry_after_seconds": 0,
                "error": None,
            }
        async with self.lock:
            if mode == "live" and time.time() >= self.next_attempt:
                self.next_attempt = time.time() + INTERVAL
                try:
                    items = await self.fetch()
                    self.items = items
                    self.last_success = datetime.now(UTC).isoformat()
                    self.error = None
                except (httpx.HTTPError, ValueError, TypeError):
                    self.error = "NASA EONET unavailable; no substitute data loaded."
            stale = (
                mode == "offline"
                or self.error is not None
                or time.time() >= self.next_attempt
            )
            return {
                "items": self.items,
                "status": "retained"
                if stale and self.last_success
                else "ready"
                if self.last_success
                else "unavailable",
                "stale": stale,
                "last_success_at": self.last_success,
                "retry_after_seconds": max(
                    0, math.ceil(self.next_attempt - time.time())
                ),
                "error": self.error,
            }
