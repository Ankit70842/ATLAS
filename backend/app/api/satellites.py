"""Read-only local propagation never triggers orbital-data downloads."""

from datetime import UTC, datetime, timedelta
from typing import Annotated
from urllib.parse import urlparse

from fastapi import APIRouter, HTTPException, Path, Request
from starlette.concurrency import run_in_threadpool

from app.intelligence.data_modes import allow_refresh, resolve
from app.intelligence.models import Snapshot
from app.intelligence.satellites import create_satellite_service
from app.intelligence.service import RefreshLimited

router = APIRouter(prefix="/api/v1/intelligence/satellites", tags=["satellites"])
service = create_satellite_service()


@router.get("/{norad_id}/orbit")
async def orbit(
    request: Request, norad_id: Annotated[str, Path(pattern=r"^[1-9][0-9]{0,8}$")]
):
    selected = resolve(request, "satellites", service)
    if not selected.provider:
        raise HTTPException(404, "Satellite source unavailable.")
    try:
        result = await run_in_threadpool(
            selected.provider.orbit, norad_id, datetime.now(UTC)
        )
    except ValueError:
        result = None
    if not result or len(result["points"]) < 2:
        raise HTTPException(404, "Orbital prediction unavailable.")
    return result


@router.get("/objects", response_model=Snapshot)
async def objects(request: Request):
    selected = resolve(request, "satellites", service)
    result = selected.snapshot()
    provider = selected.provider
    if provider:
        result.objects = await run_in_threadpool(provider.positions, datetime.now(UTC))
        result.total = len(result.objects)
        if request.headers.get("x-atlas-data-mode") != "offline":
            from app.library.store import library

            await run_in_threadpool(
                library().capture, result.objects, provider.demo, provider.elements
            )
        result.source.rejected_records = (
            provider.rejected + len(provider.elements) - len(result.objects)
        )
        if provider.loaded_at and not provider.demo:
            result.last_success_at = provider.loaded_at
            result.expires_at = provider.loaded_at + timedelta(hours=2)
            result.stale = (
                datetime.now(UTC) - provider.loaded_at
            ).total_seconds() > 7200
            if result.source.status == "not_refreshed":
                result.source.status = "ready"
        if provider.halted:
            result.source.status = "error"
            result.source.error = "provider_halted_review_required"
        result.stale = result.stale or result.source.status == "error"
    return result


@router.post("/refresh", response_model=Snapshot)
async def refresh(request: Request):
    allow_refresh(request)
    selected = resolve(request, "satellites", service)
    # Same localhost/cross-site restriction as the existing live intelligence route.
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
        raise HTTPException(403, "Orbital refresh is restricted to local access.")
    try:
        await selected.refresh()
    except RefreshLimited as exc:
        if request.headers.get("x-atlas-data-mode"):
            return await objects(request)
        raise HTTPException(429, "Refresh cooldown active.") from exc
    return await objects(request)


@router.get("/{norad_id}/track")
async def track(
    request: Request, norad_id: Annotated[str, Path(pattern=r"^[1-9][0-9]{0,8}$")]
):
    selected = resolve(request, "satellites", service)
    if not selected.provider:
        raise HTTPException(404, "Satellite source unavailable.")
    result = await run_in_threadpool(
        selected.provider.track, norad_id, datetime.now(UTC)
    )
    if not result or len(result["points"]) < 2:
        raise HTTPException(404, "Prediction unavailable for these elements.")
    return result
