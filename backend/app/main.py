from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api.geocode import router as geocode_router
from app.api.health import router as health_router
from app.api.intelligence import router as intelligence_router
from app.api.local_ion import router as local_ion_router
from app.api.maritime import router as maritime_router
from app.api.satellites import router as satellite_router
from app.api.seismic import router as seismic_router
from app.api.timeline import router as timeline_router
from app.api.weather import router as weather_router


@asynccontextmanager
async def lifespan(app):
    yield
    from app.intelligence.data_modes import close_streams

    await close_streams()


app = FastAPI(title="ATLAS API", version="0.2.0", lifespan=lifespan)
app.include_router(health_router)
app.include_router(geocode_router)
app.include_router(intelligence_router)
app.include_router(local_ion_router)


app.include_router(satellite_router)
app.include_router(maritime_router)


app.include_router(weather_router)

app.include_router(seismic_router)


app.include_router(timeline_router)
