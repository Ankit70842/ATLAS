"""Small deterministic synthetic GeoJSON; never recorded real earthquakes."""

from datetime import timedelta

from app.intelligence.providers import ProviderError
from app.intelligence.seismic import DEMO_CLOCK, normalize_batch


def fixture_feature(
    identity,
    *,
    latitude=47.0,
    longitude=8.0,
    magnitude=5.2,
    depth=12.3,
    hours=2,
    **properties,
):
    occurred = DEMO_CLOCK - timedelta(hours=hours)
    return dict(
        type="Feature",
        id=identity,
        geometry=dict(type="Point", coordinates=[longitude, latitude, depth]),
        properties=dict(
            type="earthquake",
            mag=magnitude,
            magType="mw",
            place=f"DEMO synthetic {identity}",
            time=int(occurred.timestamp() * 1000),
            updated=int((occurred + timedelta(minutes=5)).timestamp() * 1000),
            status="automatic",
            tsunami=0,
            felt=12,
            sig=350,
            url=None,
        )
        | properties,
    )


def fixture_geojson(cycle=1):
    main = fixture_feature("demo-main")
    records = [
        main,
        fixture_feature(
            "demo-shallow",
            latitude=38.0,
            longitude=25.0,
            depth=-1.2,
            magnitude=2.3,
            magType="ml",
        ),
        fixture_feature(
            "demo-week", latitude=28.0, longitude=84.0, magnitude=4.5, hours=6 * 24
        ),
        fixture_feature(
            "demo-month", latitude=-33.0, longitude=-71.0, magnitude=6.4, hours=20 * 24
        ),
        fixture_feature(
            "demo-missing",
            latitude=0.0,
            longitude=0.0,
            magnitude=None,
            depth=None,
            magType=None,
            felt=None,
            sig=None,
            tsunami=None,
            place=None,
        ),
        fixture_feature(
            "demo-dateline", latitude=-20.0, longitude=-179.5, magnitude=4.0
        ),
        fixture_feature("demo-deleted"),
        dict(
            type="Feature",
            id="demo-deleted",
            geometry=None,
            properties=dict(
                status="deleted", updated=int(DEMO_CLOCK.timestamp() * 1000)
            ),
        ),
    ]
    if cycle == 1:
        records.append(
            fixture_feature(
                "demo-retired", latitude=45.0, longitude=12.0, magnitude=3.8
            )
        )
    else:
        revised = fixture_feature(
            "demo-main",
            magnitude=5.7,
            status="reviewed",
            updated=int(DEMO_CLOCK.timestamp() * 1000),
        )
        records.append(revised)
    records.extend(
        fixture_feature(
            f"demo-dense-{i:02}",
            latitude=37.9 + (i // 6) * 0.015,
            longitude=23.7 + (i % 6) * 0.015,
            magnitude=1.0 + i % 5 * 0.5,
            depth=float(i),
            hours=1 + i / 100,
            magType="ml",
        )
        for i in range(36)
    )
    return dict(
        type="FeatureCollection",
        metadata=dict(generated=int(DEMO_CLOCK.timestamp() * 1000)),
        features=records,
    )


class SeismicFixtureProvider:
    id = "synthetic-seismic"
    demo = True
    coverage = "DEMO synthetic earthquakes; fixed January 2026 occurrence clock. Not real events."

    def __init__(self, days, scenario="normal"):
        self.days, self.scenario, self.cycle = days, scenario, 0
        self.window_start = self.window_end = self.generated_at = None
        self.rejected, self.truncated = 0, False

    async def fetch(self):
        if self.scenario == "error":
            raise ProviderError("demo_provider_error")
        self.cycle += 1
        self.window_end = DEMO_CLOCK
        self.window_start = DEMO_CLOCK - timedelta(days=self.days)
        payload = fixture_geojson(self.cycle)
        if self.scenario == "empty":
            payload["features"] = []
        if self.scenario == "stale":
            payload["metadata"]["generated"] -= 3600_000
        events, self.rejected, self.generated_at, self.truncated = normalize_batch(
            payload, self.id
        )
        return [
            e for e in events if self.window_start <= e.occurred_at <= self.window_end
        ]
