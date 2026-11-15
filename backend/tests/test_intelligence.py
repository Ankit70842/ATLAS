import asyncio
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api import intelligence as api
from app.intelligence.models import IntelligenceObject
from app.intelligence.providers import FixtureProvider, ProviderError
from app.intelligence.service import IngestionService, RefreshLimited, Settings
from app.main import app


def record(**changes):
    return dict(
        id="test",
        category="weather",
        name="Test",
        latitude=1.0,
        longitude=180.0,
        observed_at="2026-01-01T02:00:00+02:00",
        source="demo-fixture",
        **changes,
    )


@pytest.mark.parametrize(
    "field,value",
    [
        ("latitude", 91),
        ("longitude", 181),
        ("latitude", float("nan")),
        ("speed", -1),
        ("heading", 360),
        ("altitude", float("inf")),
        ("observed_at", "2026-01-01"),
        ("observed_at", "garbage"),
        ("latitude", True),
        ("name", "  "),
    ],
)
def test_invalid(field, value):
    data = record()
    data[field] = value
    with pytest.raises(ValidationError):
        IntelligenceObject.model_validate(data)


def test_normalized():
    obj = IntelligenceObject.model_validate(record())
    assert obj.longitude == -180
    assert obj.observed_at == datetime(2026, 1, 1, tzinfo=UTC)


class Batch(FixtureProvider):
    def __init__(self, records):
        self.records = records
        self.calls = 0

    async def fetch(self):
        self.calls += 1
        await asyncio.sleep(0)
        return self.records


def test_ingestion():
    async def run():
        newer = record()
        newer["observed_at"] = "2026-01-02T00:00:00Z"
        provider = Batch([record(), newer, {"broken": True}])
        service = IngestionService(Settings(), provider)
        first, second = await asyncio.gather(service.refresh(), service.refresh())
        assert provider.calls == 1
        assert first == second
        assert first.total == 1
        assert first.source.rejected_records == 1
        assert first.objects[0].observed_at.day == 2
        with pytest.raises(RefreshLimited):
            await service.refresh()
        service._expires = 0
        assert service.snapshot().stale
        service._next_request = 0
        provider.records = []
        assert (await service.refresh()).objects == []
        assert not service.snapshot().stale

    asyncio.run(run())


def test_failure_preserves_snapshot_and_empty_differs():
    class Failure(FixtureProvider):
        async def fetch(self):
            raise ProviderError("authentication", transient=True)

    async def run():
        service = IngestionService(Settings(), FixtureProvider())
        await service.refresh()
        service._next_request = 0
        service.provider = Failure()
        result = await service.refresh()
        assert result.stale and result.total == 5
        assert result.source.error == "authentication"

    asyncio.run(run())


def test_timeout_retry_cancellation():
    class Slow(FixtureProvider):
        calls = 0

        async def fetch(self):
            self.calls += 1
            await asyncio.sleep(10)
            return []

    async def run():
        provider = Slow()
        service = IngestionService(Settings(timeout=0.01), provider)
        assert (await service.refresh()).source.error == "timeout"
        assert provider.calls == 2
        service._next_request = 0
        task = asyncio.create_task(service.refresh())
        await asyncio.sleep(0)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
        assert not service._lock.locked()

    asyncio.run(run())


def test_api(monkeypatch):
    monkeypatch.setattr(api, "service", IngestionService(Settings(), FixtureProvider()))
    with TestClient(app) as client:
        assert client.get("/health").json() == {"status": "ok"}
        assert client.post("/api/v1/intelligence/refresh").json()["source"]["demo"]
        assert client.post("/api/v1/intelligence/refresh").status_code == 429
        assert (
            client.get("/api/v1/intelligence/objects?category=aircraft").json()["total"]
            == 4
        )
        assert client.get("/api/v1/intelligence/objects?limit=0").status_code == 422
        assert (
            client.get("/api/v1/intelligence/objects?category=bad").status_code == 422
        )
        assert client.get("/api/v1/intelligence/sources").json()["sources"][0]["demo"]


def test_default_and_settings():
    assert IngestionService(Settings()).snapshot().source.status == "unconfigured"
    for value in (0, float("nan"), 3601):
        with pytest.raises(ValidationError):
            Settings(ttl=value)


def test_transient_retry_and_retry_after():
    class Transient(FixtureProvider):
        calls = 0

        async def fetch(self):
            self.calls += 1
            if self.calls == 1:
                raise ProviderError("unavailable", transient=True)
            return []

    class Cooldown(FixtureProvider):
        calls = 0

        async def fetch(self):
            self.calls += 1
            raise ProviderError("rate_limited", transient=True, retry_after=120)

    async def run():
        provider = Transient()
        service = IngestionService(Settings(), provider)
        assert (await service.refresh()).source.status == "ready"
        assert provider.calls == 2
        provider = Cooldown()
        service = IngestionService(Settings(), provider)
        assert (await service.refresh()).source.error == "rate_limited"
        assert provider.calls == 1
        with pytest.raises(RefreshLimited):
            await service.refresh()

    asyncio.run(run())


def test_invalid_batch_preserves_previous_and_bounded_payload():
    async def run():
        provider = Batch([record()])
        service = IngestionService(Settings(max_objects=1), provider)
        await service.refresh()
        for records in ([{}], [record(), record()]):
            service._next_request = 0
            provider.records = records
            snapshot = await service.refresh()
            assert snapshot.source.status == "error"
            assert snapshot.total == 1 and snapshot.stale

    asyncio.run(run())
