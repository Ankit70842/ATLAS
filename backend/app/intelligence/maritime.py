"""Optional AISHub snapshot adapter; fixed endpoint, explicit manual activation only."""

import json
import math
import os
import time
from datetime import UTC, datetime

import httpx
from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator

from app.intelligence.aviation import BoundingBox
from app.intelligence.models import IntelligenceObject, MaritimeDetails
from app.intelligence.providers import ProviderError

KNOT_MPS = 1852 / 3600


def optional_number(value, minimum, maximum):
    if type(value) not in (int, float) or not math.isfinite(value):
        return None
    return float(value) if minimum <= value <= maximum else None


def optional_code(value, minimum, maximum):
    return value if type(value) is int and minimum <= value <= maximum else None


def text(value, limit):
    return (
        value.strip().strip("@").strip()[:limit] or None
        if isinstance(value, str)
        else None
    )


def normalize_vessel(row, *, now=None):
    if not isinstance(row, dict):
        raise ValueError("Invalid AIS record")
    identity = row.get("MMSI")
    if type(identity) is int and 0 < identity <= 999999999:
        identity = str(identity).zfill(9)
    elif not isinstance(identity, str):
        raise ValueError("Invalid MMSI")
    stamp = datetime.strptime(row["TIME"], "%Y-%m-%d %H:%M:%S GMT").replace(tzinfo=UTC)
    if (
        stamp > (now or datetime.now(UTC))
        and (stamp - (now or datetime.now(UTC))).total_seconds() > 30
    ):
        raise ValueError("Future AIS observation")
    imo = str(row.get("IMO", ""))
    try:
        imo = MaritimeDetails(mmsi=identity, imo=imo).imo
    except ValidationError:
        imo = None
    eta = text(row.get("ETA"), 11)
    try:
        eta = MaritimeDetails(mmsi=identity, eta_utc=eta).eta_utc
    except ValidationError:
        eta = None
    name = text(row.get("NAME"), 200)
    cog = optional_number(row.get("COG"), 0, 359.999)
    heading = optional_number(row.get("HEADING"), 0, 359)
    speed = optional_number(row.get("SOG"), 0, 102.2)
    return IntelligenceObject(
        id=identity,
        category="maritime",
        name=name or identity,
        latitude=row["LATITUDE"],
        longitude=row["LONGITUDE"],
        altitude=0.0,
        speed=speed * KNOT_MPS if speed is not None else None,
        heading=heading,
        observed_at=stamp,
        source="aishub",
        maritime=MaritimeDetails(
            mmsi=identity,
            vessel_name=name,
            imo=imo,
            callsign=text(row.get("CALLSIGN"), 32),
            vessel_type=optional_code(row.get("TYPE"), 1, 99),
            course_deg=cog,
            true_heading_deg=heading,
            navigation_status=optional_code(row.get("NAVSTAT"), 0, 14),
            destination=text(row.get("DEST"), 200),
            eta_utc=eta,
        ),
    )


class MaritimeSettings(BaseModel):
    model_config = ConfigDict(hide_input_in_errors=True)
    mode: str = Field(default="off", pattern="^(off|demo|aishub)$")
    api_key: str = Field(default="", max_length=256, repr=False)
    license_confirmed: bool = False
    bbox: BoundingBox | None = None
    daily_requests: int = Field(default=100, ge=1, le=1440)

    @model_validator(mode="after")
    def configured(self):
        if self.mode == "aishub" and not (
            self.api_key.strip() and self.license_confirmed and self.bbox
        ):
            raise ValueError(
                "AISHub requires API key, authorized-use confirmation and bounded coverage"
            )
        return self

    @classmethod
    def environment(cls):
        return cls(
            mode=os.getenv("ATLAS_MARITIME_MODE", "off"),
            api_key=os.getenv("ATLAS_AISHUB_API_KEY", ""),
            license_confirmed=os.getenv("ATLAS_AISHUB_LICENSE_CONFIRMED", "false"),
            bbox=BoundingBox.model_validate_json(os.environ["ATLAS_AISHUB_BBOX"])
            if os.getenv("ATLAS_AISHUB_BBOX")
            else None,
            daily_requests=os.getenv("ATLAS_AISHUB_DAILY_REQUESTS", "100"),
        )


class AISHubProvider:
    id = "aishub"
    demo = False

    def __init__(self, settings: MaritimeSettings):
        self.settings = settings
        assert settings.bbox is not None
        self.bbox = settings.bbox
        self.coverage = f"AISHub configured area {self.bbox.model_dump_json()}; volunteer coverage, may be incomplete/delayed."
        if self.bbox.west > self.bbox.east:
            self.coverage += " Antimeridian halves alternate each manual refresh (one request/minute)."
        self._next = 0.0
        self._day = ""
        self._spent = 0
        self._part = 0

    async def fetch(self):
        if time.monotonic() < self._next:
            raise ProviderError("rate_limit", retry_after=self._next - time.monotonic())
        day = datetime.now(UTC).date().isoformat()
        if day != self._day:
            self._day, self._spent = day, 0
        if self._spent >= self.settings.daily_requests:
            raise ProviderError("daily_quota", retry_after=3600)
        parts = self.bbox.parts()
        part = parts[self._part % len(parts)]
        self._part += 1
        self._spent += 1
        self._next = time.monotonic() + 60
        params = dict(
            username=self.settings.api_key,
            format=1,
            output="json",
            compress=0,
            interval=30,
            latmin=part["lamin"],
            latmax=part["lamax"],
            lonmin=part["lomin"],
            lonmax=part["lomax"],
        )
        try:
            async with httpx.AsyncClient(timeout=8, follow_redirects=False) as client:
                async with client.stream(
                    "GET", "https://data.aishub.net/ws.php", params=params
                ) as response:
                    if response.status_code == 429:
                        try:
                            delay = float(response.headers.get("Retry-After", "60"))
                            if not math.isfinite(delay):
                                delay = 3600
                        except ValueError:
                            delay = 3600
                        delay = max(60, min(86400, delay))
                        self._next = time.monotonic() + delay
                        raise ProviderError("rate_limit", retry_after=delay)
                    if response.status_code in (401, 403):
                        raise ProviderError("authentication")
                    if response.status_code != 200:
                        raise ProviderError("provider_unavailable")
                    content = bytearray()
                    async for chunk in response.aiter_bytes():
                        content.extend(chunk)
                        if len(content) > 2_000_000:
                            raise ProviderError("payload_limit")
            data = json.loads(content)
        except httpx.HTTPError as exc:
            # Never include request URLs: the API key is a provider query parameter.
            raise ProviderError("network") from exc
        except ValueError as exc:
            raise ProviderError("invalid_response") from exc
        if (
            not isinstance(data, list)
            or not data
            or not isinstance(data[0], dict)
            or type(data[0].get("ERROR")) is not bool
        ):
            raise ProviderError("invalid_response")
        if data[0]["ERROR"]:
            if "Too frequent" in str(data[0].get("ERROR_MESSAGE", "")):
                raise ProviderError("rate_limit", retry_after=60)
            raise ProviderError("provider_rejected")
        if data[0].get("FORMAT") != "HUMAN":
            raise ProviderError("invalid_format")
        if len(data) != 2 or not isinstance(data[1], list) or len(data[1]) > 500:
            raise ProviderError("batch_limit")
        records = []
        for row in data[1]:
            try:
                obj = normalize_vessel(row)
                if not self.bbox.contains(obj.latitude, obj.longitude):
                    raise ValueError("Outside configured coverage")
                records.append(obj)
            except (ValueError, KeyError, TypeError, ValidationError):
                records.append(
                    {}
                )  # Existing ingestion service records partial rejection.
        return records
