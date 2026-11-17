"""Dormant AIS router. Deliberately not registered by the ATLAS application."""

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Request

from app.intelligence.data_modes import allow_refresh, regional_focus
from app.intelligence.maritime_history import create_maritime_service
from app.intelligence.models import Snapshot
from app.intelligence.optional_maritime import close_streams, resolve
from app.intelligence.service import RefreshLimited
from app.local_access import local_access

router = APIRouter(prefix="/api/v1/intelligence/maritime", tags=["maritime"])
service = create_maritime_service()


@router.post("/stop")
async def stop(request: Request):
    local_access(request)
    await close_streams()
    return {"stopped": True}


@router.get("/objects", response_model=Snapshot)
async def objects(request: Request):
    local_access(request)
    result = resolve(request, "maritime", service).snapshot()
    if (
        request.headers.get("x-atlas-data-mode") == "live"
        and result.source.status == "unconfigured"
    ):
        result.source.error = (
            "API key required: configure ATLAS_AISSTREAM_API_KEY or AISHub."
        )
    return result


@router.post("/refresh", response_model=Snapshot)
async def refresh(request: Request):
    local_access(request)
    allow_refresh(request)
    try:
        selected = resolve(request, "maritime", service)
        regional_focus(request, selected)
        return await selected.refresh()
    except RefreshLimited as exc:
        if request.headers.get("x-atlas-data-mode"):
            return selected.snapshot()
        raise HTTPException(429, "Maritime refresh cooldown active.") from exc


@router.get("/{mmsi}/trail")
async def trail(request: Request, mmsi: Annotated[str, Path(pattern=r"^[0-9]{9}$")]):
    local_access(request)
    if mmsi == "000000000":
        raise HTTPException(422, "Invalid MMSI.")
    selected = resolve(request, "maritime", service)
    points = selected.history.trail(mmsi, selected.clock())
    return dict(
        mmsi=mmsi,
        demo=bool(selected.provider and selected.provider.demo),
        source=selected.provider.id if selected.provider else "none",
        generated_at=datetime.now(UTC),
        points=[
            dict(
                latitude=obj.latitude,
                longitude=obj.longitude,
                observed_at=obj.observed_at,
            )
            for obj in points
        ],
    )
