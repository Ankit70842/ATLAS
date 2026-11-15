import {
  Cartesian2,
  Cartesian3,
  Cartographic,
  Color,
  Math as CesiumMath,
  Rectangle,
  type Viewer,
} from 'cesium'
import { regionError, type Region } from '../search/investigation'

// Two corner taps work with mouse, touch, and pen without a drawing framework.
export function createRegionLayer(viewer: Viewer) {
  let callback: ((region: Region) => void) | null = null
  let first: { latitude: number; longitude: number } | null = null
  let restoreInputs: boolean | null = null
  function select(next: typeof callback) {
    const control = viewer.scene.screenSpaceCameraController
    if (restoreInputs !== null) control.enableInputs = restoreInputs
    restoreInputs = null
    callback = next
    first = null
    viewer.entities.removeById('atlas-region-first-corner')
    viewer.scene.requestRender()
    if (next) {
      viewer.camera.cancelFlight()
      restoreInputs = control.enableInputs
      control.enableInputs = false
    }
  }
  function update(
    region: Region | null,
    focus: boolean,
    reducedMotion: boolean,
  ) {
    viewer.entities.removeById('atlas-investigation-region')
    if (region && !regionError(region)) {
      const rectangle = Rectangle.fromDegrees(
        region.west,
        region.south,
        region.east,
        region.north,
      )
      viewer.entities.add({
        id: 'atlas-investigation-region',
        rectangle: {
          coordinates: rectangle,
          material: Color.CYAN.withAlpha(0.12),
          outline: true,
          outlineColor: Color.CYAN,
          height: 0,
        },
      })
      if (focus) {
        viewer.camera.cancelFlight()
        viewer.camera.flyTo({
          destination: rectangle,
          duration: reducedMotion ? 0 : 0.55,
        })
      }
    }
    viewer.scene.requestRender()
  }
  return {
    select,
    update,
    pick(position: Cartesian2) {
      if (!callback) return false
      const picked = viewer.camera.pickEllipsoid(
        position,
        viewer.scene.globe.ellipsoid,
      )
      if (!picked) return true
      const cartographic = Cartographic.fromCartesian(picked)
      const point = {
        latitude: CesiumMath.toDegrees(cartographic.latitude),
        longitude: CesiumMath.toDegrees(cartographic.longitude),
      }
      if (!first) {
        first = point
        viewer.entities.add({
          id: 'atlas-region-first-corner',
          position: Cartesian3.fromDegrees(point.longitude, point.latitude),
          point: {
            pixelSize: 9,
            color: Color.CYAN,
            outlineColor: Color.BLACK,
            outlineWidth: 2,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          },
        })
        viewer.scene.requestRender()
        return true
      }
      let west = Math.min(first.longitude, point.longitude),
        east = Math.max(first.longitude, point.longitude)
      if (east - west > 180) [west, east] = [east, west]
      const region = {
        south: Math.min(first.latitude, point.latitude),
        north: Math.max(first.latitude, point.latitude),
        west,
        east,
      }
      if (!regionError(region)) {
        const complete = callback
        select(null)
        complete(region)
      }
      return true
    },
    destroy() {
      select(null)
      viewer.entities.removeById('atlas-investigation-region')
    },
  }
}
