import {
  Cartesian3,
  Cartographic,
  Color,
  EntityCollection,
  JulianDate,
} from 'cesium'
import { expect, it, vi } from 'vitest'
import {
  createAircraftLayer,
  headingRotation,
  canTransition,
} from './aircraftLayer'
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

it('only tweens consecutive, fresh observations within physically bounded distances', () => {
  const at = Date.parse(aircraftFixture.observed_at)
  const next = {
    ...aircraftFixture,
    observed_at: new Date(at + 10000).toISOString(),
    longitude: aircraftFixture.longitude + 0.01,
  }
  expect(canTransition(aircraftFixture, next, at + 10000)).toBe(true)
  expect(canTransition(aircraftFixture, next, at + 90000)).toBe(false)
  expect(canTransition(next, aircraftFixture, at + 10000)).toBe(false)
  expect(
    canTransition(aircraftFixture, { ...next, longitude: 100 }, at + 10000),
  ).toBe(false)
  expect(
    canTransition(
      aircraftFixture,
      { ...next, observed_at: new Date(at + 241000).toISOString() },
      at + 241000,
    ),
  ).toBe(false)
})

it('finishes at the actual observation, never extrapolates, and cancels owned animation on destroy', () => {
  const callbacks = new Map<number, FrameRequestCallback>()
  let id = 0
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    callbacks.set(++id, callback)
    return id
  })
  const cancel = vi.fn((key: number) => callbacks.delete(key))
  vi.stubGlobal('cancelAnimationFrame', cancel)
  let now = 0
  const timer = vi.spyOn(performance, 'now').mockImplementation(() => now)
  const entities = new EntityCollection()
  const layer = createAircraftLayer(entities, vi.fn())
  const at = Date.parse(aircraftFixture.observed_at)
  const next = {
    ...aircraftFixture,
    observed_at: new Date(at + 10000).toISOString(),
    longitude: 8.51,
  }
  try {
    layer.update([aircraftFixture], null, at, true)
    const entity = entities.values[0]
    layer.update([next], null, at + 10000, true)
    expect(callbacks.size).toBe(1)
    const tick = () => {
      const [key, fn] = [...callbacks][0]
      callbacks.delete(key)
      fn(now)
    }
    now = 325
    tick()
    const middle = entity.position!.getValue(JulianDate.now())!
    expect(middle).not.toEqual(Cartesian3.fromDegrees(8.5, 47.4, 10000))
    now = 650
    tick()
    expect(entity.position!.getValue(JulianDate.now())).toEqual(
      Cartesian3.fromDegrees(8.51, 47.4, 10000),
    )
    expect(callbacks.size).toBe(0)
    layer.update(
      [
        {
          ...next,
          observed_at: new Date(at + 20000).toISOString(),
          longitude: 8.52,
        },
      ],
      null,
      at + 20000,
      true,
    )
    layer.destroy()
    expect(cancel).toHaveBeenCalled()
    expect(callbacks.size).toBe(0)
    expect(entities.values).toHaveLength(0)
  } finally {
    layer.destroy()
    timer.mockRestore()
    vi.unstubAllGlobals()
  }
})

it('takes the short longitude and heading paths across both wrap boundaries', () => {
  let callback: FrameRequestCallback | undefined
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => {
    callback = fn
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  let now = 0
  const timer = vi.spyOn(performance, 'now').mockImplementation(() => now)
  const entities = new EntityCollection(),
    layer = createAircraftLayer(entities, vi.fn())
  const at = Date.parse(aircraftFixture.observed_at)
  const previous = { ...aircraftFixture, longitude: 179.99, heading: 350 }
  const next = {
    ...previous,
    longitude: -179.99,
    heading: 10,
    observed_at: new Date(at + 10000).toISOString(),
  }
  try {
    layer.update([previous], null, at, true)
    layer.update([next], null, at + 10000, true)
    now = 325
    callback!(now)
    const entity = entities.values[0]
    const cartographic = Cartographic.fromCartesian(
      entity.position!.getValue(JulianDate.now())!,
    )
    expect(Math.abs(cartographic.longitude)).toBeCloseTo(Math.PI, 5)
    expect(entity.billboard!.rotation!.getValue(JulianDate.now())).toBeCloseTo(
      -Math.PI * 2,
      5,
    )
    expect(cartographic.height).toBeCloseTo(10000, 3)
  } finally {
    layer.destroy()
    timer.mockRestore()
    vi.unstubAllGlobals()
  }
})
