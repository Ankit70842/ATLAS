from fastapi import APIRouter, Request

from app.api.global_layers import hazards
from app.events.model import normalize_hazards
from app.events.service import EventService
from app.intelligence.data_modes import mode
from app.local_access import local_access

router = APIRouter(prefix="/api/v1/events", tags=["reported world events"])
events = EventService()


async def response(request, refresh=False):
    local_access(request)
    selected = mode(request) or "offline"
    snapshot = await events.snapshot(selected, refresh)
    if selected != "demo":
        # Read the SAME hazard cache, never cause another NASA request.
        cached = await hazards.snapshot("offline")
        snapshot["items"] = snapshot["items"] + normalize_hazards(
            cached["items"], cached["last_success_at"]
        )
        snapshot["providers"]["NASA EONET (shared cache)"] = {
            "last_success_at": cached["last_success_at"],
            "stale": True,
            "error": "Cache only; enable Natural hazards to retrieve NASA metadata.",
            "retry_after_seconds": 0,
        }
    return snapshot


@router.get("")
async def read_events(request: Request):
    return await response(request)


@router.post("/refresh")
async def refresh_events(request: Request):
    return await response(request, True)
