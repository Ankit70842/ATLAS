"""SGP4/WGS72 dynamics, TEME -> PEF (UT1≈UTC) -> WGS84 geodetic.

No EOP/polar-motion correction: visualization predictions, not precision tracking.
"""

import math
from datetime import UTC, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator
from sgp4 import omm
from sgp4.api import Satrec, jday
from sgp4.propagation import gstime

from app.intelligence.models import IntelligenceObject, Number, SatelliteDetails


class Elements(BaseModel):
    model_config = ConfigDict(extra="ignore", allow_inf_nan=False)
    NORAD_CAT_ID: int = Field(strict=True, ge=1, le=999999999)
    OBJECT_NAME: str = Field(min_length=1, max_length=200)
    OBJECT_ID: str = Field(default="", max_length=32)
    EPOCH: datetime
    MEAN_MOTION: Number = Field(gt=0, le=20)
    ECCENTRICITY: Number = Field(ge=0, lt=1)
    INCLINATION: Number = Field(ge=0, le=180)
    RA_OF_ASC_NODE: Number = Field(ge=0, lt=360)
    ARG_OF_PERICENTER: Number = Field(ge=0, lt=360)
    MEAN_ANOMALY: Number = Field(ge=0, lt=360)
    BSTAR: Number
    MEAN_MOTION_DOT: Number
    MEAN_MOTION_DDOT: Number
    EPHEMERIS_TYPE: Literal[0, 2] = 0
    CLASSIFICATION_TYPE: str = Field(default="U", pattern="^U$")
    ELEMENT_SET_NO: int = Field(strict=True, ge=0, le=2147483647)
    REV_AT_EPOCH: int = Field(strict=True, ge=0, le=2147483647)
    CENTER_NAME: str = Field(default="EARTH", pattern="^EARTH$")
    REF_FRAME: str = Field(default="TEME", pattern="^TEME$")
    TIME_SYSTEM: str = Field(default="UTC", pattern="^UTC$")
    MEAN_ELEMENT_THEORY: str = Field(default="SGP4", pattern="^SGP4$")

    @field_validator("EPOCH")
    @classmethod
    def epoch(cls, value):
        # Documented CelesTrak JSON omits UTC suffix. Reject other time systems.
        return (
            value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)
        )

    @field_validator("OBJECT_NAME")
    @classmethod
    def name(cls, value):
        if not value.strip():
            raise ValueError("Blank name")
        return value.strip()

    def satellite(self):
        fields = self.model_dump()
        fields["EPOCH"] = self.EPOCH.replace(tzinfo=None).isoformat(
            timespec="microseconds"
        )
        # Vallado's library has an internal Alpha-5 ID ceiling (339999).
        # The number is a label, not a dynamic parameter; preserve real ID outside it.
        fields["NORAD_CAT_ID"] = 1
        sat = Satrec()
        omm.initialize(sat, fields)
        return sat


def julian(at: datetime):
    if at.tzinfo is None:
        raise ValueError("UTC-aware propagation time required")
    at = at.astimezone(UTC)
    return jday(
        at.year, at.month, at.day, at.hour, at.minute, at.second + at.microsecond / 1e6
    )


def geodetic(position, jd):
    """Vallado GMST rotation; iterative ellipsoidal latitude, kilometres in/out."""
    theta = gstime(jd)
    x, y, z = position
    x, y = (
        math.cos(theta) * x + math.sin(theta) * y,
        -math.sin(theta) * x + math.cos(theta) * y,
    )
    p = math.hypot(x, y)
    a, e2 = 6378.137, 6.6943799901413165e-3
    lat = math.atan2(z, p * (1 - e2))
    for _ in range(12):
        n = a / math.sqrt(1 - e2 * math.sin(lat) ** 2)
        next_lat = math.atan2(z + e2 * n * math.sin(lat), p)
        if abs(next_lat - lat) < 1e-13:
            lat = next_lat
            break
        lat = next_lat
    n = a / math.sqrt(1 - e2 * math.sin(lat) ** 2)
    height = p * math.cos(lat) + z * math.sin(lat) - n * (1 - e2 * math.sin(lat) ** 2)
    return math.degrees(lat), (math.degrees(math.atan2(y, x)) + 180) % 360 - 180, height


def propagate(element, sat, at, source, category=None, demo=False):
    age = (at - element.EPOCH).total_seconds()
    if age < -3600 or (not demo and age > 14 * 86400):
        raise ValueError("Elements outside prediction window")
    jd, fraction = julian(at)
    error, position, velocity = sat.sgp4(jd, fraction)
    if error or not all(math.isfinite(v) for v in (*position, *velocity)):
        raise ValueError("SGP4 propagation failed")
    latitude, longitude, height = geodetic(position, jd + fraction)
    if height < 0:
        raise ValueError("Decayed orbit")
    return IntelligenceObject(
        id=f"norad-{element.NORAD_CAT_ID}",
        category="satellite",
        name=element.OBJECT_NAME,
        latitude=latitude,
        longitude=longitude,
        altitude=height * 1000,
        speed=math.sqrt(sum(v * v for v in velocity)) * 1000,
        observed_at=at,
        source=source,
        metadata={"demonstration": demo},
        satellite=SatelliteDetails(
            norad_id=str(element.NORAD_CAT_ID),
            element_epoch=element.EPOCH,
            propagated_at=at,
            element_age_seconds=age,
            inclination_deg=element.INCLINATION,
            eccentricity=element.ECCENTRICITY,
            period_minutes=1440 / element.MEAN_MOTION,
            category=category,
            element_source=source,
            element_stale=age > 3 * 86400,
        ),
    )
