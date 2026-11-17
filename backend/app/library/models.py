"""Validated local-library inputs. References contain identity, never client telemetry."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class Identity(BaseModel):
    model_config = ConfigDict(extra="forbid")
    category: Literal["aircraft", "satellite"]
    source: str = Field(pattern=r"^(adsblol|celestrak|demo-fixture|demo-orbits)$")
    object_id: str = Field(min_length=1, max_length=16, pattern=r"^[a-zA-Z0-9-]+$")

    @model_validator(mode="after")
    def valid_id(self):
        import re

        if self.category == "aircraft" and not re.fullmatch(
            r"[0-9a-f]{6}", self.object_id
        ):
            raise ValueError("Aircraft identity must be ICAO24")
        if self.category == "satellite" and not re.fullmatch(
            r"[1-9][0-9]{0,8}", self.object_id
        ):
            raise ValueError("Satellite identity must be NORAD ID")
        if (self.category == "aircraft") != (
            self.source in ("adsblol", "demo-fixture")
        ):
            raise ValueError("Source/category mismatch")
        return self


class Named(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: str = Field(min_length=1, max_length=100)

    @field_validator("title", mode="before")
    @classmethod
    def trim_title(cls, value):
        return value.strip() if isinstance(value, str) else value


class Region(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    south: float = Field(ge=-90, le=90)
    north: float = Field(ge=-90, le=90)
    west: float = Field(ge=-180, le=180)
    east: float = Field(ge=-180, le=180)

    @model_validator(mode="after")
    def ordered(self):
        if self.south >= self.north or self.west == self.east:
            raise ValueError("Nonempty region required")
        return self


class Investigation(Named):
    namespace: Literal["live", "demo"] = "live"
    description: str = Field(default="", max_length=2000)
    notes: str = Field(default="", max_length=8000)
    identities: list[Identity] = Field(default_factory=list, max_length=100)
    record_ids: list[int] = Field(default_factory=list, max_length=100)
    region: Region | None = None
    revision: int = Field(default=0, ge=0)


class Retention(BaseModel):
    model_config = ConfigDict(extra="forbid")
    hours: int = Field(ge=1, le=168)
