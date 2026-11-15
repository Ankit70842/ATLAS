from fastapi import APIRouter, HTTPException, Query

from app.intelligence.models import Category, ErrorResponse, Snapshot, SourcesResponse
from app.intelligence.service import RefreshLimited, create_service

router = APIRouter(prefix="/api/v1/intelligence", tags=["intelligence"])
service = create_service()


@router.get("/objects", response_model=Snapshot)
async def objects(
    category: Category | None = None, limit: int = Query(100, ge=1, le=1000)
):
    snapshot = service.snapshot()
    filtered = [
        obj for obj in snapshot.objects if category is None or obj.category == category
    ]
    snapshot.total = len(filtered)
    snapshot.objects = filtered[:limit]
    return snapshot


@router.get("/sources", response_model=SourcesResponse)
async def sources():
    return SourcesResponse(sources=[service.snapshot().source])


@router.post(
    "/refresh", response_model=Snapshot, responses={429: {"model": ErrorResponse}}
)
async def refresh():
    # Only the server-configured, bounded provider can be invoked. No URL/body input.
    try:
        return await service.refresh()
    except RefreshLimited as exc:
        raise HTTPException(429, "Refresh cooldown active.") from exc
