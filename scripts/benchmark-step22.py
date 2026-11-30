"""Synthetic local-only storage benchmark; never writes the user library."""

import json
import sys
import time
import statistics
from datetime import UTC, datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path.cwd() / "backend"))
from app.library.store import LibraryStore
from app.library.models import Identity, Investigation
from app.intelligence.adsblol import normalize_aircraft

target = Path(".tools/step22-performance.sqlite3")
if target.exists():
    target.unlink()
store = LibraryStore(target)
base = datetime.now(UTC) - timedelta(hours=3)
batches = []
for cycle in range(20):
    stamp = (base + timedelta(seconds=cycle * 240)).timestamp()
    objects = [
        normalize_aircraft(
            dict(
                hex=f"{i:06x}",
                lat=33 + (i % 20) * 0.05,
                lon=-97 + (i // 20) * 0.05,
                seen_pos=0,
                alt_geom=30000,
                gs=400,
                track=90,
                flight=f"QA{i:03}",
            ),
            stamp,
        ).model_copy(update={"source": "demo-fixture"})
        for i in range(1, 351)
    ]
    t = time.perf_counter()
    store.capture(objects, demo=True)
    batches.append((time.perf_counter() - t) * 1000)
records = store.history("demo", limit=2000)
for batch in range(3):
    identifier = store.name_list(f"QA synthetic watchlist {batch + 1}")
    for i in range(batch * 100 + 1, batch * 100 + 101):
        store.entry(
            identifier,
            Identity(category="aircraft", source="demo-fixture", object_id=f"{i:06x}"),
        )
    store.save_investigation(
        Investigation(
            title=f"QA synthetic investigation {batch + 1}",
            notes="Synthetic performance fixture",
            namespace="demo",
            record_ids=[
                r["record_id"] for r in records[batch * 100 : batch * 100 + 100]
            ],
            region=dict(south=31, north=35, west=-99, east=-95),
        )
    )


def measure(fn, count=50):
    values = []
    for _ in range(count):
        start = time.perf_counter()
        fn()
        values.append((time.perf_counter() - start) * 1000)
    ordered = sorted(values)
    return dict(
        medianMs=statistics.median(values),
        p95Ms=ordered[int((len(ordered) - 1) * 0.95)],
        maxMs=max(values),
        samples=len(values),
    )


result = {
    "synthetic": True,
    "aircraft": 350,
    "records": store.status()["records"],
    "bytes": store.status()["bytes"],
    "watchlists": 3,
    "watchEntries": 300,
    "investigations": 3,
    "captureBatchMs": {"median": statistics.median(batches), "max": max(batches)},
    "historyPage": measure(lambda: store.history("demo", limit=50)),
    "objectHistory": measure(
        lambda: store.history(
            "demo",
            category="aircraft",
            source="demo-fixture",
            object_id="000001",
            limit=100,
        )
    ),
    "watchlistsQuery": measure(store.lists, 20),
    "timeline2000": measure(lambda: store.history("demo", limit=2000), 10),
}
latest = store.history("demo", limit=350)
stamps = [r["object"]["observed_at"] for r in latest]
fixture = {
    "records": store.history("demo", limit=50),
    "history": dict(
        observations=latest,
        events=[],
        weather=None,
        sources=[],
        freshness=[],
        retrieved_at=datetime.now(UTC).isoformat(),
        start=min(stamps),
        end=max(stamps),
        demo=True,
        archive=True,
        truncated=False,
        catalog_note="Explicit synthetic performance fixture",
    ),
    "watchlists": store.lists(),
    "investigations": store.investigations(),
    "status": store.status(),
}
Path(".tools/step22-performance.json").write_text(json.dumps(result, indent=2))
Path(".tools/step22-performance-fixture.json").write_text(json.dumps(fixture))
print(json.dumps(result))
