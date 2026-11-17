"""Loopback and same-site boundary shared by local data APIs."""

from urllib.parse import urlparse

from fastapi import HTTPException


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
        raise HTTPException(403, "Data is restricted to local access.")
