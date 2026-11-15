"""One leased AISStream connection; bounded buffers, observations only."""

import asyncio
import json
import time
from datetime import UTC, datetime, timedelta

from websockets.asyncio.client import connect

from app.intelligence.aviation import BoundingBox
from app.intelligence.models import IntelligenceObject, MaritimeDetails
from app.intelligence.providers import ProviderError


def normalize_vessel(data, bbox, now):
    kind = data.get("MessageType")
    if kind not in (
        "PositionReport",
        "StandardClassBPositionReport",
        "ExtendedClassBPositionReport",
    ):
        return None
    row = data["Message"][kind]
    meta = data["MetaData"]
    raw_stamp = meta["time_utc"]
    # Go timestamps include a numeric UTC offset followed by the zone name.
    if raw_stamp.endswith(" UTC"):
        raw_stamp = raw_stamp[:-4]
    stamp = datetime.fromisoformat(raw_stamp)
    if stamp.tzinfo is None or not now - timedelta(
        minutes=10
    ) <= stamp <= now + timedelta(seconds=30):
        raise ValueError("Invalid observation time")
    lat, lon = row["Latitude"], row["Longitude"]
    if not bbox.contains(lat, lon):
        return None
    mmsi = str(meta["MMSI"])
    if mmsi == "000000000":
        raise ValueError("Invalid MMSI")
    name = (meta.get("ShipName") or "").strip() or None
    heading = row.get("TrueHeading")
    course = row.get("Cog")
    speed = row.get("Sog")
    nav = row.get("NavigationalStatus")
    details = MaritimeDetails(
        mmsi=mmsi,
        vessel_name=name,
        course_deg=course
        if type(course) in (int, float) and 0 <= course < 360
        else None,
        true_heading_deg=float(heading)
        if type(heading) in (int, float) and 0 <= heading < 360
        else None,
        navigation_status=nav if type(nav) is int and 0 <= nav <= 14 else None,
    )
    return IntelligenceObject(
        id=mmsi,
        category="maritime",
        name=name or mmsi,
        latitude=lat,
        longitude=lon,
        observed_at=stamp,
        source="aisstream",
        heading=details.true_heading_deg
        if details.true_heading_deg is not None
        else details.course_deg,
        speed=speed * 0.514444
        if type(speed) in (int, float) and 0 <= speed < 102.3
        else None,
        maritime=details,
    )


class AISStreamProvider:
    id = "aisstream"
    demo = False
    coverage = "AISStream bounded camera region; receiver coverage and vessel transmissions vary."

    def __init__(self, key, connector=connect):
        self._key, self.connector = key, connector
        self.bbox = BoundingBox(south=18, north=22, west=23, east=27)
        self.task = None
        self.lease = 0.0
        self.records = {}
        self.error = None
        self.confirmed = False
        self.halted = False

    async def close(self):
        if self.task:
            self.task.cancel()
            await asyncio.gather(self.task, return_exceptions=True)
            self.task = None
        self.confirmed = False

    async def fetch(self):
        self.lease = time.monotonic() + 75
        if self.halted:
            raise ProviderError("aisstream_authentication")
        if not self.task or self.task.done():
            self.task = asyncio.create_task(self.run())
        now = datetime.now(UTC)
        self.records = {
            k: v
            for k, v in self.records.items()
            if now - v.observed_at < timedelta(minutes=10)
        }
        if self.error:
            raise ProviderError(self.error)
        if not self.confirmed:
            raise ProviderError("aisstream_connecting")
        return list(self.records.values())

    async def run(self):
        failures = 0
        while time.monotonic() < self.lease:
            try:
                bounds = self.bbox.model_copy()
                async with self.connector(
                    "wss://stream.aisstream.io/v0/stream",
                    compression="deflate",
                    open_timeout=10,
                    close_timeout=3,
                    max_size=65536,
                    max_queue=16,
                    ping_interval=20,
                    ping_timeout=20,
                ) as socket:
                    await socket.send(
                        json.dumps(
                            {
                                "APIKey": self._key,
                                "BoundingBoxes": [
                                    [[p["lamin"], p["lomin"]], [p["lamax"], p["lomax"]]]
                                    for p in bounds.parts()
                                ],
                                "FilterMessageTypes": [
                                    "PositionReport",
                                    "StandardClassBPositionReport",
                                    "ExtendedClassBPositionReport",
                                ],
                            }
                        )
                    )
                    while time.monotonic() < self.lease and self.bbox == bounds:
                        try:
                            raw = await asyncio.wait_for(socket.recv(), timeout=5)
                        except TimeoutError:
                            continue
                        try:
                            data = json.loads(raw)
                            if data.get("error") or data.get("Error"):
                                reason = str(
                                    data.get("error") or data.get("Error")
                                ).lower()
                                if any(
                                    word in reason
                                    for word in ("key", "auth", "token", "unauthorized")
                                ):
                                    self.error, self.halted = (
                                        "aisstream_authentication",
                                        True,
                                    )
                                    return  # Never retry rejected credentials.
                                raise ConnectionError(
                                    "Stream service rejected subscription"
                                )
                            if data.get("MessageType") == "SubscriptionConfirmation":
                                self.confirmed, self.error, failures = True, None, 0
                                continue
                            obj = normalize_vessel(data, bounds, datetime.now(UTC))
                            if obj:
                                self.confirmed, self.error, failures = True, None, 0
                                old = self.records.get(obj.id)
                                if old is None or obj.observed_at > old.observed_at:
                                    self.records[obj.id] = obj
                                if len(self.records) > 500:
                                    oldest = min(
                                        self.records,
                                        key=lambda k: self.records[k].observed_at,
                                    )
                                    del self.records[oldest]
                        except (
                            ValueError,
                            KeyError,
                            TypeError,
                            AttributeError,
                            OverflowError,
                        ):
                            continue
            except Exception:
                self.error = "aisstream_disconnected"
                self.confirmed = False
                failures += 1
                await asyncio.sleep(min(60, 2 ** min(failures, 6)))
        self.confirmed = False
