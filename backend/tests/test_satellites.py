import asyncio
import json
import math
from datetime import UTC, datetime, timedelta
from unittest.mock import patch

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api import satellites as api
from app.intelligence.orbits import Elements, geodetic, julian, propagate
from app.intelligence.providers import ProviderError
from app.intelligence.satellites import DEMO_PATH, SatelliteProvider, SatelliteSettings
from app.intelligence.service import IngestionService, Settings
from app.main import app


def record(**changes):
    row = json.loads(DEMO_PATH.read_text(encoding="utf-8-sig"))[0]
    return row | changes


@pytest.mark.parametrize(
    "changes",
    [
        {"MEAN_MOTION": float("nan")},
        {"ECCENTRICITY": 1.0},
        {"INCLINATION": -1.0},
        {"NORAD_CAT_ID": 0},
        {"REF_FRAME": "GCRF"},
        {"TIME_SYSTEM": "TAI"},
        {"EPOCH": "bad"},
        {"OBJECT_NAME": " "},
        {"BSTAR": True},
        {"RA_OF_ASC_NODE": 360.0},
    ],
)
def test_reject_invalid(changes):
    with pytest.raises(ValidationError):
        Elements.model_validate(record(**changes))


def test_omm_vallado_reference():
    # Vallado SGP4 verification case 00005, t=0 (tcppver.out), km / km/s.
    e = Elements.model_validate(
        record(
            EPOCH="2000-06-27T18:50:19.733568",
            MEAN_MOTION=10.82419157,
            ECCENTRICITY=0.1859667,
            INCLINATION=34.2682,
            RA_OF_ASC_NODE=348.7242,
            ARG_OF_PERICENTER=331.7664,
            MEAN_ANOMALY=19.3264,
            BSTAR=0.000028098,
            MEAN_MOTION_DOT=0.00000023,
        )
    )
    error, r, v = e.satellite().sgp4(*julian(e.EPOCH))
    assert error == 0
    assert r == pytest.approx((7022.46529266, -1400.08296755, 0.03995155), abs=2e-5)
    assert v == pytest.approx((1.893841015, 6.405893759, 4.534807250), abs=2e-8)
    obj = propagate(e, e.satellite(), e.EPOCH + timedelta(seconds=60), "celestrak")
    assert obj.satellite.element_age_seconds == 60
    assert obj.satellite.propagated_at != obj.satellite.element_epoch
    assert obj.altitude > 0


def test_coordinate_rotation_and_ellipsoid():
    # J2000 GMST = 280.460618375 degrees; analytically constructed WGS84 point.
    theta = math.radians(280.460618375)
    a, e2, lat, height = 6378.137, 0.0066943799901413165, math.pi / 4, 500
    n = a / math.sqrt(1 - e2 / 2)
    x, z = (n + height) * math.cos(lat), (n * (1 - e2) + height) * math.sin(lat)
    actual = geodetic((x * math.cos(theta), x * math.sin(theta), z), 2451545.0)
    assert actual == pytest.approx((45, 0, 500), abs=1e-7)
    assert geodetic((0, 0, 6356.752314245 + 100), 2451545)[::2] == pytest.approx(
        (90, 100), abs=1e-6
    )


def test_times_ids_expiry_failures():
    e = Elements.model_validate(record(NORAD_CAT_ID=999999999))
    sat = e.satellite()
    obj = propagate(e, sat, e.EPOCH, "celestrak")
    assert obj.id == "norad-999999999"
    assert e.EPOCH.tzinfo == UTC
    assert julian(e.EPOCH) == julian(e.EPOCH.astimezone(UTC))
    with pytest.raises(ValueError):
        julian(datetime(2020, 1, 1))
    with pytest.raises(ValueError):
        propagate(e, sat, e.EPOCH + timedelta(days=15), "celestrak")
    with pytest.raises(ValueError):
        propagate(e, sat, e.EPOCH - timedelta(days=1), "celestrak")

    class Broken:
        def sgp4(self, *args):
            return 6, (0, 0, 0), (0, 0, 0)

    with pytest.raises(ValueError):
        propagate(e, Broken(), e.EPOCH, "celestrak")
    obj = propagate(e, sat, e.EPOCH + timedelta(days=4), "celestrak")
    assert obj.satellite.element_stale


def test_cache_partial_dedupe_restart_and_no_position_network(tmp_path):
    async def run():
        calls = []
        current = record(EPOCH=datetime.now(UTC).isoformat())

        def handler(request):
            calls.append(request)
            return httpx.Response(200, json=[current, current, {"broken": True}])

        real = httpx.AsyncClient
        with patch(
            "app.intelligence.satellites.httpx.AsyncClient",
            side_effect=lambda **kw: real(transport=httpx.MockTransport(handler), **kw),
        ):
            p = SatelliteProvider(
                SatelliteSettings(mode="celestrak"), tmp_path / "cache.json"
            )
            assert len(await p.fetch()) == 1
            assert p.rejected == 1
            await p.fetch()
            q = SatelliteProvider(p.settings, p.cache_path)
            await q.fetch()
            q.positions(datetime.now(UTC))
            assert len(calls) == 1
            assert calls[0].url.params["GROUP"] == "STATIONS"
            assert q.loaded_at is not None

    asyncio.run(run())


@pytest.mark.parametrize("status", [301, 403, 429, 503])
def test_non200_halts_persistently(status, tmp_path):
    async def run():
        calls = []

        def handler(request):
            calls.append(request)
            return httpx.Response(status)

        real = httpx.AsyncClient
        with patch(
            "app.intelligence.satellites.httpx.AsyncClient",
            side_effect=lambda **kw: real(transport=httpx.MockTransport(handler), **kw),
        ):
            p = SatelliteProvider(
                SatelliteSettings(mode="celestrak"), tmp_path / "cache.json"
            )
            for provider in (p, p):
                with pytest.raises(ProviderError):
                    await provider.fetch()
            q = SatelliteProvider(p.settings, p.cache_path)
            q.next_attempt = 0
            with pytest.raises(ProviderError):
                await q.fetch()
            assert len(calls) == 1

    asyncio.run(run())


def test_api_demo_track_and_local_security(monkeypatch, tmp_path):
    p = SatelliteProvider(SatelliteSettings(mode="demo"), tmp_path / "none")
    monkeypatch.setattr(api, "service", IngestionService(Settings(), p))
    with TestClient(app) as client:
        result = client.get("/api/v1/intelligence/satellites/objects").json()
        assert result["source"]["demo"] is True
        assert result["objects"][0]["satellite"]["position_kind"] == "SGP4 prediction"
        track = client.get("/api/v1/intelligence/satellites/5/track").json()
        assert len(track["points"]) == 91
        assert track["predicted"]
        assert all(abs(p["longitude"]) <= 180 for p in track["points"])
        assert client.get("/api/v1/intelligence/satellites/0/track").status_code == 422
        assert client.get("/api/v1/intelligence/satellites/99/track").status_code == 404
        assert (
            client.post(
                "/api/v1/intelligence/satellites/refresh",
                headers={"Origin": "https://evil.example"},
            ).status_code
            == 403
        )
        assert client.post("/api/v1/intelligence/satellites/refresh").status_code == 200


def test_catalog_bound_and_bad_cache(tmp_path):
    p = SatelliteProvider(SatelliteSettings(mode="demo", limit=10))
    p._parse([record(NORAD_CAT_ID=i) for i in range(1, 501)])
    assert len(p.positions(datetime.now(UTC))) == 10
    with pytest.raises(ProviderError):
        p._parse([{}])
    path = tmp_path / "cache.json"
    path.write_text("broken")
    assert SatelliteProvider(SatelliteSettings(mode="celestrak"), path).halted
