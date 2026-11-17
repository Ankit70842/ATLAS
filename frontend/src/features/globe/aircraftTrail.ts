import {
  Cartesian3,
  Color,
  PolylineArrowMaterialProperty,
  type EntityCollection,
} from 'cesium'
import type { IntelligenceObject } from '../intelligence/api'
export function recordedSegments(points: IntelligenceObject[]) {
  const segments: IntelligenceObject[][] = []
  for (const point of points) {
    const last = segments.at(-1)?.at(-1)
    const gap = last
      ? (Date.parse(point.observed_at) - Date.parse(last.observed_at)) / 1000
      : 0
    if (
      !last ||
      gap <= 0 ||
      // Four-minute regional polling includes provider/network latency.
      // Never bridge a five-minute outage, an implausible jump or the dateline.
      gap >= 300 ||
      Math.abs(point.longitude - last.longitude) > 180 ||
      Cartesian3.distance(
        Cartesian3.fromDegrees(point.longitude, point.latitude),
        Cartesian3.fromDegrees(last.longitude, last.latitude),
      ) >
        gap * 400 + 1000
    )
      segments.push([point])
    else segments.at(-1)!.push(point)
  }
  return segments.filter((s) => s.length > 1)
}
export function createAircraftTrail(
  entities: EntityCollection,
  render: () => void,
) {
  let ids: string[] = []
  let previous: IntelligenceObject[] | undefined
  const clear = () => {
    for (const id of ids) entities.removeById(id)
    ids = []
  }
  return {
    update: (points: IntelligenceObject[]) => {
      if (points === previous) return
      previous = points
      clear()
      recordedSegments(points).forEach((s, i) => {
        const id = `atlas-recorded-aircraft:${i}`
        entities.add({
          id,
          polyline: {
            positions: s.map((p) =>
              Cartesian3.fromDegrees(
                p.longitude,
                p.latitude,
                Math.max(0, p.altitude ?? 0),
              ),
            ),
            width: 3,
            material: new PolylineArrowMaterialProperty(Color.CYAN),
          },
        })
        ids.push(id)
      })
      render()
    },
    destroy: () => {
      clear()
      render()
    },
  }
}
