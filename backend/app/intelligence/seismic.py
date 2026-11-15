"""Bounded USGS catalog events, using the shared ingestion cache/resilience cycle."""

import math
import os
import re
import time
from datetime import UTC, datetime, timedelta
from typing import Literal
from urllib.parse import urlsplit

import httpx
from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    ValidationError,
    field_validator,
    model_validator,
)

from app.intelligence.models import Number, SourceStatus
from app.intelligence.providers import ProviderError
from app.intelligence.service import IngestionService, Settings

DEMO_CLOCK = datetime(2026, 1, 31, 12, tzinfo=UTC)
MAX_EVENTS = 1000


class SeismicEvent(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    id: str = Field(pattern=r"^[A-Za-z0-9_-]{1,100}$")
    latitude: Number = Field(ge=-90, le=90)
    longitude: Number = Field(ge=-180, le=180)
    magnitude: Number | None = None
    magnitude_type: str | None = Field(default=None, max_length=32)
    depth_km: Number | None = None
    place: str | None = Field(default=None, max_length=300)
    occurred_at: AwareDatetime
    updated_at: AwareDatetime
    source: Literal["usgs", "synthetic-seismic"]
    detail_url: str | None = None
    status: str | None = Field(default=None, max_length=32)
    tsunami_flag: int | None = Field(default=None, strict=True, ge=0, le=1)
    felt_reports: int | None = Field(default=None, strict=True, ge=0)
    significance: int | None = Field(default=None, strict=True, ge=0)

    @field_validator("occurred_at", "updated_at")
    @classmethod
    def utc(cls, value):
        return value.astimezone(UTC)

    @field_validator("detail_url")
    @classmethod
    def official_link(cls, value):
        if value is not None:
            parsed = urlsplit(value)
            if not (
                parsed.scheme == "https"
                and parsed.netloc == "earthquake.usgs.gov"
                and re.fullmatch(
                    r"/earthquakes/eventpage/[A-Za-z0-9_-]+(?:/[A-Za-z0-9_/-]*)?",
                    parsed.path,
                )
                and not parsed.query
                and not parsed.fragment
            ):
                raise ValueError("Not an official event link")
        return value


class SeismicSnapshot(BaseModel):
    # The shared service owns `objects`; the seismic API serializes timestamped events.
    objects: list[SeismicEvent] = Field(
        default_factory=list, serialization_alias="events"
    )
    source: SourceStatus
    last_success_at: AwareDatetime | None = None
    expires_at: AwareDatetime | None = None
    stale: bool = False
    total: int = 0
    matched: int = 0
    window_days: Literal[1, 7, 30] = 1
    window_start: AwareDatetime | None = None
    window_end: AwareDatetime | None = None
    generated_at: AwareDatetime | None = None
    demo_clock: AwareDatetime | None = None
    truncated: bool = False


class SeismicFilters(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    days: int = Field(default=1, ge=1, le=30)
    limit: int = Field(default=1000, ge=1, le=1000)
    min_magnitude: float | None = Field(default=None, ge=-10, le=15)
    max_magnitude: float | None = Field(default=None, ge=-10, le=15)
    min_depth: float | None = Field(default=None, ge=-100, le=1000)
    max_depth: float | None = Field(default=None, ge=-100, le=1000)
    south: float | None = Field(default=None, ge=-90, le=90)
    north: float | None = Field(default=None, ge=-90, le=90)
    west: float | None = Field(default=None, ge=-180, le=180)
    east: float | None = Field(default=None, ge=-180, le=180)
    search: str = Field(default="", max_length=200)

    @model_validator(mode="after")
    def ranges(self):
        if self.days not in (1, 7, 30):
            raise ValueError("Choose 1, 7 or 30 days")
        for low, high in (
            (self.min_magnitude, self.max_magnitude),
            (self.min_depth, self.max_depth),
            (self.south, self.north),
        ):
            if low is not None and high is not None and low > high:
                raise ValueError("Minimum exceeds maximum")
        bounds = (self.south, self.north, self.west, self.east)
        if any(v is not None for v in bounds) and not all(
            v is not None for v in bounds
        ):
            raise ValueError("Provide all four geographic bounds")
        return self


def milliseconds(value):
    if (
        isinstance(value, bool)
        or not isinstance(value, (float, int))
        or not math.isfinite(value)
    ):
        raise ValueError("Invalid epoch milliseconds")
    return datetime.fromtimestamp(value / 1000, UTC)


def normalize_batch(payload, source):
    if not isinstance(payload, dict) or payload.get("type") != "FeatureCollection":
        raise ProviderError("invalid_geojson")
    features = payload.get("features")
    if not isinstance(features, list) or len(features) > MAX_EVENTS:
        raise ProviderError("batch_limit")
    generated = milliseconds(payload["metadata"]["generated"])
    latest = {}
    rejected = 0
    for feature in features:
        try:
            if feature.get("type") != "Feature":
                raise ValueError("Not a feature")
            identity, props = feature["id"], feature["properties"]
            if not isinstance(identity, str) or not re.fullmatch(
                r"[A-Za-z0-9_-]{1,100}", identity
            ):
                raise ValueError("Invalid identity")
            updated = milliseconds(props["updated"])
            deleted = props.get("status") == "deleted"
            event = None
            if not deleted:
                if props.get("type") != "earthquake":
                    continue
                geometry = feature["geometry"]
                if geometry.get("type") != "Point" or len(geometry["coordinates"]) != 3:
                    raise ValueError("Invalid geometry")
                lon, lat, depth = geometry["coordinates"]
                event = SeismicEvent(
                    id=identity,
                    latitude=lat,
                    longitude=lon,
                    depth_km=depth,
                    magnitude=props.get("mag"),
                    magnitude_type=props.get("magType"),
                    place=props.get("place"),
                    occurred_at=milliseconds(props["time"]),
                    updated_at=updated,
                    source=source,
                    status=props.get("status"),
                    tsunami_flag=props.get("tsunami"),
                    felt_reports=props.get("felt"),
                    significance=props.get("sig"),
                    detail_url=None,
                )
                try:
                    event.detail_url = SeismicEvent.official_link(props.get("url"))
                except (ValueError, TypeError):
                    pass  # Unsafe optional links are discarded, never opened or fetched.
            # Latest provider revision wins; deletion wins ties, then deterministic data.
            rank = (updated, deleted, event.model_dump_json() if event else "")
            if identity not in latest or rank > latest[identity][0]:
                latest[identity] = (rank, event)
        except (
            KeyError,
            ValueError,
            TypeError,
            AttributeError,
            OverflowError,
            ValidationError,
        ):
            rejected += 1
    if features and not latest and rejected == len(features):
        raise ProviderError("invalid_batch")
    events = [latest[key][1] for key in sorted(latest) if latest[key][1] is not None]
    return events, rejected, generated, len(features) >= MAX_EVENTS


class RequestGuard:
    def __init__(self):
        self.next_request = 0.0

    def claim(self):
        if time.monotonic() < self.next_request:
            raise ProviderError(
                "source_cooldown", retry_after=self.next_request - time.monotonic()
            )
        self.next_request = time.monotonic() + 60


class USGSProvider:
    id = "usgs"
    demo = False
    coverage = "Latest 1000 catalog earthquakes worldwide in the selected occurrence window; may be incomplete."

    def __init__(self, days, guard, transport=None):
        self.days, self.guard, self.transport = days, guard, transport
        self.generated_at = self.window_start = self.window_end = None
        self.truncated, self.rejected = False, 0

    async def fetch(self):
        self.guard.claim()
        end = datetime.now(UTC)
        start = end - timedelta(days=self.days)
        try:
            async with httpx.AsyncClient(
                timeout=8, follow_redirects=False, transport=self.transport
            ) as client:
                async with client.stream(
                    "GET",
                    "https://earthquake.usgs.gov/fdsnws/event/1/query",
                    params={
                        "format": "geojson",
                        "eventtype": "earthquake",
                        "starttime": start.isoformat(),
                        "endtime": end.isoformat(),
                        "orderby": "time",
                        "limit": MAX_EVENTS,
                        "includedeleted": "true",
                    },
                ) as response:
                    if response.status_code == 204:
                        self.generated_at, self.window_start, self.window_end = (
                            None,
                            start,
                            end,
                        )
                        self.rejected, self.truncated = 0, False
                        return []
                    if response.status_code != 200:
                        delay = 60
                        if response.status_code == 429:
                            try:
                                delay = float(response.headers.get("Retry-After", "60"))
                                if not math.isfinite(delay):
                                    delay = 86400
                            except ValueError:
                                delay = 86400
                        self.guard.next_request = max(
                            self.guard.next_request,
                            time.monotonic() + max(60, min(86400, delay)),
                        )
                        raise ProviderError("usgs_http_error", retry_after=delay)
                    content = bytearray()
                    async for chunk in response.aiter_bytes():
                        content.extend(chunk)
                        if len(content) > 2_000_000:
                            raise ProviderError("payload_limit")
            import json

            events, rejected, generated, truncated = normalize_batch(
                json.loads(content), self.id
            )
        except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
            raise ProviderError("usgs_unavailable") from exc
        self.generated_at, self.window_start, self.window_end = generated, start, end
        self.rejected, self.truncated = rejected, truncated
        return [e for e in events if start <= e.occurred_at <= end]


class SeismicService(IngestionService):
    def __init__(self, days, provider):
        super().__init__(
            Settings(
                ttl=300,
                interval=1 if provider and provider.demo else 60,
                timeout=10,
                retries=0,
                max_objects=MAX_EVENTS,
            ),
            provider,
            snapshot_type=SeismicSnapshot,
        )
        self.days = days

    def _normalize_records(self, records):
        previous = {event.id: event for event in self._snapshot.objects}
        events = []
        for record in records:
            event = SeismicEvent.model_validate(record)
            if event.source != self.provider.id:
                raise ProviderError("source_mismatch")
            old = previous.get(event.id)
            events.append(old if old and old.updated_at > event.updated_at else event)
        return sorted(
            events, key=lambda e: (e.occurred_at, e.id), reverse=True
        ), self.provider.rejected

    def snapshot(self):
        result = super().snapshot()
        result.window_days = self.days
        if self.provider:
            result.window_start, result.window_end = (
                self.provider.window_start,
                self.provider.window_end,
            )
            result.generated_at, result.truncated = (
                self.provider.generated_at,
                self.provider.truncated,
            )
            result.demo_clock = DEMO_CLOCK if self.provider.demo else None
            now = DEMO_CLOCK if self.provider.demo else datetime.now(UTC)
            if (
                result.generated_at
                and (now - result.generated_at).total_seconds() > 900
            ):
                result.stale = True
        result.matched = result.total
        return result


def filtered_snapshot(service, filters):
    result = service.snapshot()

    def matches(event):
        for value, minimum, maximum in (
            (event.magnitude, filters.min_magnitude, filters.max_magnitude),
            (event.depth_km, filters.min_depth, filters.max_depth),
        ):
            if minimum is not None and (value is None or value < minimum):
                return False
            if maximum is not None and (value is None or value > maximum):
                return False
        if filters.south is not None:
            if not filters.south <= event.latitude <= filters.north:
                return False
            if filters.west <= filters.east:
                if not filters.west <= event.longitude <= filters.east:
                    return False
            elif not (
                event.longitude >= filters.west or event.longitude <= filters.east
            ):
                return False
        return filters.search.casefold() in f"{event.id} {event.place or ''}".casefold()

    events = [event for event in result.objects if matches(event)]
    result.matched = len(events)
    result.objects = events[: filters.limit]
    return result


def create_seismic_services():
    from app.intelligence.seismic_demo import SeismicFixtureProvider

    mode = os.getenv("ATLAS_SEISMIC_MODE", "off")
    scenario = os.getenv("ATLAS_SEISMIC_DEMO_SCENARIO", "normal")
    if mode not in ("off", "demo", "usgs") or scenario not in (
        "normal",
        "empty",
        "stale",
        "error",
    ):
        raise ValueError("Invalid seismic configuration")
    guard = RequestGuard()
    return {
        days: SeismicService(
            days,
            USGSProvider(days, guard)
            if mode == "usgs"
            else SeismicFixtureProvider(days, scenario)
            if mode == "demo"
            else None,
        )
        for days in (1, 7, 30)
    }
