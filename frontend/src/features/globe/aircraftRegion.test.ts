import { expect, it } from 'vitest'
import { aircraftRegion, sameAircraftRegion } from './aircraftRegion'

it('uses one stable bounded cell at poles and across the antimeridian', () => {
  expect(aircraftRegion({ latitude: 90, longitude: 180 })).toEqual({
    latitude: 88,
    longitude: -180,
  })
  expect(aircraftRegion({ latitude: -90, longitude: -180 })).toEqual({
    latitude: -88,
    longitude: -180,
  })
  expect(
    sameAircraftRegion(
      aircraftRegion({ latitude: 51.2, longitude: 0.1 }),
      aircraftRegion({ latitude: 51.3, longitude: 0.2 }),
    ),
  ).toBe(true)
})
it('does not invent a focus for space or invalid coordinates', () => {
  expect(aircraftRegion(null)).toBeNull()
  expect(aircraftRegion({ latitude: NaN, longitude: 1 })).toBeNull()
  expect(aircraftRegion({ latitude: 1, longitude: 181 })).toBeNull()
})
