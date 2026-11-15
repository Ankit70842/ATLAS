"""Local-only vessel observations and bounded, timestamped movement history."""

from datetime import UTC, datetime
from typing import Annotated
from urllib.parse import urlparse

from fastapi import APIRouter, HTTPException, Path, Request

from app.intelligence.maritime_history import create_maritime_service
from app.intelligence.models import Snapshot
from app.intelligence.service import RefreshLimited

router = APIRouter(prefix="/api/v1/intelligence/maritime", tags=["maritime"])
service = create_maritime_service()


def local_access(request):
    origin = request.headers.get("origin")
    if (
        not request.client
        or request.client.host not in ("127.0.0.1", "::1", "testclient")
        or request.headers.get("sec-fetch-site") == "cross-site"
        or (
            origin
            and urlparse(origin).hostname not in ("127.0.0.1", "localhost", "::1")
        )
    ):
        raise HTTPException(403, "Maritime data is restricted to local access.")


@router.get("/objects", response_model=Snapshot)
async def objects(request: Request):
    local_access(request)
    return service.snapshot()


@router.post("/refresh", response_model=Snapshot)
async def refresh(request: Request):
    local_access(request)
    try:
        return await service.refresh()
    except RefreshLimited as exc:
        raise HTTPException(429, "Maritime refresh cooldown active.") from exc


@router.get("/{mmsi}/trail")
async def trail(request: Request, mmsi: Annotated[str, Path(pattern=r"^[0-9]{9}$")]):
    local_access(request)
    if mmsi == "000000000":
        raise HTTPException(422, "Invalid MMSI.")
    points = service.history.trail(mmsi, service.clock())
    return dict(
        mmsi=mmsi,
        demo=bool(service.provider and service.provider.demo),
        source=service.provider.id if service.provider else "none",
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
