import { expect, it } from 'vitest'
import {
  maritimeDefaults,
  maritimeFilterError,
  matchesVessel,
  validMmsi,
  vesselRetained,
  vesselStale,
} from './maritime'
import { vesselFixture } from './vesselFixture'
it('filters names/MMSIs, type, navigation status and speed with explicit unknown behavior', () => {
  expect(validMmsi('000000000')).toBe(false)
  expect(validMmsi('12345678')).toBe(false)
  expect(validMmsi('001234567')).toBe(true)
  expect(
    matchesVessel(vesselFixture, {
      ...maritimeDefaults,
      query: 'cargo',
      type: '70',
      status: '0',
      minimum: '5',
      maximum: '6',
    }),
  ).toBe(true)
  expect(
    matchesVessel(vesselFixture, { ...maritimeDefaults, query: '999000001' }),
  ).toBe(true)
  expect(
    matchesVessel(vesselFixture, { ...maritimeDefaults, type: '80' }),
  ).toBe(false)
  expect(
    matchesVessel(
      { ...vesselFixture, speed: null },
      { ...maritimeDefaults, minimum: '0' },
    ),
  ).toBe(false)
  expect(
    matchesVessel(
      {
        ...vesselFixture,
        maritime: { ...vesselFixture.maritime!, navigation_status: null },
      },
      { ...maritimeDefaults, status: '0' },
    ),
  ).toBe(false)
  expect(
    maritimeFilterError({ ...maritimeDefaults, minimum: '10', maximum: '2' }),
  ).toBeTruthy()
  expect(
    maritimeFilterError({ ...maritimeDefaults, minimum: 'NaN' }),
  ).toBeTruthy()
  const now = Date.parse(vesselFixture.observed_at)
  expect(vesselStale(vesselFixture, now + 301000)).toBe(true)
  expect(vesselRetained(vesselFixture, false, now + 1801000)).toBe(false)
  expect(vesselRetained(vesselFixture, true, now + 1801000)).toBe(true)
})
