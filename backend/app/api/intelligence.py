from urllib.parse import urlparse

from fastapi import APIRouter, HTTPException, Query, Request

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
async def refresh(request: Request):
    if service.provider and not service.provider.demo:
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
            raise HTTPException(403, "Live refresh is restricted to local access.")
    # Only the server-configured, bounded provider can be invoked. No URL/body input.
    try:
        return await service.refresh()
    except RefreshLimited as exc:
        raise HTTPException(429, "Refresh cooldown active.") from exc
