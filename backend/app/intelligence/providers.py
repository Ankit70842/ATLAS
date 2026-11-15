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
    coverage = "Synthetic aircraft near Switzerland; not actual traffic"

    async def fetch(self) -> list[IntelligenceObject | dict]:
        weather = [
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
        return weather + [
            {
                "id": f"demo-{index}",
                "category": "aircraft",
                "name": callsign or "Demo unknown callsign",
                "latitude": lat,
                "longitude": lon,
                "altitude": altitude,
                "heading": heading,
                "speed": speed,
                "observed_at": "2026-01-01T00:00:00Z",
                "source": self.id,
                "aircraft": {
                    "icao24": f"00000{index}",
                    "callsign": callsign,
                    "origin_country": "Switzerland",
                    "on_ground": ground,
                    "geometric_altitude_m": altitude,
                    "vertical_rate_mps": 0.0 if ground else 2.5,
                },
                "metadata": {"demonstration": True},
            }
            for index, (
                callsign,
                lat,
                lon,
                altitude,
                heading,
                speed,
                ground,
            ) in enumerate(
                [
                    ("DEMO101", 47.4, 8.5, 10000.0, 90.0, 230.0, False),
                    ("DEMO202", 46.5, 7.5, 5500.0, 220.0, 170.0, False),
                    ("DEMO303", 47.45, 8.56, 430.0, 0.0, 0.0, True),
                    (None, 46.2, 6.2, None, None, None, None),
                ],
                start=1,
            )
        ]
