"""Bounded read-only timeline. Never refreshes an external provider."""

from datetime import UTC, datetime, timedelta
from functools import lru_cache
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import AwareDatetime, BaseModel, Field, field_validator, model_validator
from starlette.concurrency import run_in_threadpool

from app.api import intelligence, maritime, satellites, seismic
from app.api.maritime import local_access
from app.intelligence.data_modes import resolve
from app.intelligence.models import IntelligenceObject, SourceStatus
from app.intelligence.orbits import propagate
from app.intelligence.seismic import SeismicEvent
from app.intelligence.temporal import TemporalObservation
from app.intelligence.weather import WeatherResponse

router = APIRouter(prefix="/api/v1/timeline", tags=["timeline"])


class HistoryQuery(BaseModel):
    start: AwareDatetime | None = None
    end: AwareDatetime | None = None
    limit: int = Field(default=5000, ge=1, le=5000)
    demo: bool = False

    @field_validator("start", "end")
    @classmethod
    def utc(cls, value):
        return value.astimezone(UTC) if value else value

    @model_validator(mode="after")
    def bounded(self):
        if (self.start is None) != (self.end is None):
            raise ValueError("Provide both UTC range endpoints")
        if self.start and not timedelta(0) <= self.end - self.start <= timedelta(
            days=30
        ):
            raise ValueError("Range must be ordered and at most 30 days")
        return self


class SourceFreshness(BaseModel):
    source: str
    last_success_at: AwareDatetime | None
    expires_at: AwareDatetime | None
    stale: bool


class HistoryResponse(BaseModel):
    observations: list[TemporalObservation] = Field(default_factory=list)
    events: list[SeismicEvent] = Field(default_factory=list)
    weather: WeatherResponse | None = None
    sources: list[SourceStatus] = Field(default_factory=list)
    freshness: list[SourceFreshness] = Field(default_factory=list)
    retrieved_at: AwareDatetime
    start: AwareDatetime | None = None
    end: AwareDatetime | None = None
    demo: bool = False
    truncated: bool = False
    catalog_note: str = (
        "Latest retained catalog revisions, not an earlier catalog version."
    )


@lru_cache(maxsize=1)
def demo_provider():
    from app.intelligence.satellites import SatelliteProvider, SatelliteSettings

    return SatelliteProvider(SatelliteSettings(mode="demo"))


async def demo_history():
    from app.intelligence.maritime_demo import MaritimeFixtureProvider
    from app.intelligence.providers import FixtureProvider
    from app.intelligence.seismic import normalize_batch
    from app.intelligence.seismic_demo import fixture_feature
    from app.intelligence.weather import WeatherQuery, WeatherService

    origin = demo_provider().elements[0][0].EPOCH
    observations = []
    # Explicit synthetic samples with a visible five-minute gap; never live history.
    for obj in await FixtureProvider().fetch():
        obj = IntelligenceObject.model_validate(obj)
        if not obj.aircraft:
            continue
        for second in (0, 60, 120, 600, 660, 720):
            sample = obj.model_copy(deep=True)
            sample.observed_at = origin + timedelta(seconds=second)
            sample.longitude += second / 3600
            observations.append(TemporalObservation(kind="synthetic", object=sample))
    for obj in await MaritimeFixtureProvider().fetch():
        offset = int(
            (obj.observed_at - datetime(2026, 1, 1, 11, 48, tzinfo=UTC)).total_seconds()
        )
        if offset == 360:
            continue
        obj.observed_at = origin + timedelta(seconds=offset)
        observations.append(TemporalObservation(kind="synthetic", object=obj))
    features = [fixture_feature(f"demo-timeline-{i}") for i in range(3)]
    for i, feature in enumerate(features):
        stamp = int((origin + timedelta(minutes=i * 5, seconds=1)).timestamp() * 1000)
        feature["properties"].update(time=stamp, updated=stamp + 60000)
    events, _, _, _ = normalize_batch(
        dict(
            type="FeatureCollection",
            metadata=dict(generated=int(origin.timestamp() * 1000)),
            features=features,
        ),
        "synthetic-seismic",
    )
    weather = WeatherService("demo").fixture(WeatherQuery(latitude=47, longitude=8))
    for point in weather.points:
        point.valid_at = point.retrieved_at = origin
        point.interval_seconds = 120
    return HistoryResponse(
        observations=observations,
        events=events,
        weather=weather,
        retrieved_at=datetime.now(UTC),
        start=origin,
        end=origin + timedelta(minutes=15),
        demo=True,
    )


@router.get("/history", response_model=HistoryResponse)
async def history(request: Request, query: Annotated[HistoryQuery, Query()]):
    local_access(request)
    aircraft_service = resolve(request, "aircraft", intelligence.service)
    maritime_service = resolve(request, "maritime", maritime.service)
    satellite_service = resolve(request, "satellites", satellites.service)
    seismic_services = resolve(request, "seismic", seismic.services)
    if query.demo or request.headers.get("x-atlas-data-mode") == "demo":
        result = await demo_history()
    else:
        now = datetime.now(UTC)
        aircraft = aircraft_service
        clock = (
            max(
                (
                    v.object.observed_at
                    for v in aircraft.aircraft_history.records.values()
                ),
                default=now,
            )
            if aircraft.provider and aircraft.provider.demo
            else now
        )
        aircraft.aircraft_history.prune(clock)
        snapshots = [service.snapshot() for service in seismic_services.values()]
        revisions = {}
        # Prefer most recently retrieved snapshot, including removals within its window.
        for snapshot in sorted(
            snapshots,
            key=lambda s: s.last_success_at or datetime.min.replace(tzinfo=UTC),
        ):
            if (
                snapshot.window_start
                and snapshot.window_end
                and snapshot.last_success_at
            ):
                revisions = {
                    key: event
                    for key, event in revisions.items()
                    if not snapshot.window_start
                    <= event.occurred_at
                    <= snapshot.window_end
                }
            revisions.update({e.id: e for e in snapshot.objects})
        result = HistoryResponse(
            observations=list(aircraft.aircraft_history.records.values())
            + [
                TemporalObservation(
                    kind="synthetic"
                    if maritime_service.provider and maritime_service.provider.demo
                    else "observation",
                    object=obj,
                )
                for obj in maritime_service.history.observations(
                    maritime_service.clock()
                )
            ],
            events=list(revisions.values()),
            retrieved_at=now,
            sources=[
                aircraft.snapshot().source,
                maritime_service.snapshot().source,
                satellite_service.snapshot().source,
            ]
            + [s.source for s in snapshots],
            freshness=[
                SourceFreshness(
                    source=s.source.id,
                    last_success_at=s.last_success_at,
                    expires_at=s.expires_at,
                    stale=s.stale,
                )
                for s in [
                    aircraft.snapshot(),
                    maritime_service.snapshot(),
                    satellite_service.snapshot(),
                    *snapshots,
                ]
            ],
        )
        stamps = [v.object.observed_at for v in result.observations] + [
            e.occurred_at for e in result.events
        ]
        if satellite_service.provider:
            for element, _ in satellite_service.provider.elements:
                stamps.extend(
                    [
                        element.EPOCH - timedelta(hours=1),
                        min(now, element.EPOCH + timedelta(days=14)),
                    ]
                )
        if stamps:
            result.end = max(stamps)
            result.start = max(min(stamps), result.end - timedelta(days=30))
    start, end = query.start or result.start, query.end or result.end
    result.observations = (
        sorted(
            [v for v in result.observations if start <= v.object.observed_at <= end],
            key=lambda v: (v.object.observed_at, v.object.source, v.object.id),
        )
        if start
        else []
    )
    result.events = (
        sorted(
            [e for e in result.events if start <= e.occurred_at <= end],
            key=lambda e: (e.occurred_at, e.id),
        )
        if start
        else []
    )
    result.truncated = (
        len(result.observations) > query.limit
        or len(result.events) > 1000
        or any(s.snapshot().truncated for s in seismic_services.values())
    )
    result.observations = result.observations[-query.limit :]
    result.events = result.events[-1000:]
    # Bound response bytes, including arbitrary source metadata.
    size, retained = 0, []
    for record in reversed(result.observations):
        size += len(record.model_dump_json().encode("utf-8"))
        if size > 8 * 1024 * 1024:
            result.truncated = True
            break
        retained.append(record)
    result.observations = list(reversed(retained))
    result.start, result.end = start, end
    return result


class PredictionResponse(BaseModel):
    at: AwareDatetime
    calculated_at: AwareDatetime
    objects: list[IntelligenceObject]
    failed: int
    demo: bool
    kind: str = "SGP4 prediction; not an observation or precision reconstruction"


@router.get("/satellites", response_model=PredictionResponse)
async def predictions(request: Request, at: AwareDatetime, demo: bool = False):
    local_access(request)
    at = at.astimezone(UTC)
    provider = (
        demo_provider()
        if demo
        else resolve(request, "satellites", satellites.service).provider
    )
    if not provider:
        return PredictionResponse(
            at=at, calculated_at=datetime.now(UTC), objects=[], failed=0, demo=demo
        )

    def calculate():
        objects = []
        with provider._compute_lock:
            for element, sat in provider.elements:
                # Apply the same finite limit to synthetic and actual elements.
                if not -3600 <= (at - element.EPOCH).total_seconds() <= 14 * 86400:
                    continue
                try:
                    objects.append(
                        propagate(element, sat, at, provider.id, demo=provider.demo)
                    )
                except ValueError:
                    continue
        return objects

    if await request.is_disconnected():
        raise HTTPException(408, "Timeline request cancelled.")
    objects = await run_in_threadpool(calculate)
    return PredictionResponse(
        at=at,
        calculated_at=datetime.now(UTC),
        objects=objects,
        failed=len(provider.elements) - len(objects),
        demo=provider.demo,
    )
