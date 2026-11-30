import type { Location } from '../search/locations'
import type { GlobalItem } from './model'
export type CameraEntry = {
  id: string
  name: string
  detail: string
  url: string
  operator?: string
  camera_type?: string
  availability?: string
  validated_at?: string
}
export type Place = Location & { id: string; country?: string; source: string }
export type ExploreIndex = {
  items: GlobalItem[]
  cameras: CameraEntry[]
  places: Place[]
  retrieved_at: string
}
export function normalized(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}
export function distanceKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
) {
  const rad = Math.PI / 180
  const lat = (b.latitude - a.latitude) * rad,
    lon = (b.longitude - a.longitude) * rad
  return (
    12742 *
    Math.asin(
      Math.min(
        1,
        Math.sqrt(
          Math.sin(lat / 2) ** 2 +
            Math.cos(a.latitude * rad) *
              Math.cos(b.latitude * rad) *
              Math.sin(lon / 2) ** 2,
        ),
      ),
    )
  )
}
export function inArea(
  point: { latitude: number; longitude: number },
  area: { latitude: number; longitude: number },
  span = 10,
) {
  return (
    Math.abs(point.latitude - area.latitude) <= span &&
    Math.abs(((point.longitude - area.longitude + 540) % 360) - 180) <= span
  )
}
export function nearby<T extends { latitude: number; longitude: number }>(
  rows: T[],
  point: Location,
  radius = 200,
  limit = 20,
) {
  return rows
    .map((item) => ({ item, distance: distanceKm(point, item) }))
    .filter((r) => r.distance <= radius)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, limit)
}
export function readExplorePreferences() {
  try {
    const data = JSON.parse(localStorage.getItem('atlas.explore.v1') ?? '{}')
    return {
      airports: data.airports === true,
      ports: data.ports === true,
      hazards: data.hazards === true,
      cameras: data.cameras === true,
      events: data.events === true,
    }
  } catch {
    return {
      airports: false,
      ports: false,
      hazards: false,
      cameras: false,
      events: false,
    }
  }
}
