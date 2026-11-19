import type { GlobalItem } from '../global/model'
import type { CameraEntry, Place } from '../global/explore'
import { normalized } from '../global/explore'
import { parseCoordinates, type Location } from './locations'
import type { Result } from './investigation'
export type SearchRow = {
  id: string
  group: string
  label: string
  detail: string
  text: string
  location?: Location
  reference?: GlobalItem
  intelligence?: Result
  directory?: CameraEntry
}
export function buildSearchIndex(
  catalog: GlobalItem[],
  places: Place[],
  cameras: CameraEntry[],
  intelligence: Result[],
): SearchRow[] {
  const rows: SearchRow[] = [
    ...places.map((p) => ({
      id: p.id,
      group: 'Locations',
      label: p.name,
      detail: `${p.country ?? ''} · ${p.source}`,
      text: normalized(`${p.name} ${p.country}`),
      location: p,
    })),
    ...catalog.map((i) => ({
      id: i.id,
      group:
        i.kind === 'airports'
          ? 'Airports'
          : i.kind === 'ports'
            ? 'Ports'
            : i.kind === 'cameras'
              ? 'Cameras'
              : 'Natural hazards',
      label: i.name,
      detail: [
        i.icao,
        i.iata,
        i.city,
        i.country,
        i.source,
        i.observed_at
          ? `Approximate geometry: ${i.observed_at}`
          : 'Static reference',
      ]
        .filter(Boolean)
        .join(' · '),
      text: normalized(
        `${i.name} ${i.id} ${i.detail} ${i.icao ?? ''} ${i.iata ?? ''} ${i.city ?? ''} ${i.country ?? ''}`,
      ),
      reference: i,
    })),
    ...cameras.map((c) => ({
      id: c.id,
      group: 'Cameras',
      label: c.name,
      detail: `${c.operator ?? 'Official operator'} · viewer directory; coordinates unavailable`,
      text: normalized(`${c.name} ${c.detail}`),
      directory: c,
    })),
    ...intelligence.map((i) => ({
      id: i.id,
      group:
        i.category === 'aircraft'
          ? 'Aircraft'
          : i.category === 'satellite'
            ? 'Satellite predictions'
            : i.category === 'seismic'
              ? 'Earthquakes'
              : 'Weather',
      label: i.label,
      detail: `${i.demo ? 'DEMO synthetic · ' : ''}${i.timeKind}: ${i.timestamp} · ${i.source} · ${i.freshness}`,
      text: normalized(`${i.label} ${i.identity} ${i.provenance}`),
      intelligence: i,
    })),
  ]
  return [...new Map(rows.map((r) => [r.id, r])).values()]
}
export function querySearch(rows: SearchRow[], query: string, limit = 60) {
  const q = normalized(query)
  if (!q) return []
  const tokens = q.split(/\s+/)
  const matches = rows
    .filter((r) => tokens.every((t) => r.text.includes(t)))
    .sort(
      (a, b) =>
        Number(normalized(b.label) === q) - Number(normalized(a.label) === q) ||
        a.label.localeCompare(b.label),
    )
    .slice(0, limit)
  const point = parseCoordinates(query)
  if (point)
    matches.unshift({
      id: 'coordinates',
      group: 'Locations',
      label: point.name,
      detail: 'Validated latitude, longitude · local navigation',
      text: q,
      location: point,
    })
  return matches
}
