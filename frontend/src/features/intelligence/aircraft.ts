import type { IntelligenceObject } from './api'

export type AircraftFilters = {
  callsign: string
  minimum: string
  maximum: string
  ground: string
}
export const defaultFilters: AircraftFilters = {
  callsign: '',
  minimum: '',
  maximum: '',
  ground: 'all',
}
export function filterError(filters: AircraftFilters) {
  const bounds = [filters.minimum, filters.maximum]
  if (
    bounds.some(
      (v) =>
        v !== '' &&
        (!Number.isFinite(Number(v)) ||
          Number(v) < -1000 ||
          Number(v) > 100000),
    )
  )
    return 'Altitude must be between -1000 and 100000 metres.'
  if (bounds.every((v) => v !== '') && Number(bounds[0]) > Number(bounds[1]))
    return 'Minimum altitude must not exceed maximum altitude.'
  return ''
}
export function matchesAircraft(
  obj: IntelligenceObject,
  filters: AircraftFilters,
) {
  if (filterError(filters)) return false
  if (
    filters.callsign &&
    !obj.aircraft?.callsign
      ?.toLowerCase()
      .includes(filters.callsign.trim().toLowerCase())
  )
    return false
  if (
    filters.minimum !== '' &&
    (obj.altitude === null || obj.altitude < Number(filters.minimum))
  )
    return false
  if (
    filters.maximum !== '' &&
    (obj.altitude === null || obj.altitude > Number(filters.maximum))
  )
    return false
  if (
    filters.ground !== 'all' &&
    obj.aircraft?.on_ground !== (filters.ground === 'ground')
  )
    return false
  return true
}
export const aircraftKey = (obj: IntelligenceObject) =>
  `${obj.source}/${obj.id}`
export function observationStale(obj: IntelligenceObject, now: number) {
  return now - Date.parse(obj.observed_at) > 60000
}
export function retainedAircraft(
  objects: IntelligenceObject[],
  demo: boolean,
  now: number,
) {
  return objects.filter(
    (obj) =>
      obj.category === 'aircraft' &&
      (demo || now - Date.parse(obj.observed_at) <= 300000),
  )
}
