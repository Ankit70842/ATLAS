"""Small async adapter boundary; adapters must bound payloads and isolate parsing."""

from typing import Protocol

from app.intelligence.models import IntelligenceObject


class ProviderError(Exception):
    def __init__(self, code: str, *, transient: bool = False, retry_after: float = 0):
        self.code = code
        self.transient = transient
        self.retry_after = retry_after
        super().__init__(code)


class Provider(Protocol):
    id: str
    demo: bool

    async def fetch(self) -> list[IntelligenceObject | dict]: ...


class FixtureProvider:
    id = "demo-fixture"
    demo = True

    async def fetch(self) -> list[IntelligenceObject | dict]:
        return [
            {
                "id": "demo-weather-1",
                "category": "weather",
                "name": "Demonstration weather object (synthetic)",
                "latitude": 0.0,
                "longitude": 0.0,
                "observed_at": "2026-01-01T00:00:00Z",
                "source": self.id,
                "metadata": {"demonstration": True},
            }
        ]
