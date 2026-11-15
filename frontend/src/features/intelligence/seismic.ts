import { dataRequest } from './dataClient'
export type SeismicEvent = {
  id: string
  latitude: number
  longitude: number
  magnitude: number | null
  magnitude_type: string | null
  depth_km: number | null
  place: string | null
  occurred_at: string
  updated_at: string
  source: 'usgs' | 'synthetic-seismic'
  detail_url: string | null
  status: string | null
  tsunami_flag: number | null
  felt_reports: number | null
  significance: number | null
}
export type SeismicSnapshot = {
  events: SeismicEvent[]
  source: {
    id: string
    demo: boolean
    status: string
    error: string | null
    rejected_records: number
    coverage: string | null
  }
  last_success_at: string | null
  expires_at: string | null
  stale: boolean
  total: number
  matched: number
  window_days: number
  window_start: string | null
  window_end: string | null
  generated_at: string | null
  demo_clock: string | null
  truncated: boolean
}
export const seismicDefaults = {
  search: '',
  minMagnitude: '',
  maxMagnitude: '',
  minDepth: '',
  maxDepth: '',
  south: '',
  north: '',
  west: '',
  east: '',
}
export type SeismicFilters = typeof seismicDefaults
export function seismicFilterError(filters: SeismicFilters) {
  for (const [key, min, max] of [
    ['minMagnitude', -10, 15],
    ['maxMagnitude', -10, 15],
    ['minDepth', -100, 1000],
    ['maxDepth', -100, 1000],
    ['south', -90, 90],
    ['north', -90, 90],
    ['west', -180, 180],
    ['east', -180, 180],
  ] as const) {
    const value = filters[key]
    if (
      value.trim() !== '' &&
      (!Number.isFinite(Number(value)) ||
        Number(value) < min ||
        Number(value) > max)
    )
      return `Enter ${key.replace(/[A-Z]/g, (letter) => ' ' + letter.toLowerCase())} between ${min} and ${max}.`
  }
  for (const [low, high] of [
    ['minMagnitude', 'maxMagnitude'],
    ['minDepth', 'maxDepth'],
    ['south', 'north'],
  ] as const)
    if (
      filters[low] !== '' &&
      filters[high] !== '' &&
      Number(filters[low]) > Number(filters[high])
    )
      return 'Minimum must not exceed maximum.'
  const bounds = [filters.south, filters.north, filters.west, filters.east]
  if (bounds.some((v) => v !== '') && !bounds.every((v) => v !== ''))
    return 'Provide all four geographic bounds.'
  return ''
}
export function matchesSeismic(event: SeismicEvent, filters: SeismicFilters) {
  if (seismicFilterError(filters)) return false
  for (const [value, low, high] of [
    [event.magnitude, filters.minMagnitude, filters.maxMagnitude],
    [event.depth_km, filters.minDepth, filters.maxDepth],
  ] as const) {
    if (low !== '' && (value === null || value < Number(low))) return false
    if (high !== '' && (value === null || value > Number(high))) return false
  }
  if (filters.south !== '') {
    if (
      event.latitude < Number(filters.south) ||
      event.latitude > Number(filters.north)
    )
      return false
    const west = Number(filters.west),
      east = Number(filters.east)
    if (
      west <= east
        ? event.longitude < west || event.longitude > east
        : event.longitude < west && event.longitude > east
    )
      return false
  }
  return `${event.id} ${event.place ?? ''}`
    .toLowerCase()
    .includes(filters.search.trim().toLowerCase())
}
export function safeSeismicLink(value: string | null) {
  return value !== null &&
    /^https:\/\/earthquake\.usgs\.gov\/earthquakes\/eventpage\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_/-]*)?$/.test(
      value,
    )
    ? value
    : null
}
export async function seismicRequest(
  days: number,
  refresh: boolean,
  signal: AbortSignal,
): Promise<SeismicSnapshot> {
  const response = await dataRequest(
    `/api/v1/seismic/${refresh ? 'refresh' : 'events'}?days=${days}`,
    { method: refresh ? 'POST' : 'GET', signal },
  )
  if (!response.ok)
    throw new Error(
      response.status === 429
        ? 'Seismic cooldown active. Wait before refreshing.'
        : 'Seismic request failed; check backend availability.',
    )
  const data: SeismicSnapshot = await response.json()
  if (
    !Array.isArray(data.events) ||
    data.events.length > 1000 ||
    data.window_days !== days ||
    data.events.some(
      (e) =>
        !Number.isFinite(e.latitude) ||
        Math.abs(e.latitude) > 90 ||
        !Number.isFinite(e.longitude) ||
        Math.abs(e.longitude) > 180 ||
        !Number.isFinite(Date.parse(e.occurred_at)) ||
        !Number.isFinite(Date.parse(e.updated_at)) ||
        [e.magnitude, e.depth_km].some(
          (v) => v !== null && !Number.isFinite(v),
        ),
    )
  )
    throw new Error('Invalid seismic response')
  return data
}
export function seismicSourceStale(data: SeismicSnapshot, now: number) {
  const sourceClock = data.demo_clock ? Date.parse(data.demo_clock) : now
  return (
    data.stale ||
    data.source.status === 'error' ||
    (!!data.expires_at && Date.parse(data.expires_at) <= now) ||
    (!!data.generated_at &&
      sourceClock - Date.parse(data.generated_at) > 900000)
  )
}
