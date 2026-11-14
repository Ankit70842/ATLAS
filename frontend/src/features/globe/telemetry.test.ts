import { describe, expect, it, vi } from 'vitest'
import {
  formatAltitude,
  formatCoordinate,
  telemetryStore,
  validPoint,
} from './telemetry'

describe('geographic telemetry', () => {
  it('formats real degrees with consistent precision and hemispheres', () => {
    expect(formatCoordinate(-12.3456, 'latitude')).toBe('12.35° S')
    expect(formatCoordinate(79.1234, 'longitude')).toBe('79.12° E')
    expect(formatCoordinate(0, 'latitude')).toBe('0.00° N')
  })
  it.each([undefined, NaN, Infinity, -Infinity, 200])(
    'never renders invalid coordinates %s',
    (value) => {
      expect(formatCoordinate(value, 'latitude')).toBe('—')
      expect(formatCoordinate(value, 'longitude')).toBe('—')
    },
  )
  it('uses readable altitude units and unavailable values', () => {
    expect(formatAltitude(20000000)).toBe('20,000 km')
    expect(formatAltitude(800)).toBe('800 m')
    expect(formatAltitude(-1)).toBe('—')
    expect(formatAltitude(Infinity)).toBe('—')
  })
  it('validates both geographic axes', () => {
    expect(validPoint({ latitude: 90, longitude: 180 })).toBe(true)
    expect(validPoint({ latitude: 91, longitude: 0 })).toBe(false)
  })
  it('subscribes, clears stale values and removes subscribers', () => {
    const listener = vi.fn()
    const unsubscribe = telemetryStore.subscribe(listener)
    telemetryStore.publish({
      cursor: { latitude: 20, longitude: 25 },
      camera: null,
    })
    expect(telemetryStore.getSnapshot().cursor?.latitude).toBe(20)
    telemetryStore.clear()
    expect(telemetryStore.getSnapshot().cursor).toBeNull()
    unsubscribe()
    telemetryStore.clear()
    expect(listener).toHaveBeenCalledTimes(2)
  })
})
