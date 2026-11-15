import {
  Cartesian2,
  Cartesian3,
  Ellipsoid,
  EntityCollection,
  Rectangle,
  type Viewer,
} from 'cesium'
import { expect, it, vi } from 'vitest'
import { createRegionLayer } from './regionLayer'

function setup() {
  const entities = new EntityCollection()
  entities.add({ id: 'unrelated' })
  const control = { enableInputs: true }
  const flyTo = vi.fn(),
    pick = vi.fn()
  const viewer = {
    entities,
    camera: { cancelFlight: vi.fn(), flyTo, pickEllipsoid: pick },
    scene: {
      screenSpaceCameraController: control,
      requestRender: vi.fn(),
      globe: { ellipsoid: Ellipsoid.WGS84 },
    },
  } as unknown as Viewer
  return { layer: createRegionLayer(viewer), entities, control, flyTo, pick }
}
it('selects a dateline rectangle, ignores sky picks, restores camera controls and owns only its overlay', () => {
  const { layer, entities, control, pick, flyTo } = setup()
  const selected = vi.fn()
  layer.select(selected)
  expect(control.enableInputs).toBe(false)
  pick
    .mockReturnValueOnce(undefined)
    .mockReturnValueOnce(Cartesian3.fromDegrees(170, -10))
    .mockReturnValueOnce(Cartesian3.fromDegrees(-175, 20))
  expect(layer.pick(new Cartesian2())).toBe(true)
  layer.pick(new Cartesian2())
  layer.pick(new Cartesian2())
  expect(selected).toHaveBeenCalledOnce()
  const region = selected.mock.calls[0][0]
  expect(region.west).toBeCloseTo(170)
  expect(region.east).toBeCloseTo(-175)
  expect(control.enableInputs).toBe(true)
  expect(layer.pick(new Cartesian2())).toBe(false)
  layer.update(region, true, true)
  expect(flyTo).toHaveBeenCalledWith(
    expect.objectContaining({
      destination: expect.any(Rectangle),
      duration: 0,
    }),
  )
  expect(entities.values).toHaveLength(2)
  layer.update(null, false, false)
  expect(entities.values.map((e) => e.id)).toEqual(['unrelated'])
  control.enableInputs = false
  layer.select(selected)
  layer.destroy()
  expect(control.enableInputs).toBe(false)
  expect(entities.values.map((e) => e.id)).toEqual(['unrelated'])
})
it('cancels an unfinished selection and does not accept degenerate corners', () => {
  const { layer, control, pick } = setup(),
    selected = vi.fn()
  pick.mockReturnValue(Cartesian3.fromDegrees(10, 10))
  layer.select(selected)
  layer.pick(new Cartesian2())
  layer.pick(new Cartesian2())
  expect(selected).not.toHaveBeenCalled()
  layer.select(null)
  expect(control.enableInputs).toBe(true)
  expect(layer.pick(new Cartesian2())).toBe(false)
  layer.destroy()
})
