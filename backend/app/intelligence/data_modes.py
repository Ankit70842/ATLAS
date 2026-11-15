"""Separate demo/live caches, selected per local request; never mutate process config."""

import os
from functools import lru_cache

from fastapi import HTTPException


def mode(request):
    value = request.headers.get("x-atlas-data-mode")
    if value not in (None, "live", "demo", "offline"):
        raise HTTPException(422, "Choose Live, Demo or Offline data.")
    return value


@lru_cache(maxsize=2)
def pool(selected):
    from app.intelligence.adsblol import RegionalAircraftProvider
    from app.intelligence.maritime_demo import MaritimeFixtureProvider
    from app.intelligence.maritime_history import (
        MaritimeService,
        create_maritime_service,
    )
    from app.intelligence.providers import FixtureProvider
    from app.intelligence.satellites import SatelliteProvider, SatelliteSettings
    from app.intelligence.seismic import RequestGuard, SeismicService, USGSProvider
    from app.intelligence.seismic_demo import SeismicFixtureProvider
    from app.intelligence.service import IngestionService, Settings, create_service
    from app.intelligence.weather import WeatherService

    demo = selected == "demo"
    if demo:
        aircraft = IngestionService(Settings(), FixtureProvider())
        maritime = MaritimeService(Settings(max_objects=500), MaritimeFixtureProvider())
    else:
        configured = create_service()
        primary = (
            configured.provider
            if configured.provider and configured.provider.id == "opensky"
            else None
        )
        aircraft = IngestionService(
            Settings(interval=180, ttl=180, timeout=30, retries=0),
            RegionalAircraftProvider(primary),
        )
        maritime = create_maritime_service()
        if maritime.provider and maritime.provider.demo:
            maritime = MaritimeService(Settings(max_objects=500))
        key = os.getenv("ATLAS_AISSTREAM_API_KEY", "").strip()
        if key:
            from app.intelligence.aisstream import AISStreamProvider

            provider = AISStreamProvider(key)
            _streams.append(provider)
            maritime = MaritimeService(
                Settings(interval=30, ttl=90, timeout=15, retries=0), provider
            )
    guard = RequestGuard()
    return {
        "aircraft": aircraft,
        "satellites": IngestionService(
            Settings(ttl=3600, interval=10, timeout=15, retries=0, max_objects=100),
            SatelliteProvider(SatelliteSettings(mode="demo" if demo else "celestrak")),
        ),
        "seismic": {
            days: SeismicService(
                days,
                SeismicFixtureProvider(days, "normal")
                if demo
                else USGSProvider(days, guard),
            )
            for days in (1, 7, 30)
        },
        "maritime": maritime,
        "weather": WeatherService(
            "demo"
            if demo
            else "live"
            if os.getenv("ATLAS_WEATHER_NONCOMMERCIAL_CONFIRMED") == "true"
            else "off"
        ),
    }


def resolve(request, family, legacy):
    selected = mode(request)
    if selected is None:
        return legacy
    from app.api.maritime import local_access

    local_access(request)
    return pool("demo" if selected == "demo" else "live")[family]


def allow_refresh(request):
    if mode(request) == "offline":
        raise HTTPException(409, "Offline mode uses retained local data only.")


def regional_focus(request, service):
    """Validate a camera focus, then quantize/cap it to a four-degree cell."""
    if mode(request) != "live" or not hasattr(service.provider, "bbox"):
        return
    import math

    from app.intelligence.aviation import BoundingBox

    try:
        lat = float(request.headers.get("x-atlas-latitude", "47"))
        lon = float(request.headers.get("x-atlas-longitude", "8"))
        if (
            not math.isfinite(lat)
            or not math.isfinite(lon)
            or abs(lat) > 90
            or abs(lon) > 180
        ):
            raise ValueError
    except ValueError as exc:
        raise HTTPException(422, "Invalid camera focus.") from exc
    lat, lon = max(-88, min(88, round(lat))), round(lon)
    bbox = BoundingBox(
        south=lat - 2,
        north=lat + 2,
        west=(lon - 2 + 180) % 360 - 180,
        east=(lon + 2 + 180) % 360 - 180,
    )
    # Never change provider inputs underneath an in-flight ingestion cycle.
    if not service._lock.locked():
        service.provider.bbox = bbox


async def close_streams():
    # lru_cache has only two pools, but closing must not construct unused pools.
    for provider in _streams:
        await provider.close()


_streams = []
