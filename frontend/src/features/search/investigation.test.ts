import { describe, expect, it } from 'vitest'
import { aircraftFixture } from '../intelligence/aircraftFixture'
import { satelliteFixture } from '../intelligence/satelliteFixture'
import { vesselFixture } from '../intelligence/vesselFixture'
import { seismicFixture } from '../intelligence/seismicFixture'
import {
  csvCell,
  eventResult,
  exportAllowed,
  inside,
  makeExport,
  objectResult,
  regionError,
  resultId,
  searchResults,
  summarize,
  uniqueResults,
} from './investigation'

const world = { south: -90, north: 90, west: -180, east: 180 }
const aircraft = objectResult(aircraftFixture, true, false, true, true)
const satellite = objectResult(satelliteFixture, true, false, true, true)
const vessel = objectResult(vesselFixture, true, false, true, true)
const quake = eventResult(seismicFixture, true, false, true, true)
const context = {
  region: world,
  selectedTime: '2026-01-01T00:00:00Z',
  mode: 'historical',
  eventWindowSeconds: 3600,
}

describe('available intelligence matching and identity', () => {
  it('finds case-insensitive names and partial source-specific identifiers', () => {
    const rows = [aircraft, satellite, vessel, quake]
    expect(searchResults(rows, 'demo101')).toEqual([aircraft])
    expect(searchResults(rows, '00000')).toContainEqual(aircraft)
    expect(
      searchResults(rows, satelliteFixture.satellite!.norad_id),
    ).toContainEqual(satellite)
    expect(
      searchResults(rows, vesselFixture.maritime!.mmsi.slice(0, 6)),
    ).toContainEqual(vessel)
    expect(searchResults(rows, seismicFixture.id.slice(0, 5))).toContainEqual(
      quake,
    )
    expect(
      searchResults(rows, seismicFixture.place!.toUpperCase()),
    ).toContainEqual(quake)
    expect(searchResults(rows, 'nonexistent')).toEqual([])
    expect(searchResults(rows, ' ')).toEqual([])
  })
  it('preserves source and category identity without delimiter collisions', () => {
    expect(resultId('aircraft', 'x/y', 'z')).not.toBe(
      resultId('aircraft', 'x', 'y/z'),
    )
    expect(
      uniqueResults([
        aircraft,
        aircraft,
        {
          ...aircraft,
          id: resultId('maritime', aircraft.source, aircraft.identity),
          category: 'maritime',
        },
        {
          ...aircraft,
          id: resultId('aircraft', 'another', aircraft.identity),
          source: 'another',
        },
      ]),
    ).toHaveLength(3)
  })
  it('deduplicates newest observations and event revisions and bounds search', () => {
    const newer = { ...aircraft, timestamp: '2026-01-01T00:01:00Z' }
    expect(uniqueResults([newer, aircraft, newer])).toEqual([newer])
    const revision = { ...quake, updatedAt: '2030-01-01T00:00:00Z' }
    expect(uniqueResults([revision, quake])).toEqual([revision])
    expect(
      searchResults(
        Array.from({ length: 150 }, (_, i) => ({ ...aircraft, id: String(i) })),
        'demo',
      ),
    ).toHaveLength(100)
  })
  it('retains observation, prediction, epoch and occurrence semantics and selection target', () => {
    expect(aircraft).toMatchObject({
      timeKind: 'observation',
      target: `${aircraftFixture.source}/${aircraftFixture.id}`,
    })
    expect(satellite).toMatchObject({
      timeKind: 'prediction',
      elementEpoch: satelliteFixture.satellite!.element_epoch,
      timestamp: satelliteFixture.satellite!.propagated_at,
    })
    expect(quake).toMatchObject({
      timeKind: 'occurrence',
      timestamp: seismicFixture.occurred_at,
      updatedAt: seismicFixture.updated_at,
    })
  })
})
describe('bounded geographic analysis', () => {
  it('accepts poles and whole-world local bounds, rejects invalid, reversed and degenerate bounds', () => {
    expect(regionError(world)).toBe('')
    for (const region of [
      { ...world, north: 91 },
      { ...world, south: 90 },
      { ...world, west: NaN },
      { ...world, east: 181 },
      { ...world, east: -180 },
      { ...world, west: 180, east: -180 },
    ])
      expect(regionError(region)).not.toBe('')
    expect(inside(world, { latitude: 90, longitude: 180 })).toBe(true)
    expect(inside(world, { latitude: -90, longitude: -180 })).toBe(true)
  })
  it('handles antimeridian edges and excludes the opposite hemisphere', () => {
    const region = { ...world, south: -20, north: 20, west: 170, east: -170 }
    for (const longitude of [170, 179, -179, -170, 180, -180])
      expect(inside(region, { latitude: 0, longitude })).toBe(true)
    expect(inside(region, { latitude: 0, longitude: 0 })).toBe(false)
    expect(inside(region, { latitude: 30, longitude: 179 })).toBe(false)
    expect(
      inside({ ...world, west: 170 }, { latitude: 0, longitude: -180 }),
    ).toBe(true)
  })
  it('distinguishes total, filtered and visible counts without duplicates', () => {
    expect(
      summarize(
        [
          aircraft,
          aircraft,
          { ...aircraft, id: 'hidden', visible: false },
          { ...aircraft, id: 'filtered', filtered: false, visible: false },
          satellite,
        ],
        world,
        'aircraft',
      ),
    ).toEqual({ total: 3, filtered: 2, visible: 1 })
    expect(
      summarize(
        [aircraft],
        { south: -90, north: -80, west: -180, east: 180 },
        'aircraft',
      ).total,
    ).toBe(0)
  })
})
describe('safe bounded exports', () => {
  it('escapes quotes, commas and newlines and neutralizes formulas including whitespace/control prefixes', () => {
    expect(csvCell('a,"b\nc')).toBe('"a,""b\nc"')
    for (const value of [
      '=SUM(1,2)',
      '+cmd',
      '-cmd',
      '@SUM(1)',
      ' \t=2',
      '\u0000=cmd',
      '\tplain',
      '\rplain',
    ])
      expect(csvCell(value).startsWith('"\'')).toBe(true)
    expect(csvCell(-12)).toBe('"-12"')
    expect(csvCell(null)).toBe('""')
  })
  it('exports valid GeoJSON longitude/latitude and attributed temporal properties', () => {
    const body = JSON.parse(
      makeExport([aircraft, satellite, quake, vessel], 'geojson', context),
    )
    expect(body.type).toBe('FeatureCollection')
    expect(body.features[0].geometry).toEqual({
      type: 'Point',
      coordinates: [aircraft.longitude, aircraft.latitude],
    })
    expect(body.features[1].properties).toMatchObject({
      classification: 'synthetic prediction',
      element_epoch_utc: satellite.elementEpoch,
      mode: 'historical',
    })
    expect(body.features[0].properties.attribution).toContain('synthetic')
    const csv = makeExport([aircraft], 'csv', context)
    expect(csv).toContain('timestamp_kind')
    expect(csv).toContain('latitude_deg')
    expect(csv).toContain('historical')
  })
  it('denies unreviewed/restricted providers, including erroneous demo flags, and allows USGS attribution', () => {
    for (const source of [
      'opensky',
      'aishub',
      'celestrak',
      'open-meteo',
      'unknown',
    ]) {
      expect(exportAllowed({ ...aircraft, source, demo: true })).toBe(false)
      expect(() =>
        makeExport([{ ...aircraft, source }], 'csv', context),
      ).toThrow('restricted')
    }
    expect(
      exportAllowed({ ...aircraft, source: 'demo-fixture', demo: false }),
    ).toBe(false)
    expect(
      makeExport(
        [{ ...quake, source: 'usgs', demo: false }],
        'geojson',
        context,
      ),
    ).toContain('U.S. Geological Survey')
  })
  it('rejects empty, invalid, outside-region, count and byte excess; never silently truncates', () => {
    expect(() => makeExport([], 'csv', context)).toThrow('No matching')
    expect(() =>
      makeExport([{ ...aircraft, latitude: NaN }], 'geojson', context),
    ).toThrow('coordinates')
    expect(() =>
      makeExport([{ ...aircraft, timestamp: 'invalid' }], 'csv', context),
    ).toThrow('timestamp')
    expect(() =>
      makeExport([aircraft], 'csv', {
        ...context,
        region: { ...world, north: -80 },
      }),
    ).toThrow('coordinates')
    expect(() =>
      makeExport(
        Array.from({ length: 1001 }, (_, i) => ({
          ...aircraft,
          id: String(i),
        })),
        'csv',
        context,
      ),
    ).toThrow('1000')
    expect(() => makeExport([aircraft], 'csv', context, 12)).toThrow('2 MiB')
  })
})
