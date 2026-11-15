"""Opt-in, bounded OpenSky state vectors. No network I/O during construction."""

import math
import time
from datetime import UTC, datetime

import httpx
from pydantic import BaseModel, Field, ValidationError, model_validator

from app.intelligence.models import AircraftDetails, IntelligenceObject, Number
from app.intelligence.providers import ProviderError


class BoundingBox(BaseModel):
    south: Number = Field(ge=-90, le=90)
    west: Number = Field(ge=-180, le=180)
    north: Number = Field(ge=-90, le=90)
    east: Number = Field(ge=-180, le=180)

    @model_validator(mode="after")
    def bounded(self):
        width = (self.east - self.west) % 360
        if self.south >= self.north or width == 0:
            raise ValueError("Empty bounding box")
        if (
            width > 10
            or self.north - self.south > 10
            or width * (self.north - self.south) > 25
        ):
            raise ValueError("ATLAS limits coverage to 25 square degrees")
        return self

    def parts(self):
        ranges = (
            [(self.west, self.east)]
            if self.west < self.east
            else [(self.west, 180.0), (-180.0, self.east)]
        )
        return [
            dict(lamin=self.south, lamax=self.north, lomin=w, lomax=e)
            for w, e in ranges
            if w < e
        ]

    def contains(self, lat, lon):
        return self.south <= lat <= self.north and (
            self.west <= lon <= self.east
            if self.west < self.east
            else lon >= self.west or lon <= self.east
        )


def normalize_state(row):
    if not isinstance(row, list) or len(row) < 14:
        raise ValueError("Invalid state")
    # Position time, not last radio contact, describes coordinate freshness.
    stamp = row[3]
    if type(stamp) not in (int, float) or not math.isfinite(stamp):
        raise ValueError("Missing position time")
    if stamp > time.time() + 30:
        raise ValueError("Future position")
    callsign = row[1].strip() or None if isinstance(row[1], str) else None
    details = AircraftDetails(
        icao24=row[0],
        callsign=callsign,
        origin_country=row[2],
        on_ground=row[8],
        barometric_altitude_m=row[7],
        geometric_altitude_m=row[13],
        vertical_rate_mps=row[11],
    )
    return IntelligenceObject(
        id=details.icao24,
        category="aircraft",
        name=callsign or details.icao24,
        longitude=row[5],
        latitude=row[6],
        altitude=row[13] if row[13] is not None else row[7],
        speed=row[9],
        heading=row[10],
        observed_at=datetime.fromtimestamp(stamp, UTC),
        source="opensky",
        aircraft=details,
    )


class OpenSkyProvider:
    id = "opensky"
    demo = False

    def __init__(self, client_id, client_secret, bbox: BoundingBox, daily_credits=100):
        self.client_id = client_id
        self.client_secret = client_secret
        self.bbox = bbox
        self.coverage = f"OpenSky bounded area: {bbox.model_dump_json()}"
        self.daily_credits = daily_credits
        self._day = ""
        self._spent = 0
        self._token = ""
        self._token_until = 0.0

    async def _json(self, client, method, url, **kwargs):
        try:
            async with client.stream(method, url, **kwargs) as response:
                if response.status_code == 429:
                    raw = response.headers.get(
                        "X-Rate-Limit-Retry-After-Seconds",
                        response.headers.get("Retry-After", "60"),
                    )
                    try:
                        delay = float(raw)
                        if not math.isfinite(delay):
                            delay = 3600
                    except ValueError:
                        delay = 3600
                    raise ProviderError("rate_limit", retry_after=max(60, delay))
                if response.status_code in (401, 403):
                    self._token_until = 0
                    raise ProviderError("authentication")
                if response.status_code >= 500:
                    raise ProviderError("unavailable", transient=True)
                if response.status_code != 200:
                    raise ProviderError("provider_rejected")
                body = bytearray()
                async for chunk in response.aiter_bytes():
                    body.extend(chunk)
                    if len(body) > 2_000_000:
                        raise ProviderError("payload_limit")
                import json

                return json.loads(body)
        except httpx.HTTPError as exc:
            raise ProviderError("network", transient=True) from exc
        except ValueError as exc:
            raise ProviderError("invalid_response") from exc

    async def fetch(self):
        day = datetime.now(UTC).date().isoformat()
        if day != self._day:
            self._day, self._spent = day, 0
        parts = self.bbox.parts()
        if self._spent + len(parts) > self.daily_credits:
            raise ProviderError("daily_quota", retry_after=3600)
        async with httpx.AsyncClient(timeout=8, follow_redirects=False) as client:
            if time.monotonic() >= self._token_until:
                token = await self._json(
                    client,
                    "POST",
                    "https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token",
                    data={
                        "grant_type": "client_credentials",
                        "client_id": self.client_id,
                        "client_secret": self.client_secret,
                    },
                )
                if not isinstance(token, dict) or not isinstance(
                    token.get("access_token"), str
                ):
                    raise ProviderError("invalid_auth_response")
                self._token = token["access_token"]
                expires = token.get("expires_in", 1800)
                if type(expires) not in (int, float) or not math.isfinite(expires):
                    raise ProviderError("invalid_auth_response")
                self._token_until = time.monotonic() + max(0, min(1800, expires) - 30)
            records = []
            for part in parts:
                self._spent += 1  # Failed requests also consume local allowance.
                data = await self._json(
                    client,
                    "GET",
                    "https://opensky-network.org/api/states/all",
                    params=part,
                    headers={"Authorization": f"Bearer {self._token}"},
                )
                if not isinstance(data, dict) or "states" not in data:
                    raise ProviderError("invalid_response")
                rows = data["states"]
                if rows is None:
                    rows = []
                if not isinstance(rows, list) or len(rows) + len(records) > 1000:
                    raise ProviderError("batch_limit")
                for row in rows:
                    try:
                        obj = normalize_state(row)
                        if not self.bbox.contains(obj.latitude, obj.longitude):
                            raise ValueError("Outside coverage")
                        records.append(obj)
                    except (ValueError, TypeError, ValidationError, OverflowError):
                        records.append({})  # Existing ingestion counts rejected rows.
            return records
