import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { buildSearchIndex, querySearch } from '../search/unified'
import { clusterGlobal } from '../globe/globalClusters'
import { distanceKm, inArea, nearby, type ExploreIndex } from './explore'
import type { GlobalItem } from './model'
const source = JSON.parse(
  readFileSync(
    new URL(
      '../../../../backend/app/global_layers/catalog.json',
      import.meta.url,
    ),
    'utf8',
  ),
)
const items: GlobalItem[] = [
  ...source.airports,
  ...source.ports,
  ...source.located_cameras,
]
const index: ExploreIndex = {
  items,
  cameras: source.cameras,
  places: source.places,
  retrieved_at: source.retrieved_at,
}
it('searches real worldwide catalogs by identity, code, city, country and accent without duplicates', () => {
  const rows = buildSearchIndex(items, index.places, index.cameras, [])
  for (const q of ['VIDP', 'DEL', 'Delhi'])
    expect(querySearch(rows, q).some((r) => r.id === 'airport:VIDP')).toBe(true)
  expect(
    querySearch(rows, 'Zurich').some((r) => r.reference?.id === 'airport:LSZH'),
  ).toBe(true)
  expect(querySearch(rows, 'India').some((r) => r.group === 'Ports')).toBe(true)
  expect(querySearch(rows, '28.6, 77.2')[0].location?.latitude).toBe(28.6)
  expect(querySearch(rows, '91, 181')).toEqual([])
  const matched = querySearch(
    buildSearchIndex([...items, ...items], [], [], []),
    'Delhi',
  )
  expect(new Set(matched.map((r) => r.id)).size).toBe(matched.length)
  expect(querySearch(rows, 'not-a-real-sourced-location-993')).toEqual([])
})
it('declutters all 6,374 real references at global zoom and preserves selected positions at any view', () => {
  const global = clusterGlobal(items, { altitude: 12_500_000 })
  expect(global.length).toBeLessThan(600)
  expect(global.reduce((n, m) => n + m.items.length, 0)).toBe(items.length)
  const selected = items.find((r) => r.id === 'airport:VIDP')!
  const regional = clusterGlobal(items, {
    altitude: 30_000,
    selected: selected.id,
    bounds: { west: 77, east: 77.3, south: 28.4, north: 28.8 },
  })
  expect(regional.find((m) => m.id === selected.id)).toMatchObject({
    latitude: selected.latitude,
    longitude: selected.longitude,
  })
  const distant = clusterGlobal(items, {
    altitude: 12_500_000,
    selected: selected.id,
    bounds: { west: -10, east: 10, south: 40, north: 50 },
  })
  expect(distant.some((m) => m.id === selected.id)).toBe(true)
})
it('wraps geographic filters and computes nearby context from actual positions', () => {
  const at = { name: 'Dateline', latitude: 0, longitude: 179.9 }
  expect(inArea({ latitude: 0, longitude: -179.9 }, at, 1)).toBe(true)
  expect(distanceKm(at, { latitude: 0, longitude: -179.9 })).toBeLessThan(23)
  const delhi = index.places.find((p) => p.name.includes('Delhi'))!
  expect(nearby(items, delhi).some((r) => r.item.id === 'airport:VIDP')).toBe(
    true,
  )
  expect(nearby(items, delhi).every((r) => r.distance <= 200)).toBe(true)
  expect(
    nearby(items, { name: 'remote', latitude: -80, longitude: 0 }, 1),
  ).toEqual([])
})
