import { dataRequest } from './dataClient'
import { intelligenceRequest, type IntelligenceObject } from './api'

export type GroundTrack = {
  norad_id: string
  start_at: string
  predicted: boolean
  points: { latitude: number; longitude: number }[]
}
export async function satelliteRequest(signal: AbortSignal, refresh = false) {
  const data = await intelligenceRequest(signal, refresh, 'satellites/')
  if (
    data.objects.length > 100 ||
    data.objects.some((obj) => {
      const s = obj.satellite
      return (
        obj.category !== 'satellite' ||
        !s ||
        !/^[1-9][0-9]{0,8}$/.test(s.norad_id) ||
        !Number.isFinite(Date.parse(s.element_epoch)) ||
        !Number.isFinite(Date.parse(s.propagated_at)) ||
        [
          s.element_age_seconds,
          s.inclination_deg,
          s.eccentricity,
          s.period_minutes,
        ].some((v) => !Number.isFinite(v)) ||
        obj.altitude === null ||
        obj.altitude < 0
      )
    })
  )
    throw new Error('Invalid satellite response.')
  return data
}
export async function trackRequest(
  id: string,
  signal: AbortSignal,
): Promise<GroundTrack> {
  if (!/^[1-9][0-9]{0,8}$/.test(id)) throw new Error('Invalid NORAD ID.')
  const response = await dataRequest(
    `/api/v1/intelligence/satellites/${id}/track`,
    {
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      cache: 'no-store',
    },
  )
  if (!response.ok) throw new Error('Ground-track prediction unavailable.')
  const data = (await response.json()) as GroundTrack
  if (
    data.norad_id !== id ||
    data.predicted !== true ||
    !Number.isFinite(Date.parse(data.start_at)) ||
    !Array.isArray(data.points) ||
    data.points.length > 91 ||
    data.points.some(
      (p) =>
        !Number.isFinite(p.latitude) ||
        Math.abs(p.latitude) > 90 ||
        !Number.isFinite(p.longitude) ||
        Math.abs(p.longitude) > 180,
    )
  )
    throw new Error('Invalid ground-track response.')
  return data
}
export const matchesSatellite = (
  obj: IntelligenceObject,
  query: string,
  category: string,
) =>
  (obj.name.toLowerCase().includes(query.trim().toLowerCase()) ||
    obj.satellite?.norad_id.includes(query.trim())) &&
  (category === 'all' || obj.satellite?.category === category)

export type Orbit = {
  norad_id: string
  predicted: true
  start_at: string
  element_epoch: string
  points: {
    latitude: number
    longitude: number
    altitude: number
    at: string
  }[]
}
export async function orbitRequest(
  id: string,
  signal: AbortSignal,
): Promise<Orbit> {
  const response = await dataRequest(
    `/api/v1/intelligence/satellites/${encodeURIComponent(id)}/orbit`,
    { signal, cache: 'no-store' },
  )
  if (!response.ok) throw new Error('Orbit prediction unavailable.')
  const data = (await response.json()) as Orbit
  if (
    data.norad_id !== id ||
    data.predicted !== true ||
    !Number.isFinite(Date.parse(data.start_at)) ||
    !Number.isFinite(Date.parse(data.element_epoch)) ||
    !Array.isArray(data.points) ||
    data.points.length > 271 ||
    data.points.length < 2 ||
    data.points.some(
      (p, index) =>
        !Number.isFinite(p.altitude) ||
        p.altitude < 0 ||
        !Number.isFinite(p.latitude) ||
        Math.abs(p.latitude) > 90 ||
        !Number.isFinite(p.longitude) ||
        Math.abs(p.longitude) > 180 ||
        !Number.isFinite(Date.parse(p.at)) ||
        (index > 0 &&
          Date.parse(p.at) - Date.parse(data.points[index - 1].at) !== 30000),
    )
  )
    throw new Error('Invalid orbit prediction.')
  return data
}
