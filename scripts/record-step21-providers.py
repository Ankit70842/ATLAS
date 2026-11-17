import json
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path.cwd() / "backend"))
os.environ["ATLAS_LOCAL_DEVELOPMENT"] = "true"
import httpx
import uvicorn

original = httpx.AsyncClient.send


async def send(self, request, **kwargs):
    response = await original(self, request, **kwargs)
    if request.url.host == "api.adsb.lol" and request.url.path.startswith("/v2/lat/"):
        content = await response.aread()
        target = Path(".tools/step21-real")
        target.mkdir(exist_ok=True)
        (target / f"{time.time_ns()}.json").write_text(
            json.dumps(
                {
                    "url": str(request.url),
                    "status": response.status_code,
                    "retryAfter": response.headers.get("Retry-After"),
                    "payload": json.loads(content),
                },
                indent=2,
            )
        )
    return response


httpx.AsyncClient.send = send
uvicorn.run("app.main:app", host="127.0.0.1", port=8002)
