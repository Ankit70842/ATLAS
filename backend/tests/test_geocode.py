from unittest.mock import patch
from urllib.error import HTTPError

import pytest
from fastapi.testclient import TestClient

from app.api import geocode
from app.main import app


def test_unconfigured_provider(monkeypatch):
    monkeypatch.delenv("OPENCAGE_API_KEY", raising=False)
    with TestClient(app) as client:
        response = client.get("/geocode", params={"q": "Pune"})
    assert response.status_code == 503
    assert "not configured" in response.json()["detail"]


def test_provider_results_cached_and_key_is_not_returned(monkeypatch):
    monkeypatch.setenv("OPENCAGE_API_KEY", "test-key")
    geocode._cache.clear()
    geocode._last_request = 0
    with patch.object(
        geocode,
        "_request",
        return_value=[{"name": "Pune", "latitude": 18.5, "longitude": 73.8}],
    ) as provider:
        with TestClient(app) as client:
            first = client.get("/geocode", params={"q": "Pune"})
            second = client.get("/geocode", params={"q": "Pune"})
    assert first.status_code == second.status_code == 200
    assert first.json()["results"][0]["name"] == "Pune"
    assert "test-key" not in first.text
    assert provider.call_count == 1


def test_provider_rate_limit_is_reported(monkeypatch):
    monkeypatch.setenv("OPENCAGE_API_KEY", "test-key")
    geocode._cache.clear()
    geocode._last_request = 0
    error = HTTPError("https://example.test", 429, "limited", {}, None)
    with patch.object(geocode, "_request", side_effect=error):
        with TestClient(app) as client:
            response = client.get("/geocode", params={"q": "Tokyo"})
    assert response.status_code == 429


@pytest.mark.parametrize(
    ("error", "status"),
    [
        (HTTPError("https://example.test", 403, "rejected", {}, None), 503),
        (HTTPError("https://example.test", 402, "quota", {}, None), 429),
        (HTTPError("https://example.test", 500, "error", {}, None), 502),
        (TimeoutError(), 502),
        (ValueError("invalid response"), 502),
    ],
)
def test_provider_failures_are_sanitized(monkeypatch, error, status):
    monkeypatch.setenv("OPENCAGE_API_KEY", "test-key")
    geocode._cache.clear()
    geocode._last_request = 0
    with patch.object(geocode, "_request", side_effect=error):
        with TestClient(app) as client:
            response = client.get("/geocode", params={"q": "Tokyo"})
    assert response.status_code == status
    assert "test-key" not in response.text


def test_invalid_query_is_rejected_without_provider(monkeypatch):
    monkeypatch.setenv("OPENCAGE_API_KEY", "test-key")
    with patch.object(geocode, "_request") as provider, TestClient(app) as client:
        assert client.get("/geocode", params={"q": " "}).status_code == 422
        provider.assert_not_called()
