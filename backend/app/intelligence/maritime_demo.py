"""Deterministic synthetic AIS observations, never a fallback for a live provider."""

import math
from datetime import UTC, datetime, timedelta

from app.intelligence.models import IntelligenceObject, MaritimeDetails

DEMO_AS_OF = datetime(2026, 1, 1, 12, tzinfo=UTC)


class MaritimeFixtureProvider:
    id = "demo-maritime"
    demo = True
    coverage = (
        "DEMO synthetic vessels near Rotterdam plus antimeridian trail; not real AIS"
    )

    async def fetch(self):
        records = []
        for index, (name, lat, lon, speed, cog, heading, kind, status) in enumerate(
            [
                ("DEMO Cargo", 51.93, 4.2, 6.0, 80.0, 85.0, 70, 0),
                ("DEMO Tanker", 51.95, 4.3, 0.0, 360.0, 210.0, 80, 1),
                ("DEMO Passenger", 51.99, 4.12, 12.0, 150.0, 150.0, 60, 0),
                ("DEMO Fishing", 51.9, 4.08, 3.0, 270.0, None, 30, 7),
                ("DEMO Unspecified", 51.88, 4.28, None, None, None, None, None),
                ("DEMO Dateline", 0.0, -179.99, 5.0, 90.0, 90.0, 70, 0),
            ],
            start=1,
        ):
            # All nine-digit identities are synthetic; no claim about registry allocation.
            identity = f"99900000{index}"
            for minute in (12, 9, 6, 3, 0):
                # Synthetic past samples approximate the reported SOG/course locally.
                # Keep positions held at observation time in the actual vessel layer.
                distance = (speed or 0) * minute * 60
                angle = math.radians(cog or 0)
                latitude = lat - distance * math.cos(angle) / 111195
                longitude = (
                    lon
                    - distance
                    * math.sin(angle)
                    / (111195 * math.cos(math.radians(lat)))
                    + 180
                ) % 360 - 180
                records.append(
                    IntelligenceObject(
                        id=identity,
                        category="maritime",
                        name=name,
                        latitude=latitude,
                        longitude=longitude,
                        altitude=0.0,
                        speed=speed,
                        heading=heading,
                        observed_at=DEMO_AS_OF - timedelta(minutes=minute),
                        source=self.id,
                        metadata={"demonstration": True},
                        maritime=MaritimeDetails(
                            mmsi=identity,
                            vessel_name=name,
                            callsign=f"DEMO{index}",
                            vessel_type=kind,
                            course_deg=cog if cog != 360 else None,
                            true_heading_deg=heading,
                            navigation_status=status,
                            destination="Synthetic port" if index == 1 else None,
                            eta_utc="01-01 14:30" if index == 1 else None,
                        ),
                    )
                )
        return records
