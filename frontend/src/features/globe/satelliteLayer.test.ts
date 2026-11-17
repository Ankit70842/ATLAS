import { Cartesian3, Color, EntityCollection, JulianDate } from 'cesium'
import { expect, it, vi } from 'vitest'
import { createSatelliteLayer, splitGroundTrack } from './satelliteLayer'
import { satelliteFixture } from '../intelligence/satelliteFixture'
import { satelliteCameraPlan, MAX_ALTITUDE } from './camera'

it('samples the selected SGP4 path smoothly and toggles geometry without stopping motion', () => {
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn(() => 1),
  )
  const cancel = vi.fn()
  vi.stubGlobal('cancelAnimationFrame', cancel)
  let now = Date.parse(satelliteFixture.satellite!.propagated_at)
  const clock = vi.spyOn(Date, 'now').mockImplementation(() => now)
  const entities = new EntityCollection()
  const layer = createSatelliteLayer(entities, vi.fn())
  const orbit = {
    norad_id: '5',
    predicted: true as const,
    start_at: new Date(now).toISOString(),
    element_epoch: satelliteFixture.satellite!.element_epoch,
    points: [-30, 0, 30].map((seconds) => ({
      latitude: 20,
      longitude: 170 + seconds * 0.01,
      altitude: 500000,
      at: new Date(now + seconds * 1000).toISOString(),
    })),
  }
  try {
    layer.update([satelliteFixture], 'norad-5', null, false, orbit)
    const marker = entities.getById('atlas-satellite:norad-5')!
    const before = marker.position!.getValue(JulianDate.now())
    now += 10000
    expect(marker.position!.getValue(JulianDate.now())).not.toEqual(before)
    layer.update([satelliteFixture], 'norad-5', null, false, orbit, false)
    expect(entities.getById('atlas-orbit:future')!.show).toBe(false)
    expect(marker.position!.getValue(JulianDate.now())).toBeDefined()
    layer.update([satelliteFixture], null, null)
    expect(entities.getById('atlas-orbit:future')).toBeUndefined()
    expect(cancel).toHaveBeenCalled()
  } finally {
    layer.destroy()
    clock.mockRestore()
    vi.unstubAllGlobals()
  }
})

it('splits both directions of antimeridian crossings and avoids lone points', () => {
  const points = [160, 179, -179, -160, 170, 179].map((longitude) => ({
    longitude,
    latitude: 10,
  }))
  const segments = splitGroundTrack(points)
  expect(segments.map((s) => s.map((p) => p.longitude))).toEqual([
    [160, 179],
    [-179, -160],
    [170, 179],
  ])
  expect(splitGroundTrack([{ longitude: 10, latitude: 0 }])).toEqual([])
})
it('updates actual Cesium positions in place, selects, and removes tracks and owned markers', () => {
  const entities = new EntityCollection()
  entities.add({ id: 'aircraft-independent' })
  const layer = createSatelliteLayer(entities, vi.fn())
  const track = {
    norad_id: '5',
    predicted: true,
    start_at: satelliteFixture.observed_at,
    points: [
      { longitude: 170, latitude: 20 },
      { longitude: 175, latitude: 21 },
    ],
  }
  layer.update([satelliteFixture], 'norad-5', track)
  const marker = entities.getById('atlas-satellite:norad-5')!
  expect(marker.position?.getValue(JulianDate.now())).toEqual(
    Cartesian3.fromDegrees(170, 20, 500000),
  )
  expect(marker.point?.color?.getValue()).toEqual(Color.YELLOW)
  expect(marker.label?.show?.getValue()).toBe(true)
  expect(marker.label?.text?.getValue()).toBe(satelliteFixture.name)
  expect(marker.point?.outlineColor?.getValue()).toEqual(Color.WHITE)
  expect(layer.pick(marker.id)).toBe('norad-5')
  expect(entities.values.some((e) => e.polyline)).toBe(true)
  layer.update([{ ...satelliteFixture, longitude: 171 }], null, null)
  expect(entities.getById(marker.id)).toBe(marker)
  expect(entities.values.some((e) => e.polyline)).toBe(false)
  layer.update([], null, track)
  expect(entities.values.map((e) => e.id)).toEqual(['aircraft-independent'])
  layer.destroy()
  expect(layer.pick(marker.id)).toBeNull()
})
it('renders and reuses a bounded synthetic catalog without duplicate entities', () => {
  const entities = new EntityCollection()
  const layer = createSatelliteLayer(entities, vi.fn())
  const objects = Array.from({ length: 100 }, (_, i) => ({
    ...satelliteFixture,
    id: `test-${i}`,
  }))
  layer.update(objects, null, null)
  const first = entities.values[0]
  layer.update(
    objects.map((obj) => ({ ...obj, longitude: 172 })),
    null,
    null,
  )
  expect(entities.values).toHaveLength(100)
  expect(entities.values[0]).toBe(first)
  layer.destroy()
  expect(entities.values).toHaveLength(0)
})
it('hides previous-time positions during calculation and reuses them after completion', () => {
  const entities = new EntityCollection()
  const layer = createSatelliteLayer(entities, vi.fn())
  layer.update([satelliteFixture], null, null)
  const first = entities.values[0]
  layer.update([], null, null, true)
  expect(first.show).toBe(false)
  expect(layer.pick(first.id)).toBeNull()
  layer.update([{ ...satelliteFixture, longitude: 171 }], null, null)
  expect(entities.values[0]).toBe(first)
  expect(first.show).toBe(true)
  layer.update([], null, null)
  expect(entities.values).toHaveLength(0)
  layer.destroy()
})
it('focuses above satellite with bounded altitude and respects reduced motion', () => {
  expect(satelliteCameraPlan(satelliteFixture, true)).toMatchObject({
    altitude: 2500000,
    duration: 0,
  })
  expect(
    satelliteCameraPlan({ ...satelliteFixture, altitude: 59000000 }, false),
  ).toMatchObject({ altitude: MAX_ALTITUDE, duration: 1.2 })
  expect(
    satelliteCameraPlan({ ...satelliteFixture, altitude: NaN }, false),
  ).toBeNull()
  expect(
    satelliteCameraPlan({ ...satelliteFixture, altitude: -1 }, false),
  ).toBeNull()
})
