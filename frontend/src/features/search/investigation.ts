import type { Category, IntelligenceObject } from '../intelligence/api'
import type { SeismicEvent } from '../intelligence/seismic'

export type Region = {
  south: number
  north: number
  west: number
  east: number
}
export function regionError(r: Region) {
  if (![r.south, r.north, r.west, r.east].every(Number.isFinite))
    return 'All bounds must be finite numbers.'
  if (r.south < -90 || r.north > 90 || r.south >= r.north)
    return 'Latitude bounds must be ordered within -90 to 90.'
  if (
    Math.abs(r.west) > 180 ||
    Math.abs(r.east) > 180 ||
    r.west === r.east ||
    (r.west === 180 && r.east === -180)
  )
    return 'Longitude bounds must span a nonzero region within -180 to 180.'
  return ''
}
export function inside(r: Region, p: { latitude: number; longitude: number }) {
  const lon = p.longitude === 180 ? -180 : p.longitude
  return (
    !regionError(r) &&
    Number.isFinite(p.latitude) &&
    Number.isFinite(p.longitude) &&
    Math.abs(p.latitude) <= 90 &&
    Math.abs(p.longitude) <= 180 &&
    p.latitude >= r.south &&
    p.latitude <= r.north &&
    (r.west <= r.east
      ? (p.longitude >= r.west && p.longitude <= r.east) ||
        (lon === -180 && (r.west === -180 || r.east === 180))
      : lon >= r.west || lon <= r.east || (lon === -180 && r.west === 180))
  )
}
export type Result = {
  id: string
  identity: string
  category: Category
  label: string
  source: string
  latitude: number
  longitude: number
  timestamp: string
  timeKind: 'observation' | 'prediction' | 'occurrence' | 'model validity'
  demo: boolean
  freshness: string
  provenance: string
  visible: boolean
  filtered: boolean
  target: string
  elementEpoch?: string
  updatedAt?: string
  retrievedAt?: string
  intervalSeconds?: number | null
}
export const resultId = (category: Category, source: string, id: string) =>
  JSON.stringify([category, source, id])
export function objectResult(
  o: IntelligenceObject,
  demo: boolean,
  stale: boolean,
  filtered: boolean,
  visible: boolean,
): Result {
  return {
    id: resultId(o.category, o.source, o.id),
    identity: o.id,
    category: o.category,
    label: o.name,
    source: o.source,
    latitude: o.latitude,
    longitude: o.longitude,
    timestamp: o.satellite?.propagated_at ?? o.observed_at,
    timeKind: o.satellite ? 'prediction' : 'observation',
    demo,
    freshness:
      stale || o.satellite?.element_stale
        ? 'Stale source / elements'
        : 'Available snapshot (may be delayed)',
    provenance: [
      o.aircraft?.callsign,
      o.aircraft?.icao24,
      o.maritime?.mmsi,
      o.maritime?.vessel_name,
      o.satellite?.norad_id,
    ]
      .filter(Boolean)
      .join(' · '),
    target: o.category === 'aircraft' ? `${o.source}/${o.id}` : o.id,
    filtered,
    visible,
    elementEpoch: o.satellite?.element_epoch,
  }
}
export function eventResult(
  e: SeismicEvent,
  demo: boolean,
  stale: boolean,
  filtered: boolean,
  visible: boolean,
): Result {
  return {
    id: resultId('seismic', e.source, e.id),
    identity: e.id,
    category: 'seismic',
    label: e.place ?? e.id,
    source: e.source,
    latitude: e.latitude,
    longitude: e.longitude,
    timestamp: e.occurred_at,
    timeKind: 'occurrence',
    demo,
    freshness: stale ? 'Stale catalog' : 'Retained catalog revision',
    provenance: 'Earthquake occurrence; not an activity or risk estimate',
    filtered,
    visible,
    target: e.id,
    updatedAt: e.updated_at,
  }
}
export function uniqueResults(rows: Result[]) {
  const found = new Map<string, Result>()
  for (const row of rows) {
    const prev = found.get(row.id)
    if (
      !prev ||
      Date.parse(row.updatedAt ?? row.timestamp) >
        Date.parse(prev.updatedAt ?? prev.timestamp)
    )
      found.set(row.id, row)
  }
  return [...found.values()]
}
export function searchResults(rows: Result[], query: string, limit = 100) {
  const q = query.trim().toLocaleLowerCase().slice(0, 200)
  return q
    ? uniqueResults(rows)
        .filter((r) =>
          [r.label, r.identity, r.provenance].some((v) =>
            v.toLocaleLowerCase().includes(q),
          ),
        )
        .slice(0, Math.min(100, Math.max(0, limit)))
    : []
}
export function summarize(rows: Result[], region: Region, category: Category) {
  const total = uniqueResults(rows).filter(
    (r) => r.category === category && inside(region, r),
  )
  return {
    total: total.length,
    filtered: total.filter((r) => r.filtered).length,
    visible: total.filter((r) => r.visible).length,
  }
}
// Deny by default, including real OpenSky, AISHub, orbital and weather data.
// Synthetic source allowlist prevents a mistaken demo flag granting redistribution.
export function exportAllowed(r: Result) {
  return (
    (r.category === 'seismic' && r.source === 'usgs') ||
    (r.demo &&
      [
        'demo-fixture',
        'demo-orbits',
        'demo-maritime',
        'synthetic-seismic',
        'synthetic-demo',
      ].includes(r.source))
  )
}
export function csvCell(value: unknown) {
  let text = value == null ? '' : String(value)
  let start = 0
  while (
    start < text.length &&
    (text.charCodeAt(start) <= 32 || /\s/.test(text[start]))
  )
    start++
  if (
    typeof value !== 'number' &&
    (/[=+@-]/.test(text[start] ?? '') || /^[\t\r\n]/.test(text))
  )
    text = `'${text}`
  return `"${text.replaceAll('"', '""')}"`
}
export function makeExport(
  rows: Result[],
  format: 'csv' | 'geojson',
  context: {
    region: Region
    selectedTime: string
    mode: string
    eventWindowSeconds: number
  },
  maxBytes = 2 * 1024 * 1024,
) {
  if (regionError(context.region)) throw new Error('Invalid export region.')
  const data = uniqueResults(rows)
  if (!data.length) throw new Error('No matching records to export.')
  if (data.length > 1000)
    throw new Error(
      'Export limited to 1000 records. Narrow the region or filters.',
    )
  if (data.some((r) => !exportAllowed(r)))
    throw new Error(
      'Export disabled: selected results contain restricted or unreviewed provider data. Narrow layer filters to synthetic or USGS records.',
    )
  if (
    data.some(
      (r) =>
        !Number.isFinite(r.latitude) ||
        !Number.isFinite(r.longitude) ||
        Math.abs(r.latitude) > 90 ||
        Math.abs(r.longitude) > 180 ||
        !inside(context.region, r) ||
        !Number.isFinite(Date.parse(r.timestamp)),
    )
  )
    throw new Error('Invalid result coordinates or timestamp.')
  const properties = data.map((r) => ({
    id: r.id,
    source_identity: r.identity,
    category: r.category,
    label: r.label,
    source: r.source,
    latitude_deg: r.latitude,
    longitude_deg: r.longitude,
    timestamp_utc: r.timestamp,
    timestamp_kind: r.timeKind,
    classification: r.demo ? `synthetic ${r.timeKind}` : r.timeKind,
    freshness: r.freshness,
    provenance: r.provenance,
    element_epoch_utc: r.elementEpoch ?? null,
    revision_utc: r.updatedAt ?? null,
    retrieved_at_utc: r.retrievedAt ?? null,
    validity_interval_seconds: r.intervalSeconds ?? null,
    attribution: r.demo
      ? 'ATLAS synthetic fixture; never live'
      : 'U.S. Geological Survey https://earthquake.usgs.gov/ (public-domain catalog)',
    selected_time: context.selectedTime,
    mode: context.mode,
    event_window_seconds: context.eventWindowSeconds,
    region: JSON.stringify(context.region),
  }))
  const keys = Object.keys(
    properties[0],
  ) as (keyof (typeof properties)[number])[]
  const text =
    format === 'csv'
      ? [
          keys.map(csvCell).join(','),
          ...properties.map((p) => keys.map((k) => csvCell(p[k])).join(',')),
        ].join('\r\n')
      : JSON.stringify({
          type: 'FeatureCollection',
          atlas: context,
          features: properties.map((p, i) => ({
            type: 'Feature',
            id: data[i].id,
            geometry: {
              type: 'Point',
              coordinates: [data[i].longitude, data[i].latitude],
            },
            properties: p,
          })),
        })
  if (new TextEncoder().encode(text).byteLength > maxBytes)
    throw new Error(
      'Export exceeds the 2 MiB output limit. Narrow the result set.',
    )
  return text
}
