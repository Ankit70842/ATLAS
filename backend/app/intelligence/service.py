"""Bounded per-process snapshots; explicit refresh only, no startup I/O."""

import asyncio
import os
import time
from datetime import UTC, datetime, timedelta

from pydantic import BaseModel, Field, ValidationError

from app.intelligence.models import IntelligenceObject, Snapshot, SourceStatus
from app.intelligence.providers import FixtureProvider, Provider, ProviderError


class Settings(BaseModel):
    fixture: bool = False
    opensky_enabled: bool = False
    opensky_license_confirmed: bool = False
    opensky_client_id: str = Field(default="", repr=False)
    opensky_client_secret: str = Field(default="", repr=False)
    opensky_bbox: str = ""
    opensky_daily_credits: int = Field(default=100, ge=1, le=4000)
    ttl: float = Field(default=60, ge=1, le=3600, allow_inf_nan=False)
    timeout: float = Field(default=5, ge=0.01, le=30, allow_inf_nan=False)
    interval: float = Field(default=10, ge=1, le=3600, allow_inf_nan=False)
    max_objects: int = Field(default=500, ge=1, le=1000)
    retries: int = Field(default=1, ge=0, le=2)

    @classmethod
    def environment(cls):
        fixture = os.getenv("ATLAS_INTELLIGENCE_FIXTURE", "false")
        if fixture not in ("true", "false"):
            raise ValueError("ATLAS_INTELLIGENCE_FIXTURE must be true or false")
        return cls(
            fixture=fixture == "true",
            **{
                key: os.environ[f"ATLAS_{key.upper()}"]
                for key in (
                    "opensky_enabled",
                    "opensky_license_confirmed",
                    "opensky_client_id",
                    "opensky_client_secret",
                    "opensky_bbox",
                    "opensky_daily_credits",
                )
                if f"ATLAS_{key.upper()}" in os.environ
            },
            **{
                key: os.environ[f"ATLAS_INTELLIGENCE_{key.upper()}"]
                for key in ("ttl", "timeout", "interval", "max_objects", "retries")
                if f"ATLAS_INTELLIGENCE_{key.upper()}" in os.environ
            },
        )


class RefreshLimited(Exception):
    pass


class IngestionService:
    def __init__(
        self,
        settings: Settings,
        provider: Provider | None = None,
        *,
        snapshot_type=Snapshot,
    ):
        from app.intelligence.temporal import AircraftHistory

        self.aircraft_history = AircraftHistory()
        self.snapshot_type = snapshot_type
        self.settings = settings
        self.provider = provider
        self._lock = asyncio.Lock()
        self._next_request = 0.0
        self._expires = 0.0
        self._snapshot = self.snapshot_type(
            source=SourceStatus(
                id=provider.id if provider else "none",
                demo=provider.demo if provider else False,
                status="not_refreshed" if provider else "unconfigured",
                coverage=getattr(provider, "coverage", None),
            )
        )

    def snapshot(self) -> Snapshot:
        result = self._snapshot.model_copy(deep=True)
        result.stale = result.last_success_at is not None and (
            time.monotonic() >= self._expires or result.source.status == "error"
        )
        return result

    async def refresh(self) -> Snapshot:
        if not self.provider:
            return self.snapshot()
        # A waiting caller shares the completed cycle instead of fetching again.
        previous = self._snapshot
        async with self._lock:
            if previous is not self._snapshot:
                return self.snapshot()
            if time.monotonic() < self._next_request:
                raise RefreshLimited
            self._next_request = time.monotonic() + self.settings.interval
            try:
                async with asyncio.timeout(
                    self.settings.timeout * (self.settings.retries + 1) + 4
                ):
                    records = await self._fetch()
                if (
                    not isinstance(records, list)
                    or len(records) > self.settings.max_objects
                ):
                    raise ProviderError("batch_limit")
                objects, rejected = self._normalize_records(records)
                if records and not objects:
                    raise ProviderError("invalid_batch")
                now = datetime.now(UTC)
                aircraft = [obj for obj in objects if getattr(obj, "aircraft", None)]
                history_clock = (
                    max((obj.observed_at for obj in aircraft), default=now)
                    if self.provider.demo
                    else now
                )
                self.aircraft_history.add(aircraft, history_clock, self.provider.demo)
                from app.library.store import library

                await asyncio.to_thread(
                    library().capture,
                    objects,
                    self.provider.demo,
                    getattr(self.provider, "elements", ()),
                )
                self._expires = time.monotonic() + self.settings.ttl
                self._snapshot = self.snapshot_type(
                    objects=objects,
                    source=SourceStatus(
                        id=self.provider.id,
                        demo=self.provider.demo,
                        status="ready",
                        rejected_records=rejected,
                        coverage=getattr(self.provider, "coverage", None),
                    ),
                    last_success_at=now,
                    expires_at=now + timedelta(seconds=self.settings.ttl),
                    total=len(objects),
                )
            except (ProviderError, TimeoutError) as exc:
                self._snapshot = self._snapshot.model_copy(deep=True)
                self._snapshot.source.status = "error"
                self._snapshot.source.error = (
                    exc.code if isinstance(exc, ProviderError) else "timeout"
                )
            except Exception:
                # Never expose provider exception messages or credentials.
                self._snapshot = self._snapshot.model_copy(deep=True)
                self._snapshot.source.status = "error"
                self._snapshot.source.error = "provider_failure"
            return self.snapshot()

    def _normalize_records(self, records):
        objects = {}
        rejected = 0
        for record in records:
            try:
                obj = IntelligenceObject.model_validate(record)
                if obj.source != self.provider.id:
                    raise ValueError("Source mismatch")
                # Bound arbitrary metadata before retaining it in memory.
                if len(obj.model_dump_json()) > 16384:
                    raise ValueError("Record too large")
                key = (obj.source, obj.category, obj.id)
                old = objects.get(key)
                if old is None or (obj.observed_at, obj.model_dump_json()) > (
                    old.observed_at,
                    old.model_dump_json(),
                ):
                    objects[key] = obj
            except (ValidationError, ValueError, TypeError):
                rejected += 1
        return [objects[key] for key in sorted(objects)], rejected

    async def _fetch(self):
        assert self.provider is not None
        for attempt in range(self.settings.retries + 1):
            try:
                async with asyncio.timeout(self.settings.timeout):
                    return await self.provider.fetch()
            except TimeoutError:
                error = ProviderError("timeout", transient=True)
            except ProviderError as exc:
                error = exc
            delay = max(0.25 * 2**attempt, error.retry_after)
            # Long Retry-After becomes a cooldown, never an unbounded wait.
            self._next_request = max(
                self._next_request, time.monotonic() + min(86400, delay)
            )
            if (
                not error.transient
                or error.code == "authentication"
                or attempt == self.settings.retries
                or delay > 2
            ):
                raise error
            await asyncio.sleep(delay)
        raise AssertionError("unreachable")


def create_service() -> IngestionService:
    settings = Settings.environment()
    if settings.opensky_enabled:
        from app.intelligence.aviation import BoundingBox, OpenSkyProvider

        if settings.fixture:
            raise ValueError("Choose demo or OpenSky, never both")
        if not (
            settings.opensky_license_confirmed
            and settings.opensky_client_id.strip()
            and settings.opensky_client_secret.strip()
            and settings.opensky_bbox
        ):
            raise ValueError(
                "OpenSky requires license confirmation, credentials and bbox"
            )
        bbox = BoundingBox.model_validate_json(settings.opensky_bbox)
        settings.interval = max(60, settings.interval)
        settings.timeout = max(20, settings.timeout)
        settings.retries = (
            0  # Next manual cycle retries; never burst upstream requests.
        )
        return IngestionService(
            settings,
            OpenSkyProvider(
                settings.opensky_client_id,
                settings.opensky_client_secret,
                bbox,
                settings.opensky_daily_credits,
            ),
        )
    return IngestionService(settings, FixtureProvider() if settings.fixture else None)
