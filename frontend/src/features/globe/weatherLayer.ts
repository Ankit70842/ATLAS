import {
  Cartesian3,
  Color,
  ColorMaterialProperty,
  ConstantProperty,
  ConstantPositionProperty,
  EntityCollection,
  HeightReference,
} from 'cesium'
import { temperatureColor, type WeatherPoint } from '../intelligence/weather'
export function createWeatherLayer(
  entities: EntityCollection,
  render: () => void,
) {
  const owned = new Set<string>()
  return {
    update(points: WeatherPoint[], opacity: number) {
      const keep = new Set<string>()
      entities.suspendEvents()
      try {
        points.slice(0, 9).forEach((point, index) => {
          if (
            point.temperature_c === null ||
            !Number.isFinite(point.temperature_c)
          )
            return
          const id = `atlas-weather:${index}`
          keep.add(id)
          const entity =
            entities.getById(id) ??
            entities.add({
              id,
              point: {
                heightReference: HeightReference.CLAMP_TO_GROUND,
                pixelSize: 7,
                outlineWidth: 2,
                outlineColor: Color.WHITE,
              },
              ellipse: {
                semiMajorAxis: 12000,
                semiMinorAxis: 12000,
                material: Color.WHITE,
              },
            })
          owned.add(id)
          entity.position = new ConstantPositionProperty(
            Cartesian3.fromDegrees(point.longitude, point.latitude, 2000),
          )
          entity.point!.color = new ConstantProperty(
            Color.fromCssColorString(
              temperatureColor(point.temperature_c),
            ).withAlpha(Math.max(0, Math.min(1, opacity))),
          )
          entity.point!.show = new ConstantProperty(opacity > 0)
          entity.ellipse!.material = new ColorMaterialProperty(
            Color.fromCssColorString(
              temperatureColor(point.temperature_c),
            ).withAlpha(Math.max(0, Math.min(1, opacity))),
          )
        })
        for (const id of owned)
          if (!keep.has(id)) {
            entities.removeById(id)
            owned.delete(id)
          }
      } finally {
        entities.resumeEvents()
      }
      render()
    },
    destroy() {
      for (const id of owned) entities.removeById(id)
      owned.clear()
      render()
    },
  }
}
