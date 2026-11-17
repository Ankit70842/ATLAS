from datetime import UTC, datetime
from urllib.parse import urlparse

from fastapi import APIRouter, HTTPException, Query, Request

from app.intelligence.data_modes import allow_refresh, regional_focus, resolve
from app.intelligence.models import Category, ErrorResponse, Snapshot, SourcesResponse
from app.intelligence.service import RefreshLimited, create_service

router = APIRouter(prefix="/api/v1/intelligence", tags=["intelligence"])
service = create_service()


@router.get("/aircraft/{source}/{icao24}/trail")
async def trail(request: Request, source: str, icao24: str):
    import re

    if not re.fullmatch(r"[a-zA-Z0-9-]{1,40}", source) or not re.fullmatch(
        r"[0-9a-fA-F]{6}", icao24
    ):
        raise HTTPException(400, "Invalid aircraft identity.")
    selected = resolve(request, "aircraft", service)
    snapshot = selected.snapshot()
    selected.aircraft_history.prune(
        max(
            (obj.observed_at for obj in snapshot.objects if obj.aircraft),
            default=datetime.now(UTC),
        )
        if snapshot.source.demo
        else datetime.now(UTC)
    )
    rows = sorted(
        (
            v.object
            for v in selected.aircraft_history.records.values()
            if v.object.source == source
            and v.object.aircraft.icao24.lower() == icao24.lower()
        ),
        key=lambda o: o.observed_at,
    )
    from app.intelligence.models import IntelligenceObject
    from app.library.store import LibraryError, library

    try:
        archived = await __import__("asyncio").to_thread(
            library().history,
            "demo" if snapshot.source.demo else "live",
            "aircraft",
            source,
            icao24.lower(),
            limit=60,
        )
        unique = {o.observed_at: o for o in rows}
        for record in archived:
            obj = IntelligenceObject.model_validate(record["object"])
            unique.setdefault(obj.observed_at, obj)
        rows = sorted(unique.values(), key=lambda o: o.observed_at)
    except LibraryError:
        pass
    return {
        "kind": "synthetic" if snapshot.source.demo else "observed",
        "points": [o.model_dump(mode="json") for o in rows[-60:]],
    }


@router.get("/objects", response_model=Snapshot)
async def objects(
    request: Request,
    category: Category | None = None,
    limit: int = Query(100, ge=1, le=1000),
):
    selected = resolve(request, "aircraft", service)
    bbox = regional_focus(request, selected)
    snapshot = (
        selected.region_snapshot(bbox) if bbox is not None else selected.snapshot()
    )
    filtered = [
        obj for obj in snapshot.objects if category is None or obj.category == category
    ]
    snapshot.total = len(filtered)
    snapshot.objects = filtered[:limit]
    return snapshot


@router.get("/sources", response_model=SourcesResponse)
async def sources(request: Request):
    return SourcesResponse(
        sources=[resolve(request, "aircraft", service).snapshot().source]
    )


@router.post(
    "/refresh", response_model=Snapshot, responses={429: {"model": ErrorResponse}}
)
async def refresh(request: Request):
    allow_refresh(request)
    selected = resolve(request, "aircraft", service)
    bbox = regional_focus(request, selected)
    if selected.provider and not selected.provider.demo:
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
        return (
            await selected.refresh_region(bbox)
            if bbox is not None
            else await selected.refresh()
        )
    except RefreshLimited as exc:
        if request.headers.get("x-atlas-data-mode"):
            return selected.snapshot()
        raise HTTPException(429, "Refresh cooldown active.") from exc
