"""Optional OpenCage testing adapter; credentials stay on the server."""

import asyncio
import json
import math
import os
import time
from collections import OrderedDict
from datetime import UTC, datetime
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from fastapi import APIRouter, HTTPException, Query

router = APIRouter()
_lock = asyncio.Lock()
_cache: OrderedDict[str, tuple[float, list[dict]]] = OrderedDict()
_last_request = 0.0
_quota_day = ""
_quota_count = 0


def _request(query: str, key: str) -> list[dict]:
    url = "https://api.opencagedata.com/geocode/v1/json?" + urlencode(
        {"q": query, "key": key, "limit": 8, "no_annotations": 1}
    )
    request = Request(url, headers={"User-Agent": "ATLAS development geocoder"})
    with urlopen(request, timeout=8) as response:
        body = response.read(2_000_001)
        if len(body) > 2_000_000:
            raise ValueError("Geocoding response too large")
        payload = json.loads(body)
    if not isinstance(payload, dict) or not isinstance(payload.get("results"), list):
        raise ValueError("Invalid geocoding response")
    results = []
    for item in payload["results"]:
        if not isinstance(item, dict) or not isinstance(item.get("geometry"), dict):
            continue
        geometry = item.get("geometry", {})
        lat, lon = geometry.get("lat"), geometry.get("lng")
        name = item.get("formatted")
        if (
            isinstance(name, str)
            and 0 < len(name) <= 300
            and type(lat) in (int, float)
            and type(lon) in (int, float)
            and math.isfinite(lat)
            and math.isfinite(lon)
            and -90 <= lat <= 90
            and -180 <= lon <= 180
        ):
            results.append({"name": name, "latitude": lat, "longitude": lon})
    return results


@router.get("/geocode")
async def geocode(q: str = Query(min_length=2, max_length=200)):
    global _last_request, _quota_count, _quota_day
    query = q.strip()
    if len(query) < 2:
        raise HTTPException(422, "Enter at least two characters.")
    key = os.environ.get("OPENCAGE_API_KEY", "").strip()
    if not key:
        raise HTTPException(
            503, "Place search is not configured. Coordinate search remains available."
        )
    async with _lock:
        now = time.monotonic()
        cache_key = query.casefold()
        cached = _cache.get(cache_key)
        if cached and now - cached[0] < 3600:
            _cache.move_to_end(cache_key)
            return {
                "results": cached[1],
                "attribution": "© OpenStreetMap contributors, OpenCage",
            }
        day = datetime.now(UTC).date().isoformat()
        if day != _quota_day:
            _quota_day, _quota_count = day, 0
        if _quota_count >= 2500:
            raise HTTPException(
                429, "Daily development quota reached. Try again after 00:00 UTC."
            )
        await asyncio.sleep(max(0, 1.05 - (time.monotonic() - _last_request)))
        _last_request = time.monotonic()
        _quota_count += 1
        try:
            results = await asyncio.wait_for(
                asyncio.to_thread(_request, query, key), timeout=10
            )
        except HTTPError as exc:
            if exc.code in (402, 429):
                raise HTTPException(
                    429, "Geocoding rate limit reached. Try again later."
                ) from exc
            if exc.code in (401, 403):
                raise HTTPException(
                    503, "Geocoding credentials were rejected."
                ) from exc
            raise HTTPException(502, "Geocoding provider is unavailable.") from exc
        except (TimeoutError, URLError, ValueError, OSError) as exc:
            raise HTTPException(
                502, "Geocoding provider is unavailable or timed out."
            ) from exc
        _cache[cache_key] = (time.monotonic(), results)
        if len(_cache) > 128:
            _cache.popitem(last=False)
        return {
            "results": results,
            "attribution": "© OpenStreetMap contributors, OpenCage",
        }
