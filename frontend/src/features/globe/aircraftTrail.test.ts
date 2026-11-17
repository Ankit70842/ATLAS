import { EntityCollection } from 'cesium'
import { expect, it, vi } from 'vitest'
import { aircraftFixture } from '../intelligence/aircraftFixture'
import { createAircraftTrail, recordedSegments } from './aircraftTrail'
it('uses only bounded recorded segments and clears only its own geometry', () => {
  const at = Date.parse(aircraftFixture.observed_at)
  const points = [0, 1, 2].map((i) => ({
    ...aircraftFixture,
    longitude: 8.5 + i * 0.01,
    observed_at: new Date(at + i * 10000).toISOString(),
  }))
  expect(recordedSegments(points)).toEqual([points])
  expect(
    recordedSegments([points[0], { ...points[1], longitude: 100 }]),
  ).toEqual([])
  expect(
    recordedSegments([
      points[0],
      { ...points[1], observed_at: new Date(at + 300000).toISOString() },
    ]),
  ).toEqual([])
  expect(
    recordedSegments([
      { ...points[0], longitude: 179.99 },
      { ...points[1], longitude: -179.99 },
    ]),
  ).toEqual([])
  const delayed = [
    points[0],
    { ...points[1], observed_at: new Date(at + 277004).toISOString() },
  ]
  expect(recordedSegments(delayed)).toEqual([delayed])
  const entities = new EntityCollection()
  entities.add({ id: 'bookmark' })
  const layer = createAircraftTrail(entities, vi.fn())
  layer.update(points)
  expect(entities.values).toHaveLength(2)
  const original = entities.values[1]
  layer.update(points)
  expect(entities.values[1]).toBe(original)
  layer.update([])
  expect(entities.values.map((v) => v.id)).toEqual(['bookmark'])
  layer.destroy()
})
