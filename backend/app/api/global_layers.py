from typing import Literal

from fastapi import APIRouter, Query, Request

from app.global_layers.service import HazardService, catalog, reference
from app.intelligence.data_modes import mode
from app.local_access import local_access

router = APIRouter(prefix="/api/v1/global", tags=["global reference layers"])
hazards = HazardService()


@router.get("/catalog/{kind}")
def reference_catalog(
    request: Request,
    kind: Literal["airports", "ports"],
    latitude: float = Query(47, ge=-90, le=90, allow_inf_nan=False),
    longitude: float = Query(8, ge=-180, le=180, allow_inf_nan=False),
    span: float = Query(10, ge=1, le=30, allow_inf_nan=False),
):
    local_access(request)
    return reference(kind, latitude, longitude, span)


@router.get("/cameras")
def public_cameras(request: Request):
    local_access(request)
    data = catalog()
    return {
        "items": data["cameras"],
        "retrieved_at": data["retrieved_at"],
        "status": "official viewer directory; availability not monitored",
    }


@router.get("/hazards")
async def natural_events(request: Request):
    local_access(request)
    # No implicit network access for unmarked callers.
    return await hazards.snapshot(mode(request) or "offline")


@router.get("/index")
def exploration_index(request: Request):
    """Local-only reference index. Never invokes a live provider."""
    local_access(request)
    data = catalog()
    return {
        "items": data["airports"] + data["ports"] + data.get("located_cameras", []),
        "cameras": data["cameras"] + data.get("camera_directories", []),
        "places": data.get("places", []),
        "retrieved_at": data["retrieved_at"],
        "provenance": data["provenance"],
    }
