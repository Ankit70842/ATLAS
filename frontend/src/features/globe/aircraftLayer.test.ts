import { Cartesian3, Color, EntityCollection, JulianDate } from 'cesium'
import { expect, it, vi } from 'vitest'
import { createAircraftLayer, headingRotation } from './aircraftLayer'
import { aircraftFixture } from '../intelligence/aircraftFixture'

it('updates entities in place, orients north-based track, selects, and removes only owned markers', () => {
  const entities = new EntityCollection()
  entities.add({ id: 'bookmark' })
  const render = vi.fn()
  const layer = createAircraftLayer(entities, render)
  const now = Date.parse(aircraftFixture.observed_at)
  layer.update([aircraftFixture], null, now)
  const entity = entities.getById('atlas-aircraft:demo-fixture/demo-1')!
  const time = JulianDate.now()
  expect(entity.position?.getValue(time)).toEqual(
    Cartesian3.fromDegrees(8.5, 47.4, 10000),
  )
  expect(entity.billboard?.rotation?.getValue(time)).toBe(-Math.PI / 2)
  expect(layer.pick(entity.id)).toBe('demo-fixture/demo-1')
  layer.update(
    [{ ...aircraftFixture, latitude: 48, heading: null }],
    'demo-fixture/demo-1',
    now + 61000,
  )
  expect(entities.getById(entity.id)).toBe(entity)
  expect(entity.billboard?.color?.getValue(time)).toEqual(Color.YELLOW)
  expect(entity.label?.show?.getValue(time)).toBe(true)
  expect(entity.label?.text?.getValue(time)).toBe(aircraftFixture.name)
  expect(entity.billboard?.scaleByDistance?.getValue(time).farValue).toBe(0.75)
  expect(entity.billboard?.rotation?.getValue(time)).toBe(0)
  expect(entity.billboard?.image?.getValue(time)).toContain('svg')
  expect(headingRotation(0)).toBe(-0)
  layer.update([], null, now)
  expect(entities.values.map((v) => v.id)).toEqual(['bookmark'])
  layer.update([aircraftFixture], null, now)
  layer.destroy()
  expect(entities.values.map((v) => v.id)).toEqual(['bookmark'])
  expect(layer.pick(entity.id)).toBeNull()
  expect(render).toHaveBeenCalled()
})

it('handles a bounded synthetic batch without recreating entities', () => {
  const entities = new EntityCollection()
  const layer = createAircraftLayer(entities, vi.fn())
  const batch = Array.from({ length: 500 }, (_, index) => ({
    ...aircraftFixture,
    id: `synthetic-${index}`,
  }))
  layer.update(batch, null, Date.now())
  const first = entities.values[0]
  layer.update(
    batch.map((obj) => ({ ...obj, longitude: obj.longitude + 0.1 })),
    null,
    Date.now(),
  )
  expect(entities.values).toHaveLength(500)
  expect(entities.values[0]).toBe(first)
  layer.destroy()
  expect(entities.values).toHaveLength(0)
})
