"""Validated, provider-independent intelligence contracts. Units: metres and m/s."""

from datetime import UTC, datetime
from enum import StrEnum
from typing import Annotated

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    JsonValue,
    field_validator,
    model_validator,
)

Number = Annotated[float, Field(strict=True, allow_inf_nan=False)]


class Category(StrEnum):
    aircraft = "aircraft"
    satellite = "satellite"
    maritime = "maritime"
    seismic = "seismic"
    weather = "weather"


class IntelligenceObject(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    id: str = Field(min_length=1, max_length=128, pattern=r"^\S+$")
    category: Category
    name: str = Field(min_length=1, max_length=200)
    latitude: Annotated[Number, Field(ge=-90, le=90)]
    longitude: Annotated[Number, Field(ge=-180, le=180)]
    altitude: Number | None = None
    observed_at: AwareDatetime
    source: str = Field(min_length=1, max_length=64, pattern=r"^[a-z0-9_-]+$")
    heading: Annotated[Number, Field(ge=0, lt=360)] | None = None
    speed: Annotated[Number, Field(ge=0)] | None = None
    metadata: dict[str, JsonValue] = Field(default_factory=dict, max_length=32)
    aircraft: "AircraftDetails | None" = None
    satellite: "SatelliteDetails | None" = None
    maritime: "MaritimeDetails | None" = None

    @model_validator(mode="after")
    def aircraft_category(self):
        if self.aircraft is not None and self.category != Category.aircraft:
            raise ValueError("Aircraft details require aircraft category")
        if self.satellite is not None and self.category != Category.satellite:
            raise ValueError("Satellite details require satellite category")
        if self.maritime is not None:
            if self.category != Category.maritime or self.id != self.maritime.mmsi:
                raise ValueError("Maritime identity must match MMSI and category")
        return self

    @field_validator("longitude")
    @classmethod
    def normalize_longitude(cls, value: float) -> float:
        return -180.0 if value == 180 else value

    @field_validator("observed_at")
    @classmethod
    def utc(cls, value: datetime) -> datetime:
        return value.astimezone(UTC)

    @field_validator("name")
    @classmethod
    def nonblank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Name must not be blank")
        return value.strip()


class AircraftDetails(BaseModel):
    model_config = ConfigDict(extra="forbid")
    icao24: str = Field(pattern=r"^[0-9a-f]{6}$")
    callsign: str | None = Field(default=None, max_length=16)
    registration: str | None = Field(default=None, max_length=32)
    aircraft_type: str | None = Field(default=None, max_length=64)
    origin_country: str | None = Field(default=None, max_length=100)
    on_ground: bool | None = Field(default=None, strict=True)
    barometric_altitude_m: Number | None = None
    geometric_altitude_m: Number | None = None
    vertical_rate_mps: Number | None = None


class SatelliteDetails(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    norad_id: str = Field(pattern=r"^[1-9][0-9]{0,8}$")
    element_epoch: AwareDatetime
    propagated_at: AwareDatetime
    element_age_seconds: Number
    inclination_deg: Number = Field(ge=0, le=180)
    eccentricity: Number = Field(ge=0, lt=1)
    period_minutes: Number = Field(gt=0)
    category: str | None = None
    element_source: str
    position_kind: str = "SGP4 prediction"
    element_stale: bool

    @field_validator("element_epoch", "propagated_at")
    @classmethod
    def utc(cls, value: datetime) -> datetime:
        return value.astimezone(UTC)


class MaritimeDetails(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    # Accept the nine-digit AIS identity space, including leading-zero identities;
    # individual AIS MMSI classes and claimed registry allocation are not verified.
    mmsi: str = Field(pattern=r"^[0-9]{9}$")
    vessel_name: str | None = Field(default=None, min_length=1, max_length=200)
    imo: str | None = Field(default=None, pattern=r"^[0-9]{7}$")
    callsign: str | None = Field(default=None, max_length=32)
    vessel_type: int | None = Field(default=None, strict=True, ge=1, le=99)
    course_deg: Number | None = Field(default=None, ge=0, lt=360)
    true_heading_deg: Number | None = Field(default=None, ge=0, lt=360)
    navigation_status: int | None = Field(default=None, strict=True, ge=0, le=14)
    destination: str | None = Field(default=None, max_length=200)
    # AIS ETA has no year; do not manufacture a complete date.
    eta_utc: str | None = Field(
        default=None, pattern=r"^[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}$"
    )

    @field_validator("mmsi")
    @classmethod
    def nonzero_mmsi(cls, value):
        if value == "000000000":
            raise ValueError("MMSI is unavailable")
        return value

    @field_validator("imo")
    @classmethod
    def imo_checksum(cls, value):
        if value and sum(
            int(n) * w for n, w in zip(value[:6], range(7, 1, -1), strict=True)
        ) % 10 != int(value[-1]):
            raise ValueError("Invalid IMO checksum")
        return value

    @field_validator("eta_utc")
    @classmethod
    def eta(cls, value):
        if value:
            datetime.strptime("2000-" + value, "%Y-%m-%d %H:%M")
        return value


class SourceStatus(BaseModel):
    id: str
    demo: bool
    status: str
    error: str | None = None
    rejected_records: int = 0
    coverage: str | None = None


class AircraftRegion(BaseModel):
    south: float
    north: float
    west: float
    east: float
    radius_nm: int | None = 180
    retry_after_seconds: int = 0
    requests_today: int = 0
    daily_budget: int = 480


class Snapshot(BaseModel):
    aircraft_region: AircraftRegion | None = None
    objects: list[IntelligenceObject] = Field(default_factory=list)
    source: SourceStatus
    last_success_at: datetime | None = None
    expires_at: datetime | None = None
    stale: bool = False
    total: int = 0


class SourcesResponse(BaseModel):
    sources: list[SourceStatus]


class ErrorResponse(BaseModel):
    detail: str
