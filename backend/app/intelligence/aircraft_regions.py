"""Bounded region-keyed snapshots with one shared provider, quota and history."""

import asyncio
import math
import time
from collections import OrderedDict

from app.intelligence.models import AircraftRegion, Snapshot, SourceStatus
from app.intelligence.service import IngestionService, RefreshLimited


class RegionalAircraftService(IngestionService):
    def __init__(self, settings, provider):
        super().__init__(settings, provider)
        self._regions = OrderedDict()
        self._region_lock = asyncio.Lock()

    def _key(self, bbox):
        return (bbox.south, bbox.north, bbox.west, bbox.east)

    def region_snapshot(self, bbox):
        key = self._key(bbox)
        cached = self._regions.get(key)
        if cached:
            snapshot, expires = cached
            result = snapshot.model_copy(deep=True)
            result.stale = (
                time.monotonic() >= expires or result.source.status == "error"
            )
        else:
            result = Snapshot(
                source=SourceStatus(
                    id=self.provider.id,
                    demo=False,
                    status="not_refreshed",
                    coverage="Regional observations only; no worldwide coverage. Refresh Region to query.",
                )
            )
        delay = max(self._next_request, self.provider.next_attempt) - time.monotonic()
        result.aircraft_region = AircraftRegion(
            **bbox.model_dump(),
            radius_nm=180 if result.source.id == "adsblol" else None,
            retry_after_seconds=max(0, math.ceil(delay)),
            requests_today=self.provider.used,
        )
        return result

    async def refresh_region(self, bbox):
        # Freeze coordinates for the whole cycle. Concurrent callers share a fresh
        # region cache; different regions cannot mutate each other's inputs.
        async with self._region_lock:
            key = self._key(bbox)
            cached = self._regions.get(key)
            result = self.region_snapshot(bbox)
            if cached and not result.stale:
                return result
            if time.monotonic() < max(self._next_request, self.provider.next_attempt):
                if not result.source.error:
                    result.source.error = (
                        "regional_cooldown: wait before refreshing this region"
                    )
                return result
            self.provider.bbox = bbox.model_copy()
            self._snapshot = result
            self._expires = cached[1] if cached else 0.0
            try:
                await super().refresh()
            except RefreshLimited:
                return self.region_snapshot(bbox)
            self._regions[key] = (self._snapshot.model_copy(deep=True), self._expires)
            self._regions.move_to_end(key)
            while len(self._regions) > 8:
                self._regions.popitem(last=False)
            return self.region_snapshot(bbox)
