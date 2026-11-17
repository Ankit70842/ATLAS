"""Local library API. All reads are bounded; no operation requests provider data."""

from datetime import UTC, datetime
from typing import Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import JSONResponse
from pydantic import ValidationError
from starlette.concurrency import run_in_threadpool

from app.library import store
from app.library.models import Identity, Investigation, Named, Retention
from app.local_access import local_access


def boundary(request: Request):
    local_access(request)
    origin = request.headers.get("origin")
    if (
        urlsplit(str(request.base_url)).hostname
        not in {"127.0.0.1", "localhost", "::1"}
        or request.headers.get("x-atlas-library") != "1"
        or request.headers.get("sec-fetch-site") not in (None, "same-origin")
        or (origin and origin != str(request.base_url).rstrip("/"))
        or (request.method != "GET" and not origin)
    ):
        raise HTTPException(403, "Same-origin local library access required.")


router = APIRouter(
    prefix="/api/v1/library", tags=["local library"], dependencies=[Depends(boundary)]
)


async def body(request, model):
    raw = bytearray()
    async for chunk in request.stream():
        raw.extend(chunk)
        if len(raw) > 65536:
            raise HTTPException(413, "Library input exceeds 64 KiB.")
    try:
        return model.model_validate_json(raw)
    except (ValueError, ValidationError):
        raise HTTPException(
            422,
            "Invalid library input. Check field lengths, identities and region bounds.",
        ) from None


async def call(method, *args, **kwargs):
    try:
        result = await run_in_threadpool(method, *args, **kwargs)
    except store.LibraryError as exc:
        conflict = any(t in str(exc) for t in ("changed", "Maximum", "no longer"))
        raise HTTPException(409 if conflict else 503, str(exc)) from None
    return JSONResponse(
        result, headers={"Cache-Control": "no-store", "Pragma": "no-cache"}
    )


@router.get("/status")
async def status():
    return await call(store.library().status)


@router.put("/retention")
async def retention(request: Request):
    value = await body(request, Retention)
    return await call(store.library().retention, value.hours)


@router.delete("/history")
async def clear():
    from app.api.intelligence import service
    from app.intelligence.data_modes import pool

    service.aircraft_history.records.clear()
    for mode in ("live", "demo"):
        pool(mode)["aircraft"].aircraft_history.records.clear()
    return await call(store.library().clear)


@router.get("/records")
async def records(
    namespace: Literal["live", "demo"] = "live",
    category: Literal["aircraft", "satellite"] | None = None,
    source: str | None = Query(None, max_length=40),
    object_id: str | None = Query(None, max_length=16),
    before: int | None = Query(None, ge=1),
    limit: int = Query(50, ge=1, le=100),
):
    return await call(
        store.library().history, namespace, category, source, object_id, before, limit
    )


@router.get("/history")
async def history(
    namespace: Literal["live", "demo"] = "live",
    category: Literal["aircraft", "satellite"] | None = None,
    source: str | None = Query(None, max_length=40),
    object_id: str | None = Query(None, max_length=16),
    investigation_id: str | None = Query(None, max_length=36),
    before: int | None = Query(None, ge=1),
):
    def load():
        saved = (
            next(
                (
                    i
                    for i in store.library().investigations()
                    if i["id"] == investigation_id
                ),
                None,
            )
            if investigation_id
            else None
        )
        if investigation_id and saved is None:
            raise store.LibraryError("Investigation no longer exists.")
        records = store.library().history(
            saved.get("namespace", "live") if saved else namespace,
            category,
            source,
            object_id,
            limit=2001,
            before=before,
            record_ids=saved["record_ids"] if saved else None,
        )
        # References never pin data beyond retention. Expired/deleted samples stay missing.
        truncated = len(records) > 2000
        size, bounded = 0, []
        import json

        for record in records[:2000]:
            size += len(json.dumps(record).encode("utf-8"))
            if size > 4 * 1024 * 1024:
                truncated = True
                break
            bounded.append(record)
        records = bounded
        stamps = [r["object"]["observed_at"] for r in records]
        return dict(
            observations=records,
            events=[],
            weather=None,
            sources=[],
            freshness=[],
            retrieved_at=datetime.now(UTC).isoformat(),
            start=min(stamps) if stamps else None,
            end=max(stamps) if stamps else None,
            demo=(saved.get("namespace", "live") if saved else namespace) == "demo",
            archive=True,
            truncated=truncated,
            catalog_note="Saved local history. Gaps are unavailable. Satellite positions are previously generated predictions, not observed telemetry.",
        )

    return await call(load)


@router.get("/elements")
async def elements(object_id: str = Query(pattern=r"^[1-9][0-9]{0,8}$")):
    def load():
        with store.library().connect() as db:
            store.library().prune(db)
            import json

            return [
                dict(
                    epoch=r["epoch"],
                    ingested_at=r["ingested_at"],
                    source=r["source"],
                    gp=json.loads(r["payload"]),
                )
                for r in db.execute(
                    "SELECT * FROM elements WHERE object_id=? ORDER BY epoch DESC LIMIT 20",
                    (object_id,),
                )
            ]

    return await call(load)


@router.get("/watchlists")
async def lists():
    return await call(store.library().lists)


@router.post("/watchlists")
async def create_list(request: Request):
    value = await body(request, Named)
    return await call(store.library().name_list, value.title)


@router.put("/watchlists/{identity}")
async def name_list(identity: str, request: Request):
    value = await body(request, Named)
    return await call(store.library().name_list, value.title, identity)


@router.delete("/watchlists/{identity}")
async def delete_list(identity: str):
    return await call(store.library().delete, "watchlists", identity)


@router.post("/watchlists/{identity}/entries")
async def add_entry(identity: str, request: Request):
    value = await body(request, Identity)
    return await call(store.library().entry, identity, value)


@router.delete("/watchlists/{identity}/entries")
async def remove_entry(identity: str, request: Request):
    value = await body(request, Identity)
    return await call(store.library().entry, identity, value, True)


@router.get("/investigations")
async def investigations():
    return await call(store.library().investigations)


@router.post("/investigations")
async def create_investigation(request: Request):
    value = await body(request, Investigation)
    return await call(store.library().save_investigation, value)


@router.put("/investigations/{identity}")
async def update_investigation(identity: str, request: Request):
    value = await body(request, Investigation)
    return await call(store.library().save_investigation, value, identity)


@router.delete("/investigations/{identity}")
async def delete_investigation(identity: str):
    return await call(store.library().delete, "investigations", identity)
