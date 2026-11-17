import { describe, expect, it } from 'vitest'
import { HOME, MIN_ALTITUDE, MAX_ALTITUDE, planCamera } from './camera'

describe('camera command planning', () => {
  it('permits closer aerial inspection only with an explicit useful zoom floor', () => {
    expect(
      planCamera('zoom-in', { ...HOME, altitude: 500 }, null, false),
    ).toMatchObject({ distance: 0 })
    expect(
      planCamera('zoom-in', { ...HOME, altitude: 500 }, null, false, 150),
    ).toMatchObject({ distance: 175 })
    expect(
      planCamera('zoom-in', { ...HOME, altitude: 150 }, null, false, 150),
    ).toMatchObject({ distance: 0 })
  })
  it('orients a close camera north without pushing it out to a different basemap floor', () => {
    expect(
      planCamera('north', { ...HOME, altitude: 150, heading: 70 }, null, true),
    ).toMatchObject({ pose: { altitude: 150, heading: 0 } })
  })
  it('provides a deterministic home, cancelling prior pose and motion when requested', () => {
    expect(planCamera('home', { ...HOME, latitude: -30 }, null, true)).toEqual({
      kind: 'flight',
      pose: HOME,
      duration: 0,
    })
  })
  it('zooms in and out within altitude limits', () => {
    expect(planCamera('zoom-in', HOME, null, false)).toEqual({
      kind: 'zoom',
      distance: HOME.altitude * 0.35,
    })
    expect(planCamera('zoom-out', HOME, null, false)).toEqual({
      kind: 'zoom',
      distance: -HOME.altitude * 0.5,
    })
    expect(
      planCamera('zoom-in', { ...HOME, altitude: MIN_ALTITUDE }, null, false),
    ).toMatchObject({ distance: 0 })
    expect(
      Math.abs(
        (
          planCamera(
            'zoom-out',
            { ...HOME, altitude: MAX_ALTITUDE },
            null,
            false,
          ) as { distance: number }
        ).distance,
      ),
    ).toBe(0)
  })
  it('resets over the picked center without searching for locations', () => {
    expect(
      planCamera('reset', HOME, { latitude: 10, longitude: -70 }, false),
    ).toMatchObject({
      pose: {
        latitude: 10,
        longitude: -70,
        heading: 0,
        pitch: -90,
        altitude: HOME.altitude,
      },
    })
  })
  it('orients north while preserving position, altitude and pitch', () => {
    expect(
      planCamera('north', { ...HOME, heading: 70, pitch: -45 }, null, false),
    ).toMatchObject({ pose: { ...HOME, heading: 0, pitch: -45 } })
  })
  it.each([NaN, Infinity, -5])(
    'recovers invalid altitude %s with a valid home',
    (altitude) => {
      expect(
        planCamera('zoom-in', { ...HOME, altitude }, null, false),
      ).toMatchObject({ pose: HOME })
    },
  )
  it('ignores invalid picked coordinates and keeps a valid center', () => {
    expect(
      planCamera('reset', HOME, { latitude: NaN, longitude: Infinity }, true),
    ).toMatchObject({ pose: HOME })
  })
})
