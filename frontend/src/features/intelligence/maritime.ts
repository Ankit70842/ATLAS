import { dataRequest } from './dataClient'
import { intelligenceRequest, type IntelligenceObject } from './api'

export type VesselTrail = {
  mmsi: string
  demo: boolean
  source: string
  generated_at: string
  points: { latitude: number; longitude: number; observed_at: string }[]
}
export const validMmsi = (value: string) =>
  /^[0-9]{9}$/.test(value) && value !== '000000000'
export async function maritimeRequest(signal: AbortSignal, refresh = false) {
  const data = await intelligenceRequest(signal, refresh, 'maritime/')
  if (
    data.objects.length > 500 ||
    data.objects.some((obj) => {
      const m = obj.maritime
      return (
        obj.category !== 'maritime' ||
        !m ||
        !validMmsi(m.mmsi) ||
        obj.id !== m.mmsi ||
        [m.course_deg, m.true_heading_deg].some(
          (v) => v !== null && (!Number.isFinite(v) || v < 0 || v >= 360),
        ) ||
        (obj.speed !== null && obj.speed < 0)
      )
    })
  )
    throw new Error('Invalid maritime response.')
  return data
}
export async function vesselTrailRequest(
  mmsi: string,
  signal: AbortSignal,
): Promise<VesselTrail> {
  if (!validMmsi(mmsi)) throw new Error('Invalid MMSI.')
  const response = await dataRequest(
    `/api/v1/intelligence/maritime/${mmsi}/trail`,
    {
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      cache: 'no-store',
    },
  )
  if (!response.ok) throw new Error('Vessel history unavailable.')
  const data = (await response.json()) as VesselTrail
  if (
    data.mmsi !== mmsi ||
    typeof data.demo !== 'boolean' ||
    typeof data.source !== 'string' ||
    !Number.isFinite(Date.parse(data.generated_at)) ||
    !Array.isArray(data.points) ||
    data.points.length > 60 ||
    data.points.some(
      (p, i) =>
        !Number.isFinite(p.latitude) ||
        Math.abs(p.latitude) > 90 ||
        !Number.isFinite(p.longitude) ||
        Math.abs(p.longitude) > 180 ||
        !Number.isFinite(Date.parse(p.observed_at)) ||
        (i > 0 &&
          Date.parse(p.observed_at) <=
            Date.parse(data.points[i - 1].observed_at)),
    )
  )
    throw new Error('Invalid vessel history.')
  return data
}
export const maritimeDefaults = {
  query: '',
  type: 'all',
  minimum: '',
  maximum: '',
  status: 'all',
}
export type MaritimeFilters = typeof maritimeDefaults
export function maritimeFilterError(filters: MaritimeFilters) {
  const min = filters.minimum === '' ? 0 : Number(filters.minimum)
  const max = filters.maximum === '' ? 100 : Number(filters.maximum)
  return !Number.isFinite(min) ||
    !Number.isFinite(max) ||
    min < 0 ||
    max > 100 ||
    min > max
    ? 'Enter a valid speed range from 0 to 100 m/s.'
    : ''
}
export function matchesVessel(
  obj: IntelligenceObject,
  filters: MaritimeFilters,
) {
  if (!obj.maritime || maritimeFilterError(filters)) return false
  const query = filters.query.trim().toLowerCase()
  return (
    (obj.name.toLowerCase().includes(query) || obj.id.includes(query)) &&
    (filters.type === 'all' ||
      obj.maritime.vessel_type === Number(filters.type)) &&
    (filters.status === 'all' ||
      obj.maritime.navigation_status === Number(filters.status)) &&
    (filters.minimum === '' ||
      (obj.speed !== null && obj.speed >= Number(filters.minimum))) &&
    (filters.maximum === '' ||
      (obj.speed !== null && obj.speed <= Number(filters.maximum)))
  )
}
export const vesselStale = (obj: IntelligenceObject, now: number) =>
  now - Date.parse(obj.observed_at) > 300000
export const vesselRetained = (
  obj: IntelligenceObject,
  demo: boolean,
  now: number,
) =>
  obj.category === 'maritime' &&
  !!obj.maritime &&
  (demo ||
    (now - Date.parse(obj.observed_at) <= 1800000 &&
      now - Date.parse(obj.observed_at) >= -30000))
export function vesselType(code: number | null | undefined) {
  if (code == null) return 'Not available'
  const label =
    code >= 70 && code <= 79
      ? 'Cargo'
      : code >= 80 && code <= 89
        ? 'Tanker'
        : code >= 60 && code <= 69
          ? 'Passenger'
          : code === 30
            ? 'Fishing'
            : code === 52
              ? 'Tug'
              : code === 36
                ? 'Sailing'
                : code >= 40 && code <= 49
                  ? 'High-speed craft'
                  : 'AIS type'
  return `${label} (${code})`
}
export function navigationStatus(code: number | null | undefined) {
  if (code == null) return 'Not available'
  const labels = [
    'Under way using engine',
    'At anchor',
    'Not under command',
    'Restricted maneuverability',
    'Constrained by draught',
    'Moored',
    'Aground',
    'Fishing',
    'Under way sailing',
    'Reserved',
    'Reserved',
    'Towing astern',
    'Pushing/towing alongside',
    'Reserved',
    'AIS-SART/MOB/EPIRB active',
  ]
  return `${labels[code] ?? 'AIS status'} (${code})`
}
