"""Opt-in CelesTrak stations adapter. Retrieval is explicit; propagation is local."""

import asyncio
import json
import math
import os
import threading
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx
from pydantic import BaseModel, Field, ValidationError

from app.intelligence.orbits import Elements, propagate
from app.intelligence.providers import ProviderError
from app.intelligence.service import IngestionService, Settings

DEMO_PATH = Path(__file__).with_name("satellite-demo.json")
LEGACY_CACHE_PATH = Path(__file__).resolve().parents[2] / ".satellite-cache.json"
USER_CACHE_PATH = (
    Path(os.environ.get("LOCALAPPDATA", str(Path.home())))
    / "ATLAS"
    / "cache"
    / "satellites.json"
)
CACHE_PATH = USER_CACHE_PATH


class SatelliteSettings(BaseModel):
    mode: str = Field(default="off", pattern="^(off|demo|celestrak)$")
    limit: int = Field(default=50, ge=1, le=100)

    @classmethod
    def environment(cls):
        return cls(
            mode=os.getenv("ATLAS_SATELLITE_MODE", "off"),
            limit=os.getenv("ATLAS_SATELLITE_LIMIT", "50"),
        )


class SatelliteProvider:
    coverage = "CelesTrak stations group only; bounded subset, not all satellites"

    def __init__(self, settings, cache_path=None):
        default_cache = cache_path is None
        cache_path = CACHE_PATH if default_cache else cache_path
        migration_failed = False
        load_path = cache_path
        if (
            default_cache
            and cache_path == USER_CACHE_PATH
            and not cache_path.exists()
            and LEGACY_CACHE_PATH.exists()
            and settings.mode != "demo"
        ):
            try:
                if LEGACY_CACHE_PATH.stat().st_size > 2_100_000:
                    raise ValueError("Legacy cache too large")
                cache_path.parent.mkdir(parents=True, exist_ok=True)
                # Exclusive creation preserves a concurrent process's existing guard.
                with cache_path.open("xb") as output:
                    output.write(LEGACY_CACHE_PATH.read_bytes())
            except FileExistsError:
                pass
            except (OSError, ValueError):
                migration_failed = True
                load_path = LEGACY_CACHE_PATH
        self.settings = settings
        self.demo = settings.mode == "demo"
        self.id = "demo-orbits" if self.demo else "celestrak"
        self.cache_path = cache_path
        self.elements = []
        self.rejected = 0
        self.loaded_at = None
        self.next_attempt = 0.0
        self.halted = False
        self._fetch_lock = asyncio.Lock()
        self._compute_lock = threading.Lock()
        if self.demo:
            self.coverage = "DEMO reference orbit, simulated UTC date in 2020; not current satellites"
            self._parse(json.loads(DEMO_PATH.read_text(encoding="utf-8-sig")))
        elif load_path.exists():
            try:
                if load_path.stat().st_size > 2_100_000:
                    raise ValueError("Cache too large")
                state = json.loads(load_path.read_text(encoding="utf-8"))
                self.next_attempt = float(state["next_attempt"])
                if (
                    not math.isfinite(self.next_attempt)
                    or type(state["halted"]) is not bool
                ):
                    raise ValueError("Invalid cache guard")
                self.halted = state["halted"]
                self._parse(state["records"])
                self.loaded_at = (
                    datetime.fromisoformat(state["loaded_at"])
                    if state["loaded_at"]
                    else None
                )
                if self.loaded_at and self.loaded_at.tzinfo is None:
                    raise ValueError("Invalid cache timestamp")
            except (ProviderError, ValueError, KeyError, TypeError, OSError):
                # A damaged guard must not silently allow a new upstream request.
                self.halted = True

        if migration_failed:
            self.halted = True

    def _parse(self, records):
        if not isinstance(records, list) or len(records) > 1000:
            raise ProviderError("catalog_limit")
        parsed = {}
        rejected = 0
        for row in records:
            try:
                element = Elements.model_validate(row)
                old = parsed.get(element.NORAD_CAT_ID)
                if old is None or element.EPOCH > old.EPOCH:
                    parsed[element.NORAD_CAT_ID] = element
            except (ValidationError, TypeError, ValueError):
                rejected += 1
        if records and not parsed:
            raise ProviderError("invalid_elements")
        self.elements = [
            (e, e.satellite())
            for e in sorted(parsed.values(), key=lambda e: e.NORAD_CAT_ID)[
                : self.settings.limit
            ]
        ]
        self.rejected = rejected

    def _persist(self):
        state = dict(
            next_attempt=self.next_attempt,
            halted=self.halted,
            loaded_at=self.loaded_at.isoformat() if self.loaded_at else None,
            records=[e.model_dump(mode="json") for e, _ in self.elements],
        )
        self.cache_path.parent.mkdir(parents=True, exist_ok=True)
        temp = self.cache_path.with_suffix(".tmp")
        temp.write_text(json.dumps(state), encoding="utf-8")
        temp.replace(self.cache_path)

    async def fetch(self):
        async with self._fetch_lock:
            if not self.demo:
                if self.halted:
                    raise ProviderError("provider_halted_review_required")
                if time.time() >= self.next_attempt:
                    self.next_attempt = time.time() + 7200
                    # Persist guard before I/O. No redirects, no retries, bounded bytes.
                    self._persist()
                    try:
                        async with httpx.AsyncClient(
                            timeout=10, follow_redirects=False
                        ) as client:
                            async with client.stream(
                                "GET",
                                "https://celestrak.org/NORAD/elements/gp.php",
                                params={"GROUP": "STATIONS", "FORMAT": "JSON"},
                                headers={
                                    "User-Agent": "ATLAS-development/0.1",
                                    "Accept": "application/json",
                                },
                            ) as response:
                                if response.status_code != 200:
                                    self.halted = True
                                    raise ProviderError(
                                        "provider_halted_review_required"
                                    )
                                content = bytearray()
                                async for chunk in response.aiter_bytes():
                                    content.extend(chunk)
                                    if len(content) > 2_000_000:
                                        raise ProviderError("payload_limit")
                        self._parse(json.loads(content))
                        self.loaded_at = datetime.now(UTC)
                    except (httpx.HTTPError, ValueError) as exc:
                        raise ProviderError("orbital_source_unavailable") from exc
                    finally:
                        self._persist()
                elif not self.elements:
                    raise ProviderError("catalog_cooldown")
            return await asyncio.to_thread(self.positions, datetime.now(UTC))

    def clock(self, at):
        if not self.demo:
            return at
        # Fixed historical reference day plus UTC time-of-day; never re-epoch elements.
        epoch = self.elements[0][0].EPOCH
        return epoch + timedelta(seconds=at.hour * 3600 + at.minute * 60 + at.second)

    def positions(self, at):
        with self._compute_lock:
            at = self.clock(at)
            objects = []
            for element, sat in self.elements:
                try:
                    objects.append(
                        propagate(
                            element,
                            sat,
                            at,
                            self.id,
                            None if self.demo else "Stations",
                            self.demo,
                        )
                    )
                except ValueError:
                    continue
            return objects

    def track(self, norad_id, at):
        with self._compute_lock:
            at = self.clock(at)
            pair = next(
                ((e, s) for e, s in self.elements if str(e.NORAD_CAT_ID) == norad_id),
                None,
            )
            if pair is None:
                return None
            points = []
            for second in range(0, 5401, 60):
                try:
                    obj = propagate(
                        *pair, at + timedelta(seconds=second), self.id, demo=self.demo
                    )
                except ValueError:
                    break
                points.append(dict(latitude=obj.latitude, longitude=obj.longitude))
            return dict(
                norad_id=norad_id,
                predicted=True,
                start_at=at,
                horizon_minutes=90,
                sample_seconds=60,
                points=points,
            )

    def orbit(self, norad_id, at):
        """Bounded, timestamped SGP4 ECEF path; no provider download."""
        with self._compute_lock:
            at = self.clock(at)
            pair = next(
                ((e, s) for e, s in self.elements if str(e.NORAD_CAT_ID) == norad_id),
                None,
            )
            if pair is None:
                return None
            # Validate center first; invalid/expired elements never draw a path.
            center = propagate(*pair, at, self.id, demo=self.demo)
            points = []
            for second in range(-2700, 5401, 30):
                try:
                    obj = propagate(
                        *pair, at + timedelta(seconds=second), self.id, demo=self.demo
                    )
                except ValueError as exc:
                    raise ValueError("Incomplete orbital prediction.") from exc
                points.append(
                    dict(
                        latitude=obj.latitude,
                        longitude=obj.longitude,
                        altitude=obj.altitude,
                        at=obj.observed_at,
                    )
                )
            return dict(
                norad_id=norad_id,
                predicted=True,
                start_at=at,
                element_epoch=center.satellite.element_epoch,
                points=points,
            )


def create_satellite_service():
    settings = SatelliteSettings.environment()
    provider = SatelliteProvider(settings) if settings.mode != "off" else None
    return IngestionService(
        Settings(ttl=3600, interval=10, timeout=15, retries=0, max_objects=100),
        provider,
    )
