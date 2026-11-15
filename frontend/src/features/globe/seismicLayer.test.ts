import type { WeatherPoint } from '../intelligence/weather'
import {
  Cartesian3,
  Color,
  CustomDataSource,
  DataSourceCollection,
  EntityCollection,
  Event,
  JulianDate,
  type Viewer,
  type Billboard,
  type Label,
  type PointPrimitive,
} from 'cesium'
import { expect, it, vi } from 'vitest'
import {
  createSeismicLayer,
  seismicStyle,
  preferredSeismicPick,
} from './seismicLayer'
import { seismicFixture } from '../intelligence/seismicFixture'
import { createAircraftLayer } from './aircraftLayer'
import { createSatelliteLayer } from './satelliteLayer'
import { createVesselLayer } from './vesselLayer'
import { createWeatherLayer } from './weatherLayer'
import { aircraftFixture } from '../intelligence/aircraftFixture'
import { satelliteFixture } from '../intelligence/satelliteFixture'
import { vesselFixture } from '../intelligence/vesselFixture'
it('uses a bounded documented size and color scale, including missing/negative magnitudes', () => {
  expect(seismicStyle(-1).size).toBe(6)
  expect(seismicStyle(12).size).toBe(24)
  expect(seismicStyle(null).size).toBe(7)
  expect(seismicStyle(2).color).toBe(Color.DODGERBLUE)
  expect(seismicStyle(4).color).toBe(Color.ORANGE)
  expect(seismicStyle(5).color).toBe(Color.RED)
})
it('reuses epicenters, styles real Cesium clusters, preserves selected individuals and other layers, cleans resources', async () => {
  const entities = new EntityCollection(),
    dataSources = new DataSourceCollection(),
    changed = new Event(),
    render = vi.fn()
  const camera = {
    positionCartographic: { height: 1000000 },
    changed,
    cancelFlight: vi.fn(),
    flyToBoundingSphere: vi.fn(),
  }
  const viewer = {
    entities,
    dataSources,
    camera,
    scene: { requestRender: render },
  } as unknown as Viewer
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
  createWeatherLayer(entities, render).update(
    [{ latitude: 47, longitude: 8, temperature_c: 12 } as WeatherPoint],
    0.7,
  )
  const others = entities.values.length
  const layer = createSeismicLayer(viewer)
  await Promise.resolve()
  expect(dataSources.length).toBe(1)
  layer.update([seismicFixture], null)
  const entity = layer.source.entities.values[0],
    time = JulianDate.now()
  expect(entity.position?.getValue(time)).toEqual(
    Cartesian3.fromDegrees(8, 47, 1000),
  )
  layer.update([{ ...seismicFixture, magnitude: 6 }], null)
  expect(layer.source.entities.values[0]).toBe(entity)
  const cluster = {
    billboard: { show: true },
    point: {},
    label: {},
  } as unknown as { billboard: Billboard; label: Label; point: PointPrimitive }
  layer.source.clustering.clusterEvent.raiseEvent(
    [entity, entity, entity],
    cluster,
  )
  expect(cluster.label).toMatchObject({ show: true, text: '3' })
  expect(cluster.point).toMatchObject({
    show: true,
    pixelSize: 22,
    color: Color.CYAN,
  })
  const tag = (cluster.point as { id: unknown }).id
  expect(layer.pick(tag)?.kind).toBe('cluster')
  layer.zoom([entity.id], true)
  expect(camera.flyToBoundingSphere).toHaveBeenCalled()
  layer.update([seismicFixture], seismicFixture.id)
  expect(layer.source.entities.values).toHaveLength(0)
  expect(entities.getById(entity.id)?.point?.color?.getValue(time)).toEqual(
    Color.YELLOW,
  )
  expect(layer.pick(entities.getById(entity.id))).toEqual({
    kind: 'event',
    id: seismicFixture.id,
  })
  camera.positionCartographic.height = 50000
  changed.raiseEvent()
  expect(layer.source.clustering.enabled).toBe(false)
  layer.update(
    Array.from({ length: 1000 }, (_, i) => ({
      ...seismicFixture,
      id: `dense-${i}`,
    })),
    null,
  )
  expect(layer.source.entities.values).toHaveLength(1000)
  expect(entities.values.length).toBe(others)
  layer.destroy()
  layer.destroy()
  await Promise.resolve()
  expect(dataSources.length).toBe(0)
  expect(entities.values.length).toBe(others)
  expect(changed.numberOfListeners).toBe(0)
  const late = createSeismicLayer(viewer)
  late.destroy()
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(dataSources.length).toBe(0)
  expect(new CustomDataSource().entities.values).toHaveLength(0)
  const closing = createSeismicLayer(viewer)
  closing.destroy()
  dataSources.destroy()
  await new Promise((resolve) => setTimeout(resolve, 0))
})

it('prioritizes an overlapping cluster so users can zoom before selecting individual events', () => {
  const event = { kind: 'event', id: 'individual' } as const
  const cluster = { kind: 'cluster', ids: ['a', 'b', 'c'] } as const
  expect(
    preferredSeismicPick([event, { ...cluster, ids: [...cluster.ids] }])?.kind,
  ).toBe('cluster')
  expect(preferredSeismicPick([null, event])).toBe(event)
})
