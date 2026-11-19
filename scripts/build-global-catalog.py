"""Manually refresh the public-domain reference snapshot; no runtime downloads.

Use --source-dir to reuse reviewed downloads named airports.raw, ports.raw and
nps.raw. Review the diff and provider terms before distributing a refreshed ZIP.
"""

import argparse
import csv
import hashlib
import io
import json
import math
from datetime import UTC, datetime
from pathlib import Path
from urllib.request import Request, urlopen

SOURCES = (
    (
        "OurAirports",
        "https://davidmegginson.github.io/ourairports-data/airports.csv",
        "airports.raw",
    ),
    (
        "Natural Earth",
        "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_ports.geojson",
        "ports.raw",
    ),
    (
        "NPS",
        "https://www.nps.gov/featurecontent/ard/webcams/json/NPSsitelist.txt",
        "nps.raw",
    ),
)


def build(raw):
    airports = []
    for row in csv.DictReader(io.StringIO(raw["airports.raw"].decode("utf-8-sig"))):
        if row["type"] not in ("large_airport", "medium_airport"):
            continue
        airports.append(
            {
                "id": "airport:" + row["ident"],
                "name": row["name"],
                "kind": "airports",
                "latitude": float(row["latitude_deg"]),
                "longitude": float(row["longitude_deg"]),
                "detail": " · ".join(
                    filter(
                        None,
                        [
                            row["ident"],
                            row["iata_code"],
                            row["type"].replace("_", " "),
                            row["municipality"],
                            row["iso_country"],
                        ],
                    )
                ),
                "url": "https://ourairports.com/airports/" + row["ident"] + "/",
                "source": "OurAirports",
            }
        )
    ports = [
        {
            "id": "port:" + str(f["properties"]["ne_id"]),
            "name": f["properties"]["name"],
            "kind": "ports",
            "latitude": f["geometry"]["coordinates"][1],
            "longitude": f["geometry"]["coordinates"][0],
            "detail": "Port location · historical cartographic catalog; operations not verified",
            "url": "https://www.naturalearthdata.com/downloads/10m-cultural-vectors/ports/",
            "source": "Natural Earth",
        }
        for f in json.loads(raw["ports.raw"])["features"]
        if f["geometry"]["type"] == "Point"
    ]
    cameras = [
        {
            "id": r["abbr"],
            "name": r["name"],
            "detail": r["state"],
            "url": "https://www.nps.gov/subjects/air/webcams.htm?site=" + r["abbr"],
        }
        for r in json.loads(raw["nps.raw"])["parks"]
    ]
    for rows in (airports, ports):
        if len({r["id"] for r in rows}) != len(rows):
            raise ValueError("Duplicate source identity")
        if any(
            not math.isfinite(r["latitude"] + r["longitude"])
            or abs(r["latitude"]) > 90
            or abs(r["longitude"]) > 180
            for r in rows
        ):
            raise ValueError("Invalid source coordinates")
    if not airports or not ports or not cameras:
        raise ValueError("Empty source catalog")
    return {
        "retrieved_at": datetime.now(UTC).isoformat(),
        "airports": airports,
        "ports": ports,
        "cameras": cameras,
        "provenance": [
            {"source": s, "url": u, "sha256": hashlib.sha256(raw[f]).hexdigest()}
            for s, u, f in SOURCES
        ],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path)
    parser.add_argument(
        "--output",
        type=Path,
        default=Path(__file__).resolve().parents[1]
        / "backend/app/global_layers/catalog.json",
    )
    args = parser.parse_args()
    raw = {}
    for _, url, name in SOURCES:
        if args.source_dir:
            raw[name] = (args.source_dir / name).read_bytes()
        else:
            with urlopen(
                Request(url, headers={"User-Agent": "ATLAS-catalog-refresh/0.2"}),
                timeout=30,
            ) as response:
                raw[name] = response.read(20_000_001)
        if len(raw[name]) > 20_000_000:
            raise ValueError("Source exceeds 20 MB limit")
    result = build(raw)
    args.output.write_text(
        json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    print({kind: len(result[kind]) for kind in ("airports", "ports", "cameras")})


if __name__ == "__main__":
    main()
