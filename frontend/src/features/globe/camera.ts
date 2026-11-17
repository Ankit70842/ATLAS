import type { CameraCommand, GeoPoint } from './types'
import { validPoint } from './telemetry'

export const MIN_ALTITUDE = 1500
export const MAX_ALTITUDE = 60000000
export const HOME = {
  longitude: 8,
  latitude: 47,
  altitude: 12500000,
  heading: 0,
  pitch: -90,
}
export type CameraPose = typeof HOME
export type CameraPlan =
  | { kind: 'zoom'; distance: number }
  | { kind: 'flight'; pose: CameraPose; duration: number }

export function planCamera(
  command: CameraCommand,
  pose: CameraPose,
  center: GeoPoint | null,
  reducedMotion: boolean,
  minimumAltitude = MIN_ALTITUDE,
): CameraPlan {
  const valid =
    validPoint(pose) &&
    Number.isFinite(pose.altitude) &&
    pose.altitude > 0 &&
    Number.isFinite(pose.heading) &&
    Number.isFinite(pose.pitch)
  const duration = reducedMotion ? 0 : 0.55
  if (!valid || command === 'home')
    return { kind: 'flight', pose: { ...HOME }, duration }
  if (command === 'zoom-in')
    return {
      kind: 'zoom',
      distance: Math.max(
        0,
        Math.min(pose.altitude * 0.35, pose.altitude - minimumAltitude),
      ),
    }
  if (command === 'zoom-out')
    return {
      kind: 'zoom',
      distance: -Math.max(
        0,
        Math.min(pose.altitude * 0.5, MAX_ALTITUDE - pose.altitude),
      ),
    }
  if (command === 'north')
    return {
      kind: 'flight',
      pose: {
        ...pose,
        altitude: Math.min(MAX_ALTITUDE, Math.max(MIN_ALTITUDE, pose.altitude)),
        heading: 0,
      },
      duration,
    }
  const target = center && validPoint(center) ? center : pose
  return {
    kind: 'flight',
    pose: { ...HOME, latitude: target.latitude, longitude: target.longitude },
    duration,
  }
}

export function satelliteCameraPlan(
  object: GeoPoint & { altitude: number | null },
  reducedMotion: boolean,
) {
  if (
    !validPoint(object) ||
    object.altitude === null ||
    !Number.isFinite(object.altitude) ||
    object.altitude < 0
  )
    return null
  return {
    longitude: object.longitude,
    latitude: object.latitude,
    altitude: Math.min(MAX_ALTITUDE, object.altitude + 2000000),
    duration: reducedMotion ? 0 : 1.2,
  }
}
