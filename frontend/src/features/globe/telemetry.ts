import type { GeoPoint, Telemetry } from './types'

export function validPoint(point: GeoPoint): boolean {
  return (
    Number.isFinite(point.latitude) &&
    Math.abs(point.latitude) <= 90 &&
    Number.isFinite(point.longitude) &&
    Math.abs(point.longitude) <= 180
  )
}
export function formatCoordinate(
  value: number | undefined,
  axis: 'latitude' | 'longitude',
): string {
  if (
    value === undefined ||
    !Number.isFinite(value) ||
    Math.abs(value) > (axis === 'latitude' ? 90 : 180)
  )
    return '—'
  return `${Math.abs(value).toFixed(2)}° ${axis === 'latitude' ? (value < 0 ? 'S' : 'N') : value < 0 ? 'W' : 'E'}`
}
export function formatAltitude(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value) || value < 0) return '—'
  return value >= 1000
    ? `${(value / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })} km`
    : `${Math.round(value)} m`
}
const empty: Telemetry = { cursor: null, camera: null }
let current = empty
const listeners = new Set<() => void>()
export const telemetryStore = {
  subscribe: (listener: () => void) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
  getSnapshot: () => current,
  getServerSnapshot: () => empty,
  publish: (value: Telemetry) => {
    current = value
    listeners.forEach((listener) => listener())
  },
  clear: () => {
    current = empty
    listeners.forEach((listener) => listener())
  },
}
