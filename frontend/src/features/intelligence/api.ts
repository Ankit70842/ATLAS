import { dataRequest } from './dataClient'
export type Category =
  'aircraft' | 'satellite' | 'maritime' | 'seismic' | 'weather'
export interface IntelligenceObject {
  id: string
  category: Category
  name: string
  latitude: number
  longitude: number
  altitude: number | null
  observed_at: string
  source: string
  heading: number | null
  speed: number | null
  metadata: Record<string, unknown>
  maritime?: {
    mmsi: string
    vessel_name: string | null
    imo: string | null
    callsign: string | null
    vessel_type: number | null
    course_deg: number | null
    true_heading_deg: number | null
    navigation_status: number | null
    destination: string | null
    eta_utc: string | null
  } | null
  satellite?: {
    norad_id: string
    element_epoch: string
    propagated_at: string
    element_age_seconds: number
    inclination_deg: number
    eccentricity: number
    period_minutes: number
    category: string | null
    element_source: string
    position_kind: string
    element_stale: boolean
  } | null
  aircraft?: {
    icao24: string
    callsign: string | null
    registration: string | null
    aircraft_type: string | null
    origin_country: string | null
    on_ground: boolean | null
    barometric_altitude_m: number | null
    geometric_altitude_m: number | null
    vertical_rate_mps: number | null
  } | null
}
export interface SourceStatus {
  id: string
  demo: boolean
  status: 'unconfigured' | 'not_refreshed' | 'ready' | 'error'
  error: string | null
  rejected_records: number
  coverage?: string | null
}
export interface Snapshot {
  aircraft_region?: {
    south: number
    north: number
    west: number
    east: number
    radius_nm: number | null
    retry_after_seconds: number
    requests_today: number
    daily_budget: number
  } | null
  objects: IntelligenceObject[]
  source: SourceStatus
  last_success_at: string | null
  expires_at: string | null
  stale: boolean
  total: number
}

export async function intelligenceRequest(
  signal: AbortSignal,
  refresh = false,
  prefix = '',
  region?: { latitude: number; longitude: number },
): Promise<Snapshot> {
  const response = await dataRequest(
    `/api/v1/intelligence/${prefix}${refresh ? 'refresh' : 'objects?limit=1000'}`,
    {
      method: refresh ? 'POST' : 'GET',
      signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        ...(region
          ? {
              'X-Atlas-Latitude': String(region.latitude),
              'X-Atlas-Longitude': String(region.longitude),
            }
          : {}),
      },
    },
  )
  if (!response.ok)
    throw new Error(
      response.status === 429
        ? 'Refresh cooldown active. Try again later.'
        : 'Intelligence API unavailable.',
    )
  const body: unknown = await response.json()
  if (!body || typeof body !== 'object')
    throw new Error('Invalid intelligence response.')
  const data = body as Snapshot
  if (
    !Array.isArray(data.objects) ||
    data.objects.length > 1000 ||
    data.objects.some(
      (obj) =>
        !obj ||
        typeof obj.id !== 'string' ||
        typeof obj.source !== 'string' ||
        typeof obj.name !== 'string' ||
        !Number.isFinite(obj.latitude) ||
        Math.abs(obj.latitude) > 90 ||
        !Number.isFinite(obj.longitude) ||
        Math.abs(obj.longitude) > 180 ||
        !Number.isFinite(Date.parse(obj.observed_at)) ||
        [obj.altitude, obj.speed, obj.heading].some(
          (value) => value !== null && !Number.isFinite(value),
        ),
    ) ||
    typeof data.stale !== 'boolean' ||
    !Number.isInteger(data.total) ||
    !data.source ||
    typeof data.source.demo !== 'boolean' ||
    !['unconfigured', 'not_refreshed', 'ready', 'error'].includes(
      data.source.status,
    )
  ) {
    throw new Error('Invalid intelligence response.')
  }
  return data
}
