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

    @model_validator(mode="after")
    def aircraft_category(self):
        if self.aircraft is not None and self.category != Category.aircraft:
            raise ValueError("Aircraft details require aircraft category")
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


class SourceStatus(BaseModel):
    id: str
    demo: bool
    status: str
    error: str | None = None
    rejected_records: int = 0
    coverage: str | None = None


class Snapshot(BaseModel):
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
