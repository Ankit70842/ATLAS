import asyncio
from datetime import UTC, datetime
from unittest.mock import patch

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api import weather as api
from app.intelligence.providers import ProviderError
from app.intelligence.service import RefreshLimited
from app.intelligence.weather import (
    VARIABLES,
    WeatherPoint,
    WeatherQuery,
    WeatherService,
    create_weather_service,
    parse_response,
    sample_coordinates,
)
from app.main import app

NOW = datetime(2026, 11, 15, tzinfo=UTC)


def payload():
    return dict(
        latitude=47.0,
        longitude=8.0,
        current_units={v[0]: v[1] for v in VARIABLES.values()},
        current=dict(
            time=int(NOW.timestamp()),
            temperature_2m=12.5,
            apparent_temperature=11.0,
            relative_humidity_2m=75.0,
            wind_speed_10m=4.0,
            wind_direction_10m=220.0,
            wind_gusts_10m=8.0,
            surface_pressure=980.0,
            precipitation=None,
            cloud_cover=30.0,
            weather_code=2,
        ),
    )


@pytest.mark.parametrize(
    "field,value",
    [
        ("latitude", float("nan")),
        ("longitude", 181.0),
        ("latitude", True),
        ("temperature_c", float("inf")),
        ("humidity_percent", 101.0),
        ("wind_mps", -1.0),
        ("condition_code", True),
    ],
)
def test_validation(field, value):
    values = dict(latitude=47.0, longitude=8.0, valid_at=NOW, retrieved_at=NOW)
    with pytest.raises(ValidationError):
        WeatherPoint(**(values | {field: value}))


def test_units_utc_and_missing():
    point = parse_response(payload(), 1, NOW)[0]
    assert (
        point.valid_at == NOW and point.wind_mps == 4 and point.precipitation_mm is None
    )
    assert point.kind == "model_current" and point.forecast_lead_seconds is None
    point = point.model_copy(update={})
    point = WeatherPoint(
        **(point.model_dump() | {"valid_at": "2026-11-15T05:30:00+05:30"})
    )
    assert point.valid_at == NOW
    bad = payload()
    bad["current_units"]["wind_speed_10m"] = "km/h"
    with pytest.raises(ProviderError):
        parse_response(bad, 1, NOW)
    assert parse_response({"current": None}, 1, NOW) == []
    with pytest.raises(ProviderError):
        parse_response([], 1, NOW)
    with pytest.raises(ValidationError):
        WeatherPoint(
            latitude=0.0, longitude=0.0, valid_at="2026-01-01", retrieved_at=NOW
        )


def test_bounds_wrap_and_poles():
    query = WeatherQuery(latitude=89.5, longitude=179.5, regional=True)
    coords = sample_coordinates(query)
    assert len(coords) == 9 and all(
        -90 <= lat <= 90 and -180 <= lon <= 180 for lat, lon in coords
    )
    assert any(lon < 0 for _, lon in coords)
    assert len(sample_coordinates(WeatherQuery(latitude=0.0, longitude=0.0))) == 1
    with pytest.raises(ValidationError):
        WeatherQuery(latitude=91.0, longitude=0.0)


def test_mocked_adapter_cache_coalescing_and_cooldown():
    calls = []

    async def handler(request):
        calls.append(request)
        assert request.url.host == "api.open-meteo.com"
        assert request.url.params["wind_speed_unit"] == "ms"
        return httpx.Response(200, json=payload())

    async def run():
        service = WeatherService("live", transport=httpx.MockTransport(handler))
        query = WeatherQuery(latitude=47.0, longitude=8.0)
        a, b = await asyncio.gather(service.query(query), service.query(query))
        assert a.points == b.points and len(calls) == 1
        a.points.clear()
        assert len((await service.query(query)).points) == 1
        with pytest.raises(RefreshLimited):
            await service.query(WeatherQuery(latitude=48.0, longitude=8.0))
        service.cache.clear()
        service.next_request = 0
        service.used = 180
        with pytest.raises(RefreshLimited):
            await service.query(query)

    asyncio.run(run())


@pytest.mark.parametrize("status", [429, 500, 302])
def test_failures_do_not_fallback_or_retry(status):
    calls = []

    def handler(request):
        calls.append(request)
        return httpx.Response(status, headers={"Retry-After": "3600"})

    async def run():
        service = WeatherService("live", transport=httpx.MockTransport(handler))
        result = await service.query(WeatherQuery(latitude=47.0, longitude=8.0))
        assert result.status == "error" and result.points == [] and not result.demo
        assert len(calls) == 1
        assert (
            await service.query(WeatherQuery(latitude=47.0, longitude=8.0))
        ).status == "error"
        with pytest.raises(RefreshLimited):
            await service.query(WeatherQuery(latitude=0.0, longitude=0.0))

    asyncio.run(run())


@pytest.mark.parametrize(
    "scenario,status",
    [("normal", "ready"), ("empty", "empty"), ("stale", "ready"), ("error", "error")],
)
def test_demo_and_api(scenario, status):
    service = WeatherService("demo", scenario)
    with patch.object(api, "service", service), TestClient(app) as client:
        response = client.post(
            "/api/v1/intelligence/weather/query",
            json=dict(latitude=47.0, longitude=179.5, regional=True),
        )
        assert response.status_code == 200
        body = response.json()
        assert body["demo"] and body["status"] == status
        if status == "ready":
            assert (
                len(body["points"]) == 9 and body["points"][4]["temperature_c"] == 12.0
            )
            assert "no interpolation" in body["methodology"]
        assert (
            client.post(
                "/api/v1/intelligence/weather/query",
                json=dict(latitude=999, longitude=0),
            ).status_code
            == 422
        )
        assert (
            client.post(
                "/api/v1/intelligence/weather/query",
                headers={"Origin": "https://evil.example"},
                json=dict(latitude=0, longitude=0),
            ).status_code
            == 403
        )


def test_configuration(monkeypatch):
    monkeypatch.setenv("ATLAS_WEATHER_MODE", "live")
    monkeypatch.delenv("ATLAS_WEATHER_NONCOMMERCIAL_CONFIRMED", raising=False)
    with pytest.raises(ValueError):
        create_weather_service()
    monkeypatch.setenv("ATLAS_WEATHER_NONCOMMERCIAL_CONFIRMED", "true")
    assert create_weather_service().mode == "live"
    with pytest.raises(ValueError):
        WeatherService("typo")
    assert (
        asyncio.run(
            WeatherService().query(WeatherQuery(latitude=0.0, longitude=0.0))
        ).status
        == "unconfigured"
    )


def test_expiry_eviction_and_partial_batch():
    service = WeatherService("demo")
    query = WeatherQuery(latitude=47.0, longitude=8.0)

    async def run():
        await service.query(query)
        service.cache[(47.0, 8.0, False)] = (0, service.fixture(query))
        result = await service.query(query)
        assert result.cache_expires_at is not None
        for index in range(40):
            await service.query(WeatherQuery(latitude=float(index), longitude=0.0))
        assert len(service.cache) == 32

    asyncio.run(run())
    record = payload()
    record["current"]["interval"] = 900
    points = parse_response([record, {"current": None}], 2, NOW)
    assert len(points) == 1 and points[0].interval_seconds == 900
    assert points[0].temperature_c == 12.5


@pytest.mark.parametrize(
    "kind", ["timeout", "malformed", "oversized", "invalid_values"]
)
def test_bounded_bad_payloads(kind):
    def handler(request):
        if kind == "timeout":
            raise httpx.ReadTimeout("private upstream details")
        if kind == "malformed":
            return httpx.Response(200, content=b"{bad")
        if kind == "oversized":
            return httpx.Response(200, content=b" " * 100001)
        record = payload()
        record["current"]["temperature_2m"] = "unsupported"
        return httpx.Response(200, json=record)

    result = asyncio.run(
        WeatherService("live", transport=httpx.MockTransport(handler)).query(
            WeatherQuery(latitude=0.0, longitude=0.0)
        )
    )
    assert result.status == "error" and not result.demo and not result.points
    assert "private" not in result.model_dump_json()


def test_route_cooldown():
    service = WeatherService(
        "live",
        transport=httpx.MockTransport(
            lambda request: httpx.Response(200, json=payload())
        ),
    )
    with patch.object(api, "service", service), TestClient(app) as client:
        assert (
            client.post(
                "/api/v1/intelligence/weather/query",
                json={"latitude": 47, "longitude": 8},
            ).status_code
            == 200
        )
        assert (
            client.post(
                "/api/v1/intelligence/weather/query",
                json={"latitude": 48, "longitude": 8},
            ).status_code
            == 429
        )
