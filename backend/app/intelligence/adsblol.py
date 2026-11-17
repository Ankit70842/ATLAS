"""Regional, keyless ADSB.lol observations; no inferred routes or military claims."""

import math
import time
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime

import httpx

from app.intelligence.aviation import BoundingBox, OpenSkyProvider
from app.intelligence.models import AircraftDetails, IntelligenceObject
from app.intelligence.providers import ProviderError


def retry_delay(value):
    try:
        delay = float(value)
    except (TypeError, ValueError):
        try:
            delay = parsedate_to_datetime(value).timestamp() - time.time()
        except (TypeError, ValueError, OverflowError):
            delay = 3600
    return max(60, min(86400, delay)) if math.isfinite(delay) else 3600


def normalize_aircraft(row, now):
    age = row.get("seen_pos")
    if type(age) not in (int, float) or not math.isfinite(age) or not 0 <= age <= 300:
        raise ValueError("Position timestamp unavailable")
    baro = row.get("alt_baro")
    geo = row.get("alt_geom")
    ground = True if baro == "ground" else False if type(baro) in (int, float) else None
    baro = baro * 0.3048 if type(baro) in (int, float) else None
    geo = geo * 0.3048 if type(geo) in (int, float) else None
    altitude = geo if geo is not None else baro
    rate = row.get("geom_rate", row.get("baro_rate"))
    callsign = (row.get("flight") or "").strip() or None
    speed = row.get("gs")
    heading = row.get("track")
    details = AircraftDetails(
        icao24=row["hex"].lower(),
        callsign=callsign,
        registration=row.get("r"),
        aircraft_type=row.get("t"),
        on_ground=ground,
        geometric_altitude_m=geo,
        barometric_altitude_m=baro,
        vertical_rate_mps=rate * 0.00508 if type(rate) in (int, float) else None,
    )
    return IntelligenceObject(
        id=details.icao24,
        category="aircraft",
        name=callsign or details.icao24,
        latitude=row["lat"],
        longitude=row["lon"],
        altitude=altitude,
        speed=speed * 0.514444 if type(speed) in (int, float) else None,
        heading=heading
        if type(heading) in (int, float) and 0 <= heading < 360
        else None,
        observed_at=datetime.fromtimestamp(now - age, UTC),
        source="adsblol",
        aircraft=details,
    )


class RegionalAircraftProvider:
    id = "adsblol"
    demo = False

    def __init__(
        self, primary: OpenSkyProvider | None = None, transport=None, quota=None
    ):
        self.quota = quota
        self.primary, self.transport = primary, transport
        self.primary_next = 0.0
        self.primary_failures = 0
        self.bbox = BoundingBox(south=18, north=22, west=23, east=27)
        self.next_attempt = 0.0
        self.failures = 0
        self.day, self.used = "", 0
        self.coverage = "Regional camera focus only; adsb.lol contributors (ODbL 1.0). Not worldwide coverage."

    async def fetch(self):
        if time.monotonic() < self.next_attempt:
            raise ProviderError("regional_cooldown")
        self.next_attempt = time.monotonic() + 180
        if self.primary and time.monotonic() >= self.primary_next:
            self.primary.bbox = self.bbox
            try:
                records = await self.primary.fetch()
                self.id = self.primary.id
                self.coverage = (
                    f"OpenSky regional observations: {self.bbox.model_dump_json()}"
                )
                self.failures = self.primary_failures = 0
                return records  # A legitimate empty result is not failure.
            except ProviderError as exc:
                self.primary_failures += 1
                delay = (
                    86400
                    if exc.code == "authentication"
                    else max(180 * 2 ** min(self.primary_failures, 5), exc.retry_after)
                )
                self.primary_next = time.monotonic() + min(86400, delay)
        self.id = "adsblol"
        day = datetime.now(UTC).date().isoformat()
        if self.day != day:
            self.day, self.used = day, 0
        if self.used >= 480:
            raise ProviderError("daily_quota")
        if self.quota:
            try:
                self.quota.reserve()
            finally:
                self.used = self.quota.used
        else:
            self.used += 1
        lat = (self.bbox.north + self.bbox.south) / 2
        lon = (
            self.bbox.west + (self.bbox.east - self.bbox.west) % 360 / 2 + 180
        ) % 360 - 180
        # 180 nautical miles encloses the bounded four-degree camera cell.
        self.coverage = f"adsb.lol contributors (ODbL 1.0); bounded region {self.bbox.model_dump_json()}; not worldwide coverage."
        try:
            async with httpx.AsyncClient(
                timeout=10, follow_redirects=False, transport=self.transport
            ) as client:
                async with client.stream(
                    "GET",
                    f"https://api.adsb.lol/v2/lat/{lat:.2f}/lon/{lon:.2f}/dist/180",
                ) as response:
                    if response.status_code != 200:
                        delay = 60
                        if response.status_code == 429:
                            delay = retry_delay(
                                response.headers.get("Retry-After", "60")
                            )
                        self.next_attempt = max(
                            self.next_attempt,
                            time.monotonic() + max(60, min(86400, delay)),
                        )
                        if response.status_code == 429 and self.quota:
                            self.quota.backoff(delay)
                        raise ProviderError(
                            "rate_limit"
                            if response.status_code == 429
                            else "adsblol_http_error",
                            retry_after=delay,
                        )
                    content = bytearray()
                    async for chunk in response.aiter_bytes():
                        content.extend(chunk)
                        if len(content) > 2_000_000:
                            raise ProviderError("payload_limit")
            import json

            payload = json.loads(content)
            rows = payload.get("ac")
            stamp = payload.get("now", time.time())
            if type(stamp) in (int, float) and stamp > 10_000_000_000:
                stamp /= 1000
            if (
                not isinstance(rows, list)
                or len(rows) > 10000
                or type(stamp) not in (int, float)
                or not math.isfinite(stamp)
                or abs(stamp - time.time()) > 300
            ):
                raise ProviderError("invalid_response")
            objects = []
            parsed = 0
            for row in rows:
                try:
                    obj = normalize_aircraft(row, stamp)
                    parsed += 1
                    if self.bbox.contains(obj.latitude, obj.longitude):
                        objects.append(obj)
                except (ValueError, TypeError, KeyError, AttributeError, OverflowError):
                    continue
            if rows and not parsed:
                raise ProviderError("invalid_response")
            self.failures = 0
            return objects[:500]
        except (httpx.HTTPError, ValueError, ProviderError) as exc:
            self.failures += 1
            self.next_attempt = max(
                self.next_attempt,
                time.monotonic() + min(3600, 60 * 2 ** min(self.failures, 6)),
            )
            if isinstance(exc, ProviderError):
                raise ProviderError(
                    exc.code,
                    retry_after=max(
                        exc.retry_after, self.next_attempt - time.monotonic()
                    ),
                ) from exc
            raise ProviderError(
                "adsblol_unavailable", retry_after=self.next_attempt - time.monotonic()
            ) from exc
