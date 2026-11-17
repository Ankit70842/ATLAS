"""Dormant AIS configuration retained for future work, never imported by ATLAS startup.

Mounting the legacy router and explicitly calling this resolver would be required
for activation. Existing AIS environment variables alone cannot activate it.
"""

import os
from functools import lru_cache

from app.intelligence.data_modes import mode
from app.intelligence.maritime_demo import MaritimeFixtureProvider
from app.intelligence.maritime_history import MaritimeService, create_maritime_service
from app.intelligence.service import Settings
from app.local_access import local_access

_streams = []


@lru_cache(maxsize=2)
def pool(selected):
    if selected == "demo":
        return MaritimeService(Settings(max_objects=500), MaritimeFixtureProvider())
    maritime = create_maritime_service()
    if maritime.provider and maritime.provider.demo:
        maritime = MaritimeService(Settings(max_objects=500))
    key = os.getenv("ATLAS_AISSTREAM_API_KEY", "").strip()
    if key:
        from app.intelligence.aisstream import AISStreamProvider

        provider = AISStreamProvider(key)
        _streams.append(provider)
        maritime = MaritimeService(
            Settings(interval=30, ttl=90, timeout=15, retries=0), provider
        )
    return maritime


def resolve(request, family, legacy):
    selected = mode(request)
    if selected is None:
        return legacy
    local_access(request)
    return pool("demo" if selected == "demo" else "live")


async def close_streams():
    for provider in _streams:
        await provider.close()
