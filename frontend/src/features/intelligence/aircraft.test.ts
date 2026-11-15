import { expect, it } from 'vitest'
import { aircraftFixture } from './aircraftFixture'
import {
  defaultFilters,
  filterError,
  matchesAircraft,
  observationStale,
  retainedAircraft,
} from './aircraft'

it('filters available values locally and excludes unknown values explicitly', () => {
  expect(
    matchesAircraft(aircraftFixture, {
      ...defaultFilters,
      callsign: 'demo1',
      minimum: '10000',
      maximum: '10000',
      ground: 'airborne',
    }),
  ).toBe(true)
  expect(
    matchesAircraft(aircraftFixture, { ...defaultFilters, ground: 'ground' }),
  ).toBe(false)
  expect(
    matchesAircraft(
      { ...aircraftFixture, altitude: null },
      { ...defaultFilters, minimum: '0' },
    ),
  ).toBe(false)
  expect(
    matchesAircraft(
      { ...aircraftFixture, aircraft: null },
      { ...defaultFilters, ground: 'airborne' },
    ),
  ).toBe(false)
  expect(
    filterError({ ...defaultFilters, minimum: '100', maximum: '0' }),
  ).toContain('Minimum')
  expect(filterError({ ...defaultFilters, minimum: 'NaN' })).toContain(
    'Altitude',
  )
})
it('ages observations independently of ingestion, expires live markers and retains labelled demo', () => {
  const now = Date.parse(aircraftFixture.observed_at)
  expect(observationStale(aircraftFixture, now + 61000)).toBe(true)
  expect(retainedAircraft([aircraftFixture], false, now + 301000)).toEqual([])
  expect(retainedAircraft([aircraftFixture], true, now + 301000)).toHaveLength(
    1,
  )
})
