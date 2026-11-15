import { Cartesian3, Color, EntityCollection, JulianDate } from 'cesium'
import { expect, it, vi } from 'vitest'
import {
  createVesselLayer,
  splitVesselTrail,
  vesselBearing,
} from './vesselLayer'
import {
  vesselFixture,
  vesselTrailFixture,
} from '../intelligence/vesselFixture'
import { createAircraftLayer } from './aircraftLayer'
import { createSatelliteLayer } from './satelliteLayer'
import { aircraftFixture } from '../intelligence/aircraftFixture'
import { satelliteFixture } from '../intelligence/satelliteFixture'

it('places, orients, selects and reuses vessel markers; trails and cleanup preserve other layers', () => {
  const entities = new EntityCollection(),
    render = vi.fn(),
    time = JulianDate.now()
  const vessels = createVesselLayer(entities, render),
    aircraft = createAircraftLayer(entities, render),
    satellites = createSatelliteLayer(entities, render)
  aircraft.update([aircraftFixture], null, Date.now())
  satellites.update([satelliteFixture], null, null)
  vessels.update(
    [vesselFixture],
    vesselFixture.id,
    vesselTrailFixture,
    Date.now(),
  )
  const entity = entities.getById('atlas-vessel:999000001')!
  expect(entity.position?.getValue(time)).toEqual(
    Cartesian3.fromDegrees(4.2, 51.93, 30),
  )
  expect(entity.billboard?.color?.getValue(time)).toEqual(Color.YELLOW)
  expect(entity.label?.show?.getValue(time)).toBe(true)
  expect(entity.label?.text?.getValue(time)).toBe(vesselFixture.name)
  expect(entity.billboard?.rotation?.getValue(time)).toBeCloseTo(
    (-85 * Math.PI) / 180,
  )
  expect(vessels.pick(entity.id)).toBe(vesselFixture.id)
  expect(
    entities.values.some((e) => e.id.startsWith('atlas-vessel-trail:')),
  ).toBe(true)
  const courseOnly = {
    ...vesselFixture,
    maritime: { ...vesselFixture.maritime!, true_heading_deg: null },
  }
  expect(vesselBearing(courseOnly)).toBe(80)
  vessels.update([{ ...courseOnly, longitude: 4.201 }], null, null, Date.now())
  expect(entities.getById(entity.id)).toBe(entity)
  expect(entity.billboard?.rotation?.getValue(time)).toBeCloseTo(
    (-80 * Math.PI) / 180,
  )
  expect(entity.billboard?.color?.getValue(time)).toEqual(Color.ORANGE)
  expect(entity.label?.show?.getValue(time)).toBe(false)
  expect(
    entities.values.some((e) => e.id.startsWith('atlas-vessel-trail:')),
  ).toBe(false)
  expect(
    vesselBearing({
      ...courseOnly,
      maritime: { ...courseOnly.maritime!, course_deg: null },
    }),
  ).toBeNull()
  vessels.update([], null, vesselTrailFixture, Date.now())
  vessels.destroy()
  expect(entities.values).toHaveLength(2)
  expect(vessels.pick(entity.id)).toBeNull()
  aircraft.destroy()
  satellites.destroy()
})
it('breaks trails at longitude wrapping, large gaps and implausible jumps without changing observations', () => {
  const point = (longitude: number, time: number) => ({
    latitude: 0,
    longitude,
    observed_at: new Date(Date.UTC(2026, 0, 1, 0, time)).toISOString(),
  })
  const points = [
    point(179.998, 0),
    point(179.999, 1),
    point(-179.999, 2),
    point(-179.998, 3),
    point(-179.997, 30),
    point(-179.996, 31),
    point(0, 32),
  ]
  const before = structuredClone(points),
    result = splitVesselTrail(points)
  expect(result.segments).toHaveLength(3)
  expect(result.breaks).toBe(3)
  expect(points).toEqual(before)
  expect(splitVesselTrail([points[1], points[0]]).segments).toHaveLength(0)
})
it('handles a bounded 500-vessel synthetic batch with entity reuse and complete cleanup', () => {
  const entities = new EntityCollection(),
    layer = createVesselLayer(entities, vi.fn())
  const batch = Array.from({ length: 500 }, (_, i) => ({
    ...vesselFixture,
    id: String(200000000 + i),
  }))
  layer.update(batch, null, null, Date.now())
  const first = entities.values[0]
  layer.update(
    batch.map((obj) => ({ ...obj, longitude: 4.21 })),
    null,
    null,
    Date.now(),
  )
  expect(entities.values).toHaveLength(500)
  expect(entities.values[0]).toBe(first)
  layer.destroy()
  expect(entities.values).toHaveLength(0)
})
