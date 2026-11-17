"""Production assets for the loopback-only Windows local preview."""

from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.staticfiles import StaticFiles


def configure_preview(app: FastAPI, directory: Path) -> None:
    root = directory.resolve(strict=True)
    if not (root / "index.html").is_file():
        raise ValueError("Frontend build is missing index.html; rebuild the release.")
    app.add_middleware(
        TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "[::1]"]
    )

    @app.middleware("http")
    async def local_boundary(request: Request, call_next):
        origin = request.headers.get("origin")
        if origin and origin != str(request.base_url).rstrip("/"):
            return JSONResponse({"detail": "Cross-origin requests are disabled."}, 403)
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Cache-Control"] = (
            "no-store"
            if request.url.path.startswith("/api/v1/local/ion/")
            else (
                "public, max-age=31536000, immutable"
                if request.url.path.startswith("/assets/")
                and response.status_code == 200
                else "no-cache"
            )
        )
        return response

    # Match the development proxy aliases without intercepting /api/v1.
    from app.api.geocode import geocode
    from app.api.health import health

    app.add_api_route("/api/health", health)
    app.add_api_route("/api/geocode", geocode)

    @app.get("/api/preview", include_in_schema=False)
    def preview_identity():
        return {"application": "ATLAS", "version": "0.2.0", "preview": True}

    for name in ("assets", "cesium"):
        app.mount(f"/{name}", StaticFiles(directory=root / name), name=name)

    @app.get("/{path:path}", include_in_schema=False)
    def frontend(path: str):
        candidate = (root / path).resolve()
        if (
            not candidate.is_relative_to(root)
            or any(part.startswith(".") for part in Path(path).parts)
            or path.startswith(("api/", "health/"))
        ):
            return JSONResponse({"detail": "Not found"}, 404)
        if candidate.is_file():
            return FileResponse(candidate)
        if Path(path).suffix:
            return JSONResponse({"detail": "Not found"}, 404)
        return FileResponse(root / "index.html")
