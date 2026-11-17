"""Same-origin loopback credential operations; no token-read API or tile proxy."""

import asyncio
import json
from urllib.parse import urlsplit

import httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse

from app.local_ion import CredentialError, default_store, validate_token

router = APIRouter(prefix="/api/v1/local/ion", include_in_schema=False)
budget = asyncio.Semaphore(2)


def boundary(request: Request) -> str:
    origin = request.headers.get("origin", "")
    host = urlsplit(str(request.base_url)).hostname
    if (
        host not in {"127.0.0.1", "localhost", "::1"}
        or origin != str(request.base_url).rstrip("/")
        or request.headers.get("sec-fetch-site") != "same-origin"
        or request.headers.get("x-atlas-local-config") != "1"
    ):
        raise HTTPException(403, "Local same-origin ATLAS access is required.")
    return origin


def response(value: dict) -> JSONResponse:
    return JSONResponse(
        value, headers={"Cache-Control": "no-store", "Pragma": "no-cache"}
    )


@router.post("/status")
def status(request: Request):
    boundary(request)
    try:
        token, revision = default_store().load()
        return response(
            {"configured": bool(token.get_secret_value()), "revision": revision}
        )
    except CredentialError:
        raise HTTPException(
            503, "Windows protected ion configuration is unavailable."
        ) from None


@router.put("/credential")
async def save(request: Request):
    boundary(request)
    # Parse a bounded body ourselves: validation responses must never echo tokens.
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > 8192:
            raise HTTPException(413, "Configuration request is too large.")
        body.extend(chunk)
    try:
        value = json.loads(body)
        if not isinstance(value, dict) or set(value) != {"token"}:
            raise ValueError
        token = validate_token(value["token"])
    except (ValueError, TypeError, CredentialError):
        raise HTTPException(400, "Enter a public read-only ion token.") from None
    try:
        revision = default_store().save(token)
        return response({"configured": True, "revision": revision})
    except CredentialError:
        raise HTTPException(
            503, "Windows protected ion configuration could not be saved."
        ) from None


@router.delete("/credential")
def remove(request: Request):
    boundary(request)
    try:
        default_store().save(None)
        return response({"configured": False, "revision": ""})
    except CredentialError:
        raise HTTPException(
            503, "Windows protected ion configuration could not be removed."
        ) from None


@router.post("/endpoint/{asset_id}")
async def endpoint(asset_id: int, request: Request):
    origin = boundary(request)
    if asset_id not in (1, 2):
        raise HTTPException(404, "Unsupported ion asset.")
    try:
        secret, _ = default_store().load()
    except CredentialError:
        raise HTTPException(
            503, "Windows protected ion configuration is unavailable."
        ) from None
    token = secret.get_secret_value()
    if not token:
        raise HTTPException(409, "Configure a public read-only ion token in Settings.")
    try:
        async with (
            budget,
            httpx.AsyncClient(
                timeout=10, follow_redirects=False, trust_env=False
            ) as client,
        ):
            async with client.stream(
                "GET",
                f"https://api.cesium.com/v1/assets/{asset_id}/endpoint",
                headers={
                    "Authorization": f"Bearer {token}",
                    "Origin": origin,
                    "Referer": origin + "/",
                },
            ) as upstream:
                if upstream.status_code != 200:
                    code = upstream.status_code
                    raise HTTPException(
                        code if code in (401, 403, 429) else 503,
                        "Cesium ion access is unavailable; check entitlement, origins and usage.",
                    )
                data = bytearray()
                async for chunk in upstream.aiter_bytes():
                    if len(data) + len(chunk) > 524288:
                        raise ValueError
                    data.extend(chunk)
        value = json.loads(data)
        credits = value.get("attributions", [])
        if not isinstance(credits, list) or any(
            not isinstance(c, dict) or not isinstance(c.get("html"), str)
            for c in credits
        ):
            raise ValueError
        result = {"type": value["type"], "attributions": credits}
        if asset_id == 2:
            options = value["options"]
            if value.get("externalType") != "BING" or value["type"] != "IMAGERY":
                raise ValueError
            if not isinstance(options.get("key"), str):
                raise ValueError
            if urlsplit(options["url"]).hostname != "dev.virtualearth.net":
                raise ValueError
            result.update(
                externalType="BING",
                options={
                    k: options[k]
                    for k in ("url", "key", "mapStyle", "culture")
                    if k in options
                },
            )
            if urlsplit(options["url"]).scheme != "https":
                raise ValueError
        else:
            if (
                value["type"] != "TERRAIN"
                or urlsplit(value["url"]).scheme != "https"
                or urlsplit(value["url"]).hostname != "assets.ion.cesium.com"
                or not isinstance(value.get("accessToken"), str)
            ):
                raise ValueError
            result.update(url=value["url"], accessToken=value["accessToken"])
        # Fail closed even if an upstream unexpectedly reflects the original key.
        if token in json.dumps(result):
            raise ValueError
        return response(result)
    except HTTPException:
        raise
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        raise HTTPException(502, "Cesium ion metadata is unavailable.") from None
