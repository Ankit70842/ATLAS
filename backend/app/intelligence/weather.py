"""Typed model-current weather and bounded point sampling; no observation inference."""

import asyncio
import json
import os
import time
from collections import OrderedDict
from datetime import UTC, datetime
from typing import Annotated, Literal

import httpx
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator

from app.intelligence.providers import ProviderError
from app.intelligence.service import RefreshLimited

Numeric = Annotated[float, Field(strict=True, allow_inf_nan=False)]
VARIABLES = {
    "temperature_c": ("temperature_2m", "°C"),
    "apparent_temperature_c": ("apparent_temperature", "°C"),
    "humidity_percent": ("relative_humidity_2m", "%"),
    "wind_mps": ("wind_speed_10m", "m/s"),
    "wind_direction_deg": ("wind_direction_10m", "°"),
    "gust_mps": ("wind_gusts_10m", "m/s"),
    "pressure_hpa": ("surface_pressure", "hPa"),
    "precipitation_mm": ("precipitation", "mm"),
    "cloud_percent": ("cloud_cover", "%"),
    "condition_code": ("weather_code", "wmo code"),
}


class WeatherQuery(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    latitude: Annotated[Numeric, Field(ge=-90, le=90)]
    longitude: Annotated[Numeric, Field(ge=-180, le=180)]
    regional: bool = False


class WeatherPoint(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    latitude: Annotated[Numeric, Field(ge=-90, le=90)]
    longitude: Annotated[Numeric, Field(ge=-180, le=180)]
    valid_at: AwareDatetime
    retrieved_at: AwareDatetime
    kind: Literal["model_current"] = "model_current"
    source: str = "open-meteo"
    temperature_c: Numeric | None = None
    apparent_temperature_c: Numeric | None = None
    humidity_percent: Annotated[Numeric, Field(ge=0, le=100)] | None = None
    wind_mps: Annotated[Numeric, Field(ge=0)] | None = None
    wind_direction_deg: Annotated[Numeric, Field(ge=0, le=360)] | None = None
    gust_mps: Annotated[Numeric, Field(ge=0)] | None = None
    pressure_hpa: Annotated[Numeric, Field(gt=0)] | None = None
    precipitation_mm: Annotated[Numeric, Field(ge=0)] | None = None
    cloud_percent: Annotated[Numeric, Field(ge=0, le=100)] | None = None
    condition_code: Annotated[int, Field(strict=True, ge=0, le=99)] | None = None
    interval_seconds: Annotated[int, Field(strict=True, ge=1, le=3600)] | None = None
    forecast_lead_seconds: None = None  # Forecast run initialization is not supplied.

    @field_validator("valid_at", "retrieved_at", mode="before")
    @classmethod
    def timestamp_input(cls, value):
        if isinstance(value, bool):
            raise ValueError("Invalid timestamp")
        return value

    @field_validator("valid_at", "retrieved_at")
    @classmethod
    def utc(cls, value):
        return value.astimezone(UTC)


class WeatherResponse(BaseModel):
    points: list[WeatherPoint] = Field(default_factory=list, max_length=9)
    demo: bool = False
    status: Literal["ready", "empty", "error", "unconfigured"] = "ready"
    error: str | None = None
    cache_expires_at: AwareDatetime | None = None
    units: dict[str, str] = Field(
        default_factory=lambda: {k: v[1] for k, v in VARIABLES.items()}
    )
    methodology: str = "Discrete model samples, no interpolation. Regional requests sample a two-degree region, clipped at poles and wrapped at the antimeridian. Model grid positions may differ. Circles mark samples, not area coverage."
    attribution: str = "Weather data by Open-Meteo.com · CC BY 4.0"


def sample_coordinates(query):
    offsets = (-1, 0, 1) if query.regional else (0,)
    return [
        (max(-90, min(90, query.latitude + y)), (query.longitude + x + 180) % 360 - 180)
        for y in offsets
        for x in offsets
    ]


def parse_response(payload, count, now):
    records = payload if isinstance(payload, list) else [payload]
    if len(records) != count:
        raise ProviderError("invalid_batch")
    points = []
    for record in records:
        current = record.get("current")
        if not current:
            continue
        units = record.get("current_units", {})
        values = {}
        for key, (variable, unit) in VARIABLES.items():
            value = current.get(variable)
            if value is not None and units.get(variable) != unit:
                raise ProviderError("unexpected_units")
            values[key] = value
        points.append(
            WeatherPoint(
                latitude=record["latitude"],
                longitude=record["longitude"],
                valid_at=current["time"],
                retrieved_at=now,
                interval_seconds=current.get("interval"),
                **values,
            )
        )
    return points


class WeatherService:
    def __init__(self, mode="off", scenario="normal", transport=None):
        if mode not in ("off", "demo", "live") or scenario not in (
            "normal",
            "empty",
            "stale",
            "error",
        ):
            raise ValueError("Invalid weather configuration")
        self.mode, self.scenario, self.transport = mode, scenario, transport
        self.lock = asyncio.Lock()
        self.cache = OrderedDict()
        self.next_request = 0.0
        self.day = ""
        self.used = 0

    async def query(self, query, *, cached_only=False):
        query = query.model_copy(
            update={
                "latitude": round(query.latitude, 1),
                "longitude": round(query.longitude, 1),
            }
        )
        key = (query.latitude, query.longitude, query.regional)
        async with self.lock:
            now = datetime.now(UTC)
            cached = self.cache.get(key)
            if cached and time.monotonic() < cached[0]:
                self.cache.move_to_end(key)
                return cached[1].model_copy(deep=True)
            if cached_only:
                return (
                    cached[1].model_copy(deep=True)
                    if cached
                    else WeatherResponse(
                        status="empty", error="No locally cached weather for this cell."
                    )
                )
            if self.mode == "off":
                return WeatherResponse(status="unconfigured")
            if self.mode == "demo":
                result = self.fixture(query)
            else:
                if time.monotonic() < self.next_request:
                    raise RefreshLimited
                if self.day != now.date().isoformat():
                    self.day, self.used = now.date().isoformat(), 0
                # Conservatively budget 2 calls per point (10 current variables).
                cost = len(sample_coordinates(query)) * 2
                if self.used + cost > 180:
                    raise RefreshLimited
                self.used += cost
                self.next_request = time.monotonic() + 60
                try:
                    points = await self.fetch(query, now)
                    result = WeatherResponse(
                        points=points, status="ready" if points else "empty"
                    )
                except Exception:
                    # No fallback and no provider exception URLs/messages.
                    result = WeatherResponse(
                        status="error",
                        error="Weather provider unavailable or invalid response. Retry after cooldown.",
                    )
            from datetime import timedelta

            ttl = 60 if result.status == "error" else 600
            result.cache_expires_at = now + timedelta(seconds=ttl)
            self.cache[key] = (time.monotonic() + ttl, result)
            while len(self.cache) > 32:
                self.cache.popitem(last=False)
            return result.model_copy(deep=True)

    async def fetch(self, query, now):
        coords = sample_coordinates(query)
        async with httpx.AsyncClient(
            timeout=8, follow_redirects=False, transport=self.transport
        ) as client:
            async with client.stream(
                "GET",
                "https://api.open-meteo.com/v1/forecast",
                params={
                    "latitude": ",".join(str(p[0]) for p in coords),
                    "longitude": ",".join(str(p[1]) for p in coords),
                    "current": ",".join(v[0] for v in VARIABLES.values()),
                    "wind_speed_unit": "ms",
                    "temperature_unit": "celsius",
                    "precipitation_unit": "mm",
                    "timeformat": "unixtime",
                    "timezone": "UTC",
                    "forecast_days": 1,
                },
            ) as response:
                if response.status_code == 429:
                    try:
                        delay = float(response.headers.get("Retry-After", "60"))
                        if not 60 <= delay <= 86400:
                            delay = 86400
                    except ValueError:
                        delay = 86400
                    self.next_request = time.monotonic() + delay
                if response.status_code != 200:
                    raise ProviderError("http_error")
                body = bytearray()
                async for chunk in response.aiter_bytes():
                    body.extend(chunk)
                    if len(body) > 100_000:
                        raise ProviderError("payload_limit")
        return parse_response(json.loads(body), len(coords), now)

    def fixture(self, query):
        if self.scenario == "error":
            return WeatherResponse(
                demo=True, status="error", error="DEMO synthetic provider failure"
            )
        if self.scenario == "empty":
            return WeatherResponse(demo=True, status="empty")
        stamp = "2026-01-01T00:00:00Z"
        points = [
            WeatherPoint(
                latitude=lat,
                longitude=lon,
                valid_at=stamp,
                retrieved_at=stamp,
                source="synthetic-demo",
                interval_seconds=900,
                temperature_c=8.0 + i,
                apparent_temperature_c=6.0 + i,
                humidity_percent=70.0,
                wind_mps=4.0,
                wind_direction_deg=225.0,
                gust_mps=7.0,
                pressure_hpa=980.0,
                precipitation_mm=0.0,
                cloud_percent=40.0,
                condition_code=2,
            )
            for i, (lat, lon) in enumerate(sample_coordinates(query))
        ]
        if self.scenario == "stale":
            for point in points:
                point.valid_at = datetime(2025, 1, 1, tzinfo=UTC)
        return WeatherResponse(points=points, demo=True)


def create_weather_service():
    mode = os.getenv("ATLAS_WEATHER_MODE", "off")
    if mode == "live" and os.getenv("ATLAS_WEATHER_NONCOMMERCIAL_CONFIRMED") != "true":
        raise ValueError(
            "Free Open-Meteo API requires explicit non-commercial confirmation"
        )
    return WeatherService(mode, os.getenv("ATLAS_WEATHER_DEMO_SCENARIO", "normal"))
