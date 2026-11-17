import type { GeoPoint } from './types'

// The provider queries one bounded cell, even when the viewport spans continents.
export function aircraftRegion(point: GeoPoint | null): GeoPoint | null {
  if (
    !point ||
    !Number.isFinite(point.latitude) ||
    !Number.isFinite(point.longitude) ||
    Math.abs(point.latitude) > 90 ||
    Math.abs(point.longitude) > 180
  )
    return null
  return {
    latitude: Math.max(-88, Math.min(88, Math.round(point.latitude))),
    longitude:
      ((((Math.round(point.longitude) + 180) % 360) + 360) % 360) - 180,
  }
}
export function sameAircraftRegion(a: GeoPoint | null, b: GeoPoint | null) {
  return a?.latitude === b?.latitude && a?.longitude === b?.longitude
}
