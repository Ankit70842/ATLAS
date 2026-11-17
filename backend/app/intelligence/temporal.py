"""Process-local, bounded aircraft observations. No interpolation or provider I/O."""

from datetime import UTC, datetime, timedelta
from typing import Literal

from pydantic import AwareDatetime, BaseModel

from app.intelligence.models import IntelligenceObject


class TemporalObservation(BaseModel):
    kind: Literal["observation", "synthetic", "prediction"]
    object: IntelligenceObject
    ingested_at: AwareDatetime | None = None


class AircraftHistory:
    max_records = 5000
    max_bytes = 8 * 1024 * 1024

    def __init__(self):
        self.records = {}

    def add(self, objects, now, demo=False):
        for obj in objects:
            if obj.category != "aircraft" or not obj.aircraft:
                continue
            if (
                not now - timedelta(hours=2)
                <= obj.observed_at
                <= now + timedelta(seconds=30)
            ):
                continue
            key = (obj.source, obj.aircraft.icao24, obj.observed_at)
            old = self.records.get(key)
            if old is None or obj.model_dump_json() > old.object.model_dump_json():
                self.records[key] = TemporalObservation(
                    kind="synthetic" if demo else "observation",
                    object=obj.model_copy(deep=True),
                    ingested_at=datetime.now(UTC),
                )
        self.prune(now)

    def prune(self, now):
        ordered = sorted(
            (
                (k, v)
                for k, v in self.records.items()
                if now - timedelta(hours=2)
                <= v.object.observed_at
                <= now + timedelta(seconds=30)
            ),
            key=lambda pair: pair[0][2:],
            reverse=True,
        )
        retained, counts, size = {}, {}, 0
        for key, record in ordered:
            identity = key[:2]
            length = len(record.model_dump_json().encode("utf-8"))
            if (
                counts.get(identity, 0) >= 60
                or len(retained) >= self.max_records
                or size + length > self.max_bytes
            ):
                continue
            retained[key] = record
            size += length
            counts[identity] = counts.get(identity, 0) + 1
        self.records = retained
