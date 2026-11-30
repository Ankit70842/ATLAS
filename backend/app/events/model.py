"""Untrusted provider normalization. Discovery is never publication."""

import csv
import hashlib
import io
import ipaddress
import math
import re
from datetime import UTC, datetime
from typing import Literal
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from zipfile import BadZipFile, ZipFile

from pydantic import BaseModel, ConfigDict, Field


class EventPoint(BaseModel):
    latitude: float = Field(ge=-90, le=90, allow_inf_nan=False)
    longitude: float = Field(ge=-180, le=180, allow_inf_nan=False)


class EventLink(BaseModel):
    url: str = Field(max_length=2048)
    label: str = Field(max_length=100)


class EventRecord(BaseModel):
    model_config = ConfigDict(str_max_length=1000)
    id: str
    title: str = Field(max_length=300)
    summary: str | None
    category: Literal[
        "geopolitics",
        "security",
        "disasters",
        "transportation",
        "infrastructure",
        "other",
    ]
    category_method: str
    provider: str
    publisher: str
    links: list[EventLink] = Field(min_length=1, max_length=5)
    published_at: str | None
    occurred_at: str | None
    occurrence_precision: str | None
    discovered_at: str | None
    updated_at: str | None
    location: EventPoint | None
    location_name: str | None
    country: str | None
    geo_precision: str
    geo_method: str
    verification: str


ROOTS = {
    "01": "Public statement",
    "02": "Appeal",
    "03": "Intent to cooperate",
    "04": "Consultation",
    "05": "Diplomatic cooperation",
    "06": "Material cooperation",
    "07": "Aid",
    "08": "Yield",
    "09": "Investigation",
    "10": "Demand",
    "11": "Disapproval",
    "12": "Rejection",
    "13": "Threat",
    "14": "Protest",
    "15": "Force posture",
    "16": "Reduced relations",
    "17": "Coercion",
    "18": "Assault",
    "19": "Fighting",
    "20": "Mass violence",
}


def source_url(value):
    """External navigation only, never fetched server-side. Reject local targets."""
    if (
        not isinstance(value, str)
        or len(value) > 2048
        or re.search(r"[\s\\\x00-\x1f]", value)
    ):
        return None
    try:
        url = urlsplit(value)
        host = url.hostname or ""
        if (
            url.scheme not in ("https", "http")
            or url.username
            or url.password
            or url.port not in (None, 80, 443)
        ):
            return None
        if not re.fullmatch(r"[A-Za-z0-9.-]+\.[A-Za-z]{2,}", host) or host.endswith(
            (".local", ".localhost", ".internal", ".test", ".invalid")
        ):
            return None
        try:
            if not ipaddress.ip_address(host).is_global:
                return None
        except ValueError:
            pass
        return urlunsplit(
            (url.scheme, url.netloc.lower(), url.path or "/", url.query, "")
        )
    except ValueError:
        return None


def canonical_url(value):
    url = urlsplit(source_url(value) or "")
    query = [
        (k, v)
        for k, v in parse_qsl(url.query)
        if not k.lower().startswith("utm_") and k.lower() not in ("fbclid", "gclid")
    ]
    return urlunsplit((url.scheme, url.netloc, url.path, urlencode(sorted(query)), ""))


def stamp(value, pattern=None):
    if not isinstance(value, str):
        return None
    try:
        dt = (
            datetime.strptime(value, pattern).replace(tzinfo=UTC)
            if pattern
            else datetime.fromisoformat(value.replace("Z", "+00:00"))
        )
        return dt.astimezone(UTC).isoformat() if dt.tzinfo else None
    except (ValueError, OverflowError):
        return None


def point(lat, lon):
    try:
        lat, lon = float(lat), float(lon)
        if math.isfinite(lat + lon) and abs(lat) <= 90 and abs(lon) <= 180:
            return {"latitude": lat, "longitude": lon}
    except (ValueError, TypeError):
        pass
    return None


def base(identity, title, provider, url):
    return {
        "id": identity,
        "title": title[:300],
        "summary": None,
        "category": "other",
        "category_method": "Provider metadata",
        "provider": provider,
        "publisher": urlsplit(url).hostname,
        "links": [{"url": url, "label": "Original reporting"}],
        "published_at": None,
        "occurred_at": None,
        "occurrence_precision": None,
        "discovered_at": None,
        "updated_at": None,
        "location": None,
        "location_name": None,
        "country": None,
        "geo_precision": "unlocated",
        "geo_method": "No defensible event coordinates supplied",
        "verification": "Reported; not independently verified",
    }


def normalize_articles(payload):
    if not isinstance(payload, dict) or not isinstance(payload.get("articles"), list):
        raise ValueError("Malformed GDELT article envelope")
    rows = []
    for article in payload["articles"][:100]:
        if not isinstance(article, dict):
            continue
        url = source_url(article.get("url"))
        title = article.get("title")
        discovered = stamp(article.get("seendate"), "%Y%m%dT%H%M%SZ")
        if not url or not isinstance(title, str) or not title.strip() or not discovered:
            continue
        identity = hashlib.sha256(canonical_url(url).encode()).hexdigest()[:24]
        row = base("news:doc:" + identity, title.strip(), "GDELT DOC", url)
        row["discovered_at"] = discovered
        # sourcecountry is the PUBLISHER country; never event geography.
        text = title.lower()
        for category, terms in (
            (
                "transportation",
                ("airport", "railway", "flight cancellation", "port closure"),
            ),
            ("infrastructure", ("power outage", "pipeline", "bridge collapse")),
            ("disasters", ("earthquake", "flood", "wildfire", "cyclone")),
            ("security", ("attack", "conflict", "missile", "ceasefire")),
            ("geopolitics", ("diplomacy", "summit", "sanction", "election")),
        ):
            if any(term in text for term in terms):
                row["category"] = category
                break
        row["category_method"] = (
            "Headline keyword inference; not verified classification"
        )
        rows.append(row)
    return deduplicate(rows)


def normalize_export(raw):
    try:
        return _normalize_export(raw)
    except (BadZipFile, RuntimeError, NotImplementedError) as error:
        raise ValueError("Malformed GDELT archive") from error


def _normalize_export(raw):
    with ZipFile(io.BytesIO(raw)) as archive:
        files = archive.infolist()
        if len(files) != 1 or files[0].file_size > 8_000_000:
            raise ValueError("Oversized or invalid GDELT archive")
        text = archive.read(files[0]).decode("utf-8")
    rows = []
    for fields in list(csv.reader(io.StringIO(text), delimiter="\t"))[:5000]:
        if len(fields) != 61 or not fields[0].isdigit() or fields[25] != "1":
            continue  # Only actions extracted from the lead paragraph; bounded sample.
        root = fields[28].zfill(2)
        if root not in ROOTS or int(root) < 4:
            continue
        url = source_url(fields[60])
        discovered = stamp(fields[59], "%Y%m%d%H%M%S")
        if not url or not discovered:
            continue
        actors = " / ".join(s for s in (fields[6], fields[16]) if s)
        row = base(
            "news:event:" + fields[0],
            f"{ROOTS[root]} · {actors or 'Unspecified actors'}",
            "GDELT Events",
            url,
        )
        row.update(
            category="security" if int(root) >= 13 else "geopolitics",
            category_method="GDELT CAMEO root " + root,
            discovered_at=discovered,
            occurred_at=stamp(fields[1], "%Y%m%d"),
            occurrence_precision="day; machine-extracted event date",
            verification="Automated extraction; unverified report",
        )
        # ActionGeo (not ActorGeo): estimated reference, never a precise incident.
        precision = {
            "1": "country centroid",
            "2": "region reference",
            "3": "city / landmark reference",
            "4": "city / landmark reference",
            "5": "region reference",
        }.get(fields[51])
        location = point(fields[56], fields[57])
        if precision and location:
            row.update(
                location=location,
                location_name=fields[52][:200],
                country=fields[53][:3] or None,
                geo_precision=precision,
                geo_method="GDELT automated ActionGeo association; approximate and potentially erroneous. Country uses FIPS code, not ISO.",
            )
        rows.append(row)
        if len(rows) >= 250:
            break
    return deduplicate(rows)


def normalize_hazards(items, fetched_at=None):
    rows = []
    for item in items[:200]:
        url = source_url(item.get("url"))
        location = point(item.get("latitude"), item.get("longitude"))
        if not url or not location:
            continue
        row = base("news:" + item["id"], item["name"], "NASA EONET (shared cache)", url)
        row.update(
            category="disasters",
            location=location,
            location_name=item["name"],
            geo_precision="approximate natural-event geometry",
            geo_method="NASA EONET latest Point; not an official spatial or temporal extent",
            occurred_at=item.get("observed_at"),
            discovered_at=fetched_at,
            occurrence_precision="geometry time; not event onset",
            verification="Agency-curated metadata; not an official warning",
        )
        rows.append(row)
    return rows


def deduplicate(rows):
    """Only stable provider identity / canonical article URL; no invented corroboration.

    Extracted actions in one article remain distinct. No fuzzy city/title merging.
    """
    unique = {}
    for row in rows:
        key = (
            (row["provider"], canonical_url(row["links"][0]["url"]))
            if row["provider"] == "GDELT DOC"
            else (row["provider"], row["id"])
        )
        if key in unique:
            known = unique[key]
            known["links"] = list(
                {link["url"]: link for link in known["links"] + row["links"]}.values()
            )[:5]
        else:
            unique[key] = row
    return list(unique.values())
