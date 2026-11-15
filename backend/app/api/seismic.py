"""Reads use the shared snapshots; only explicit refresh can contact USGS."""

from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Request

from app.api.maritime import local_access
from app.intelligence.data_modes import allow_refresh, resolve
from app.intelligence.models import ErrorResponse, SourcesResponse
from app.intelligence.seismic import (
    SeismicFilters,
    SeismicSnapshot,
    create_seismic_services,
    filtered_snapshot,
)
from app.intelligence.service import RefreshLimited

router = APIRouter(prefix="/api/v1/seismic", tags=["seismic"])
services = create_seismic_services()


def window_service(days, request):
    selected = resolve(request, "seismic", services)
    if days not in selected:
        raise HTTPException(422, "Choose 1, 7 or 30 days.")
    return selected[days]


@router.get("/events", response_model=SeismicSnapshot)
async def events(request: Request, filters: Annotated[SeismicFilters, Query()]):
    return filtered_snapshot(window_service(filters.days, request), filters)


@router.get("/sources", response_model=SourcesResponse)
async def sources(request: Request, days: Annotated[int, Query(ge=1, le=30)] = 1):
    return SourcesResponse(sources=[window_service(days, request).snapshot().source])


@router.post(
    "/refresh",
    response_model=SeismicSnapshot,
    responses={429: {"model": ErrorResponse}},
)
async def refresh(request: Request, days: Annotated[int, Query(ge=1, le=30)] = 1):
    local_access(request)
    allow_refresh(request)
    try:
        return await window_service(days, request).refresh()
    except RefreshLimited as exc:
        if request.headers.get("x-atlas-data-mode"):
            return window_service(days, request).snapshot()
        raise HTTPException(429, "Seismic refresh cooldown active.") from exc
