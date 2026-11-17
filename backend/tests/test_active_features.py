"""The shipped application must not activate the retained optional AIS modules."""

import os
import subprocess
import sys

from fastapi.testclient import TestClient

from app.main import app


def test_maritime_routes_are_not_registered():
    with TestClient(app) as client:
        for suffix, method in (
            ("objects", "get"),
            ("refresh", "post"),
            ("stop", "post"),
            ("999000001/trail", "get"),
        ):
            assert (
                getattr(client, method)(
                    f"/api/v1/intelligence/maritime/{suffix}"
                ).status_code
                == 404
            )
        assert not any(
            "maritime" in path for path in client.get("/openapi.json").json()["paths"]
        )
        assert client.get("/health").json() == {"status": "ok"}


def test_saved_ais_environment_cannot_activate_providers_or_demo_history():
    # A fresh interpreter also catches accidental transitive startup imports.
    script = """
import asyncio, sys
from app.main import app
from app.intelligence.data_modes import pool
from app.api.timeline import demo_history
for mode in ('live', 'demo'):
    assert set(pool(mode)) == {'aircraft', 'satellites', 'weather', 'seismic'}
history = asyncio.run(demo_history())
assert history.observations
assert all(v.object.category == 'aircraft' for v in history.observations)
assert not any(name.startswith(('app.api.maritime', 'app.intelligence.maritime', 'app.intelligence.optional_maritime', 'app.intelligence.aisstream')) for name in sys.modules)
"""
    result = subprocess.run(
        [sys.executable, "-c", script],
        env=dict(
            os.environ,
            ATLAS_AISSTREAM_API_KEY="ignored-test-key",
            ATLAS_MARITIME_MODE="aishub",
        ),
        capture_output=True,
        text=True,
        timeout=20,
    )
    assert result.returncode == 0, result.stderr
