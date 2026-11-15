import { Cartesian3, EntityCollection, JulianDate } from 'cesium'
import { expect, it, vi } from 'vitest'
import { createWeatherLayer } from './weatherLayer'
import type { WeatherPoint } from '../intelligence/weather'
import { createAircraftLayer } from './aircraftLayer'
import { createSatelliteLayer } from './satelliteLayer'
import { createVesselLayer } from './vesselLayer'
import { aircraftFixture } from '../intelligence/aircraftFixture'
import { satelliteFixture } from '../intelligence/satelliteFixture'
import { vesselFixture } from '../intelligence/vesselFixture'
const point = {
  latitude: 0,
  longitude: 179.5,
  temperature_c: 10,
} as WeatherPoint
it('renders actual sampled positions across the antimeridian, applies opacity, bounds counts and preserves other layers on cleanup', () => {
  const entities = new EntityCollection(),
    render = vi.fn(),
    time = JulianDate.now()
  const layer = createWeatherLayer(entities, render)
  createAircraftLayer(entities, render).update(
    [aircraftFixture],
    null,
    Date.now(),
  )
  createSatelliteLayer(entities, render).update([satelliteFixture], null, null)
  createVesselLayer(entities, render).update(
    [vesselFixture],
    null,
    null,
    Date.now(),
  )
  const others = entities.values.length
  layer.update([point, { ...point, longitude: -179.5 }], 0.3)
  const entity = entities.getById('atlas-weather:0')!
  expect(entity.position?.getValue(time)).toEqual(
    Cartesian3.fromDegrees(179.5, 0, 2000),
  )
  expect(entity.ellipse?.material?.getValue(time).color.alpha).toBe(0.3)
  expect(entity.point?.pixelSize?.getValue(time)).toBe(7)
  expect(entity.point?.color?.getValue(time).alpha).toBe(0.3)
  layer.update([point], 0.8)
  expect(entities.getById(entity.id)).toBe(entity)
  expect(entities.getById('atlas-weather:1')).toBeUndefined()
  expect(entity.ellipse?.material?.getValue(time).color.alpha).toBe(0.8)
  layer.update(
    Array.from({ length: 100 }, () => point),
    1,
  )
  expect(entities.values.length).toBe(others + 9)
  layer.update([{ ...point, temperature_c: null }], 1)
  expect(entities.values.length).toBe(others)
  layer.destroy()
  expect(entities.values.length).toBe(others)
})
