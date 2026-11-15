"""Bounded observation history attached to the existing ingestion cycle."""

from datetime import UTC, datetime, timedelta

from pydantic import ValidationError

from app.intelligence.maritime import AISHubProvider, MaritimeSettings
from app.intelligence.maritime_demo import DEMO_AS_OF, MaritimeFixtureProvider
from app.intelligence.models import IntelligenceObject
from app.intelligence.service import IngestionService, Settings

HISTORY_AGE = timedelta(hours=2)
MAX_VESSELS = 500
MAX_POINTS = 60


class VesselHistory:
    def __init__(self):
        self._vessels = {}

    def add(self, records, source, now):
        for record in records:
            try:
                obj = IntelligenceObject.model_validate(record)
                if (
                    obj.category != "maritime"
                    or obj.source != source
                    or obj.maritime is None
                    or len(obj.model_dump_json().encode("utf-8")) > 16384
                    or not now - HISTORY_AGE
                    <= obj.observed_at
                    <= now + timedelta(seconds=30)
                ):
                    continue
                points = self._vessels.setdefault(obj.id, {})
                # Same-timestamp conflicts have a deterministic winner; never connect both.
                old = points.get(obj.observed_at)
                if old is None or obj.model_dump_json() > old.model_dump_json():
                    points[obj.observed_at] = obj.model_copy(deep=True)
            except (ValueError, ValidationError, TypeError):
                continue
        self.prune(now)

    def prune(self, now):
        for identity, points in list(self._vessels.items()):
            valid = sorted(
                t
                for t in points
                if now - HISTORY_AGE <= t <= now + timedelta(seconds=30)
            )[-MAX_POINTS:]
            if valid:
                self._vessels[identity] = {t: points[t] for t in valid}
            else:
                del self._vessels[identity]
        # Evict oldest vessel first, with deterministic identity tie-break.
        newest = sorted(self._vessels, key=lambda key: (max(self._vessels[key]), key))[
            -MAX_VESSELS:
        ]
        self._vessels = {key: self._vessels[key] for key in newest}
        # Bound aggregate serialized payload as well as count/age (8 MiB).
        size = 0
        for key in reversed(newest):
            points = self._vessels[key]
            for stamp in sorted(points, reverse=True):
                size += len(points[stamp].model_dump_json().encode("utf-8"))
                if size > 8 * 1024 * 1024:
                    del points[stamp]
            if not points:
                del self._vessels[key]

    def observations(self, now):
        self.prune(now)
        return [
            obj.model_copy(deep=True)
            for points in self._vessels.values()
            for obj in points.values()
        ]

    def latest(self, now):
        self.prune(now)
        return [
            points[max(points)].model_copy(deep=True)
            for _, points in sorted(self._vessels.items())
        ]

    def trail(self, identity, now):
        self.prune(now)
        return [
            obj.model_copy(deep=True)
            for _, obj in sorted(self._vessels.get(identity, {}).items())
        ]


class MaritimeService(IngestionService):
    def __init__(self, settings, provider=None):
        super().__init__(settings, provider)
        self.history = VesselHistory()

    def clock(self):
        return DEMO_AS_OF if self.provider and self.provider.demo else datetime.now(UTC)

    async def _fetch(self):
        records = await super()._fetch()
        if isinstance(records, list) and len(records) <= self.settings.max_objects:
            self.history.add(records, self.provider.id, self.clock())
        return records

    def snapshot(self):
        result = super().snapshot()
        now = self.clock()
        # AIS snapshots need not enumerate every vessel/coverage half on every call.
        # Retain only actual recent observations; never extrapolate their positions.
        result.objects = [
            obj
            for obj in self.history.latest(now)
            if now - obj.observed_at <= timedelta(minutes=30)
        ]
        if self.provider and self.provider.id == "aisstream":
            result.objects = [
                obj
                for obj in result.objects
                if now - obj.observed_at < timedelta(minutes=10)
            ]
            if self.provider.error:
                result.source.status = "error"
                result.source.error = self.provider.error
                result.stale = bool(result.last_success_at)
        result.total = len(result.objects)
        return result


def create_maritime_service():
    settings = MaritimeSettings.environment()
    provider = (
        MaritimeFixtureProvider()
        if settings.mode == "demo"
        else AISHubProvider(settings)
        if settings.mode == "aishub"
        else None
    )
    return MaritimeService(
        Settings(
            ttl=300,
            interval=60 if settings.mode == "aishub" else 10,
            timeout=10,
            retries=0,
            max_objects=500,
        ),
        provider,
    )
