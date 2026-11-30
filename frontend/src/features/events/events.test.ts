import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import {
  defaultFilters,
  eventMarker,
  externalEventUrl,
  filterEvents,
  type WorldEvent,
} from './model'
import { buildSearchIndex, querySearch } from '../search/unified'
import { clusterGlobal } from '../globe/globalClusters'
// Explicitly synthetic behavior fixture; never supplied by the running app.
const record: WorldEvent = {
  id: 'news:synthetic',
  title: 'SYNTHETIC security development',
  summary: null,
  category: 'security',
  category_method: 'Test fixture',
  provider: 'Synthetic test provider',
  publisher: 'news.example.org',
  links: [{ url: 'https://news.example.org/story', label: 'Test source' }],
  published_at: null,
  occurred_at: '2026-01-02T00:00:00Z',
  occurrence_precision: 'day',
  discovered_at: '2026-11-19T12:00:00Z',
  updated_at: null,
  location: { latitude: 28.6, longitude: 77.2 },
  location_name: 'Synthetic Delhi reference',
  country: 'IN',
  geo_precision: 'city / landmark reference',
  geo_method: 'Synthetic test association',
  verification: 'Unverified test',
}
const now = Date.parse('2026-11-19T13:00:00Z')
it('never manufactures coordinates or publication times for unlocated search results', () => {
  const item = {
    ...record,
    id: 'unlocated',
    location: null,
    location_name: null,
    geo_precision: 'unlocated',
  }
  expect(eventMarker(item)).toBeNull()
  const rows = buildSearchIndex([], [], [], [], [item, item])
  const found = querySearch(rows, 'security')[0]
  expect(rows).toHaveLength(1)
  expect(found.group).toBe('Reported world events')
  expect(found.location).toBeUndefined()
  expect(found.detail).toContain('publication: unknown')
  expect(found.event?.location).toBeNull()
})
it('keeps discovery, publication and occurrence windows independent including historical cached periods', () => {
  expect(filterEvents([record], defaultFilters, now)).toHaveLength(1)
  expect(
    filterEvents([record], { ...defaultFilters, basis: 'publication' }, now),
  ).toHaveLength(0)
  expect(
    filterEvents([record], { ...defaultFilters, basis: 'occurrence' }, now),
  ).toHaveLength(0)
  expect(
    filterEvents(
      [record],
      { ...defaultFilters, basis: 'occurrence' },
      Date.parse('2026-01-03Z'),
      undefined,
      Date.parse('2026-01-01Z'),
    ),
  ).toHaveLength(1)
  expect(
    filterEvents([record], defaultFilters, Date.parse('2026-11-19T11:00:00Z')),
  ).toHaveLength(0)
})
it('matches source-associated nearby geometry only, excluding country centroids and unlocated stories', () => {
  const rows = [
    record,
    { ...record, id: 'country', geo_precision: 'country centroid' },
    { ...record, id: 'unlocated', location: null },
  ]
  expect(
    filterEvents(rows, { ...defaultFilters, regional: true }, now, {
      latitude: 28.6,
      longitude: 77.2,
    }).map((r) => r.id),
  ).toEqual([record.id])
  expect(filterEvents(rows, { ...defaultFilters, country: 'US' }, now)).toEqual(
    [],
  )
  expect(
    filterEvents(
      rows,
      {
        ...defaultFilters,
        query: 'Delhi',
        category: 'security',
        provider: record.provider,
      },
      now,
    ),
  ).toHaveLength(3)
})
it('clusters event categories separately and retains selected source positions', () => {
  const markers = Array.from({ length: 200 }, (_, i) =>
    eventMarker({
      ...record,
      id: 'event:' + i,
      category: i % 2 ? 'security' : 'geopolitics',
    })!,
  )
  const global = clusterGlobal(markers, {
    altitude: 12500000,
    selected: 'event:0',
  })
  expect(global).toHaveLength(3)
  expect(global.find((m) => m.id === 'event:0')).toMatchObject({
    latitude: 28.6,
    longitude: 77.2,
  })
  expect(global.reduce((n, m) => n + m.items.length, 0)).toBe(200)
})
it.each([
  'javascript:alert(1)',
  'file:///C:/secret',
  'https://u:p@example.org',
  'https://localhost/a',
  'https://127.0.0.1/a',
  'https://device.local/a',
  'https://example.org:8002/a',
  'https://example.org\\@evil.org',
])('rejects unsafe event link %s', (url) =>
  expect(externalEventUrl(url)).toBeUndefined(),
)
it('permits source navigation without fetching or embedding article content', () => {
  expect(externalEventUrl(record.links[0].url)).toBe(
    'https://news.example.org/story',
  )
  const text = readFileSync(
    new URL('./EventDetails.tsx', import.meta.url),
    'utf8',
  )
  expect(text).not.toMatch(/dangerouslySetInnerHTML|<iframe/)
})
