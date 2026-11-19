import { Cartesian3, EntityCollection, JulianDate } from 'cesium'
import { expect, it, vi } from 'vitest'
import { createGlobalLayer } from './globalLayer'
import { safeSourceUrl, type GlobalItem } from '../global/model'
const item: GlobalItem = {
  id: 'airport:VIDP',
  name: 'Delhi',
  kind: 'airports',
  latitude: 28.55563,
  longitude: 77.09519,
  detail: 'VIDP',
  source: 'OurAirports',
  url: 'https://ourairports.com/airports/VIDP/',
}
it('uses sourced coordinates, namespaces picks and removes only owned entities', () => {
  const entities = new EntityCollection()
  entities.add({ id: 'existing-aircraft' })
  const render = vi.fn()
  const layer = createGlobalLayer(entities, render)
  const rows = [item]
  layer.update(rows)
  const marker = entities.getById('atlas-global:airport:VIDP')!
  expect(marker.position?.getValue(JulianDate.now())).toEqual(
    Cartesian3.fromDegrees(item.longitude, item.latitude),
  )
  expect(layer.pick(marker.id)).toBe(item.id)
  expect(layer.pick('existing-aircraft')).toBeNull()
  layer.update(rows)
  expect(render).toHaveBeenCalledTimes(1)
  layer.update([{ ...item, latitude: NaN }])
  expect(entities.values.length).toBe(1)
  layer.update(
    Array.from({ length: 1200 }, (_, i) => ({ ...item, id: String(i) })),
  )
  expect(entities.values.length).toBe(2)
  expect(layer.metrics().records).toBe(1200)
  expect(layer.metrics().clusters).toBe(1)
  const cluster = entities.values.find((e) => e.id.startsWith('atlas-global:'))!
  expect(layer.pick(cluster.id)).toMatchObject({ count: 1200 })
  layer.update(rows, { altitude: 30000, selected: item.id })
  const same = entities.getById('atlas-global:airport:VIDP')!
  layer.update([...rows], { altitude: 30000, selected: item.id })
  expect(entities.getById(same.id)).toBe(same)
  expect(same.label?.show?.getValue(JulianDate.now())).toBe(true)
  layer.destroy()
  expect(entities.values.map((e) => e.id)).toEqual(['existing-aircraft'])
})
it('only exposes HTTPS source links on the source allowlist', () => {
  expect(safeSourceUrl(item.url)).toBe(item.url)
  for (const url of [
    'javascript:alert(1)',
    'https://ourairports.com.evil.test/',
    'https://user@www.nps.gov/',
    'http://www.nps.gov/',
  ])
    expect(safeSourceUrl(url)).toBeUndefined()
})
