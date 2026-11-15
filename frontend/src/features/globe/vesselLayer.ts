import { markerScale, selectionLabel } from './markerStyle'
import {
  Cartesian3,
  Color,
  ConstantPositionProperty,
  ConstantProperty,
  type EntityCollection,
} from 'cesium'
import type { IntelligenceObject } from '../intelligence/api'
import { vesselStale, type VesselTrail } from '../intelligence/maritime'
import { headingRotation } from './aircraftLayer'

const svg = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">${body}</svg>`)}`
const ship = svg(
  '<path d="M12 1 19 9 19 19 12 23 5 19 5 9Z" fill="white" stroke="#07111c" stroke-width="1.5"/>',
)
const unknown = svg(
  '<circle cx="12" cy="12" r="7" fill="white" stroke="#07111c" stroke-width="2"/>',
)
export const vesselBearing = (obj: IntelligenceObject) =>
  obj.maritime?.true_heading_deg ?? obj.maritime?.course_deg ?? null
export function splitVesselTrail(points: VesselTrail['points']) {
  const segments: VesselTrail['points'][] = []
  let breaks = 0
  for (const point of points) {
    const current = segments.at(-1)
    const previous = current?.at(-1)
    let split = !previous
    if (previous) {
      const dt =
        (Date.parse(point.observed_at) - Date.parse(previous.observed_at)) /
        1000
      const rad = Math.PI / 180
      const dlat = (point.latitude - previous.latitude) * rad,
        dlon = (point.longitude - previous.longitude) * rad
      const a =
        Math.sin(dlat / 2) ** 2 +
        Math.cos(previous.latitude * rad) *
          Math.cos(point.latitude * rad) *
          Math.sin(dlon / 2) ** 2
      const distance = 6371008.8 * 2 * Math.asin(Math.sqrt(Math.min(1, a)))
      split =
        dt <= 0 ||
        dt > 600 ||
        distance / dt > 100 ||
        Math.abs(point.longitude - previous.longitude) > 180
      if (split) breaks++
    }
    if (split) segments.push([point])
    else current!.push(point)
  }
  return { segments: segments.filter((s) => s.length > 1), breaks }
}
export function createVesselLayer(
  entities: EntityCollection,
  render: () => void,
) {
  const owned = new Set<string>(),
    paths: string[] = []
  let previousTrail: VesselTrail | null = null
  const clearTrail = () => {
    for (const id of paths) entities.removeById(id)
    paths.length = 0
  }
  function update(
    objects: IntelligenceObject[],
    selected: string | null,
    trail: VesselTrail | null,
    now: number,
  ) {
    const keep = new Set<string>()
    entities.suspendEvents()
    try {
      for (const obj of objects) {
        const id = `atlas-vessel:${obj.id}`
        keep.add(id)
        let entity = entities.getById(id)
        if (!entity) {
          entity = entities.add({
            id,
            label: selectionLabel(),
            billboard: {
              scaleByDistance: markerScale(),
              width: 22,
              height: 22,
              alignedAxis: Cartesian3.UNIT_Z,
            },
          })
          owned.add(id)
        }
        const position = Cartesian3.fromDegrees(obj.longitude, obj.latitude, 30)
        if (entity.position instanceof ConstantPositionProperty)
          entity.position.setValue(position)
        else entity.position = new ConstantPositionProperty(position)
        entity.label!.text = new ConstantProperty(obj.name)
        entity.label!.show = new ConstantProperty(obj.id === selected)
        const bearing = vesselBearing(obj),
          billboard = entity.billboard!
        billboard.image = new ConstantProperty(
          bearing === null ? unknown : ship,
        )
        billboard.rotation = new ConstantProperty(headingRotation(bearing))
        billboard.color = new ConstantProperty(
          obj.id === selected
            ? Color.YELLOW
            : vesselStale(obj, now)
              ? Color.ORANGE
              : Color.LIME,
        )
        billboard.scale = new ConstantProperty(obj.id === selected ? 1.4 : 1)
      }
      for (const id of owned)
        if (!keep.has(id)) {
          entities.removeById(id)
          owned.delete(id)
        }
      const shown = objects.some(
        (obj) => obj.id === selected && obj.id === trail?.mmsi,
      )
        ? trail
        : null
      if (shown !== previousTrail) {
        clearTrail()
        previousTrail = shown
        if (shown)
          splitVesselTrail(shown.points).segments.forEach((points, index) => {
            const id = `atlas-vessel-trail:${index}`
            entities.add({
              id,
              polyline: {
                positions: points.map((p) =>
                  Cartesian3.fromDegrees(p.longitude, p.latitude, 30),
                ),
                width: 2,
                material: Color.LIME,
              },
            })
            paths.push(id)
          })
      }
    } finally {
      entities.resumeEvents()
    }
    render()
  }
  return {
    update,
    pick: (id: string) =>
      owned.has(id) ? id.slice('atlas-vessel:'.length) : null,
    destroy: () => {
      for (const id of owned) entities.removeById(id)
      owned.clear()
      clearTrail()
      previousTrail = null
      render()
    },
  }
}
