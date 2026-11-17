// @vitest-environment jsdom
import {
  Cartesian3,
  ConstantPositionProperty,
  EntityCollection,
  Matrix4,
  type Viewer,
} from 'cesium'
import { afterEach, expect, it, vi } from 'vitest'
import { createFollow } from './follow'
afterEach(() => vi.unstubAllGlobals())
it('follows current entity positions, zooms, and preserves the world camera on manual exit', () => {
  const callbacks = new Map<number, FrameRequestCallback>()
  let sequence = 0
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => {
    callbacks.set(++sequence, fn)
    return sequence
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => callbacks.delete(id))
  const entities = new EntityCollection()
  const entity = entities.add({
    id: 'atlas-aircraft:source/plane',
    position: Cartesian3.fromDegrees(8, 47, 10000),
  })
  const canvas = document.createElement('canvas')
  const camera = {
    cancelFlight: vi.fn(),
    lookAtTransform: vi.fn(),
    lookAt: vi.fn(),
    flyToBoundingSphere: vi.fn((_sphere, options) => options.complete()),
  }
  const report = vi.fn()
  const controller = createFollow(
    {
      entities,
      camera,
      scene: { canvas, requestRender: vi.fn() },
    } as unknown as Viewer,
    report,
  )
  const tick = (now: number) => {
    const [id, fn] = [...callbacks][0]
    callbacks.delete(id)
    fn(now)
  }
  controller.start(
    { kind: 'aircraft', key: 'source/plane', perspective: 'above' },
    true,
  )
  tick(50)
  expect(camera.lookAt).toHaveBeenCalledTimes(1)
  const next = Cartesian3.fromDegrees(8.01, 47, 10000)
  entity.position = new ConstantPositionProperty(next)
  controller.zoom(true)
  tick(100)
  expect(camera.lookAt.mock.calls.at(-1)![0]).toEqual(next)
  expect(camera.lookAt.mock.calls.at(-1)![1].range).toBe(14000)
  canvas.dispatchEvent(new Event('pointerdown'))
  expect(controller.active()).toBe(false)
  expect(camera.lookAtTransform).toHaveBeenLastCalledWith(Matrix4.IDENTITY)
  expect(callbacks.size).toBe(0)
  expect(report).toHaveBeenCalledWith(
    'Follow paused by manual camera movement.',
  )
  controller.destroy()
})
it('reports missing targets instead of running an empty follow loop', () => {
  const report = vi.fn()
  const controller = createFollow(
    {
      entities: new EntityCollection(),
      camera: { cancelFlight: vi.fn(), lookAtTransform: vi.fn() },
      scene: {
        canvas: document.createElement('canvas'),
        requestRender: vi.fn(),
      },
    } as unknown as Viewer,
    report,
  )
  controller.start(
    { kind: 'satellite', key: 'missing', perspective: 'above' },
    false,
  )
  expect(controller.active()).toBe(false)
  expect(report).toHaveBeenCalledWith('Follow stopped: position unavailable.')
  controller.destroy()
})
