import { expect, it, vi } from 'vitest'
import {
  matchesSeismic,
  safeSeismicLink,
  seismicDefaults,
  seismicFilterError,
  seismicRequest,
  seismicSourceStale,
} from './seismic'
import { seismicFixture, seismicSnapshot } from './seismicFixture'
it('filters signed depth, magnitude, missing values, search and antimeridian regions locally', () => {
  expect(
    matchesSeismic(seismicFixture, {
      ...seismicDefaults,
      minDepth: '-2',
      maxDepth: '0',
      minMagnitude: '5',
      maxMagnitude: '6',
      search: 'demo-main',
    }),
  ).toBe(true)
  expect(
    matchesSeismic(
      { ...seismicFixture, magnitude: null },
      { ...seismicDefaults, minMagnitude: '0' },
    ),
  ).toBe(false)
  expect(
    matchesSeismic(
      { ...seismicFixture, latitude: -20, longitude: -179.5 },
      {
        ...seismicDefaults,
        south: '-30',
        north: '0',
        west: '170',
        east: '-170',
      },
    ),
  ).toBe(true)
  expect(
    matchesSeismic(seismicFixture, {
      ...seismicDefaults,
      south: '-30',
      north: '0',
      west: '170',
      east: '-170',
    }),
  ).toBe(false)
  expect(
    seismicFilterError({ ...seismicDefaults, minMagnitude: 'NaN' }),
  ).not.toBe('')
  expect(
    seismicFilterError({ ...seismicDefaults, minDepth: '2', maxDepth: '-1' }),
  ).not.toBe('')
  expect(seismicFilterError({ ...seismicDefaults, south: '1' })).not.toBe('')
})
it('separates event times, source freshness and TTL and constrains detail URLs', () => {
  expect(
    seismicSourceStale(seismicSnapshot, Date.parse('2026-11-15T08:01:00Z')),
  ).toBe(false)
  expect(
    seismicSourceStale(seismicSnapshot, Date.parse('2026-11-15T08:06:00Z')),
  ).toBe(true)
  expect(
    seismicSourceStale(
      { ...seismicSnapshot, generated_at: '2026-01-31T10:00:00Z' },
      Date.parse('2026-11-15T08:01:00Z'),
    ),
  ).toBe(true)
  expect(
    safeSeismicLink(
      'https://earthquake.usgs.gov/earthquakes/eventpage/us123/origin',
    ),
  ).toBeTruthy()
  expect(
    safeSeismicLink(
      'https://earthquake.usgs.gov.evil.test/earthquakes/eventpage/us123',
    ),
  ).toBeNull()
  expect(
    safeSeismicLink(
      'https://earthquake.usgs.gov/earthquakes/eventpage/us123?next=evil',
    ),
  ).toBeNull()
})
it('uses bounded API routes and rejects invalid data without upstream requests', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValue({ ok: true, json: async () => seismicSnapshot })
  vi.stubGlobal('fetch', fetchMock)
  try {
    await seismicRequest(1, false, new AbortController().signal)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/seismic/events?days=1')
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        ...seismicSnapshot,
        events: [{ ...seismicFixture, latitude: NaN }],
      }),
    })
    await expect(
      seismicRequest(1, true, new AbortController().signal),
    ).rejects.toThrow('Invalid seismic')
  } finally {
    vi.unstubAllGlobals()
  }
})
