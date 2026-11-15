"""Local-only bounded weather queries; upstream cache cannot be bypassed."""

import asyncio

from fastapi import APIRouter, HTTPException, Request

from app.api.maritime import local_access
from app.intelligence.service import RefreshLimited
from app.intelligence.weather import (
    WeatherQuery,
    WeatherResponse,
    create_weather_service,
)

router = APIRouter(prefix="/api/v1/intelligence/weather", tags=["weather"])
service = create_weather_service()


@router.post("/query", response_model=WeatherResponse)
async def query_weather(request: Request, query: WeatherQuery):
    local_access(request)
    try:
        async with asyncio.timeout(12):
            return await service.query(query)
    except RefreshLimited as exc:
        raise HTTPException(
            429, "Weather cooldown/quota active; reuse cached locations or wait."
        ) from exc
    except TimeoutError as exc:
        raise HTTPException(504, "Weather request timed out.") from exc
