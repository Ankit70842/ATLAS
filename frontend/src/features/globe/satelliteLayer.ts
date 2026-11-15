import { markerScale, selectionLabel } from './markerStyle'
import {
  Cartesian3,
  Color,
  ConstantPositionProperty,
  ConstantProperty,
  PolylineDashMaterialProperty,
  type EntityCollection,
} from 'cesium'
import type { IntelligenceObject } from '../intelligence/api'
import type { GroundTrack } from '../intelligence/satellites'

export function splitGroundTrack(points: GroundTrack['points']) {
  const segments: GroundTrack['points'][] = []
  for (const point of points) {
    const current = segments.at(-1)
    if (!current || Math.abs(point.longitude - current.at(-1)!.longitude) > 180)
      segments.push([point])
    else current.push(point)
  }
  return segments.filter((segment) => segment.length > 1)
}
export function createSatelliteLayer(
  entities: EntityCollection,
  render: () => void,
) {
  const owned = new Set<string>()
  const tracks: string[] = []
  let previousTrack: GroundTrack | null = null
  function clearTrack() {
    for (const id of tracks) entities.removeById(id)
    tracks.length = 0
  }
  function update(
    objects: IntelligenceObject[],
    selected: string | null,
    track: GroundTrack | null,
    pending = false,
  ) {
    const keep = new Set<string>()
    entities.suspendEvents()
    try {
      for (const obj of objects) {
        const id = `atlas-satellite:${obj.id}`
        keep.add(id)
        let entity = entities.getById(id)
        if (!entity) {
          entity = entities.add({
            id,
            label: selectionLabel(),
            point: {
              pixelSize: 9,
              outlineWidth: 2,
              outlineColor: Color.BLACK,
              scaleByDistance: markerScale(),
            },
          })
          owned.add(id)
        }
        entity.label!.text = new ConstantProperty(obj.name)
        entity.label!.show = new ConstantProperty(obj.id === selected)
        entity.point!.outlineColor = new ConstantProperty(
          obj.id === selected ? Color.WHITE : Color.BLACK,
        )
        entity.show = true
        const position = Cartesian3.fromDegrees(
          obj.longitude,
          obj.latitude,
          obj.altitude ?? 0,
        )
        if (entity.position instanceof ConstantPositionProperty)
          entity.position.setValue(position)
        else entity.position = new ConstantPositionProperty(position)
        entity.point!.color = new ConstantProperty(
          obj.id === selected
            ? Color.YELLOW
            : obj.satellite?.element_stale
              ? Color.ORANGE
              : Color.MAGENTA,
        )
        entity.point!.pixelSize = new ConstantProperty(
          obj.id === selected ? 13 : 9,
        )
      }
      for (const id of owned)
        if (!keep.has(id)) {
          if (pending) {
            // Retain allocation while computing; never show a previous-time position.
            const entity = entities.getById(id)
            if (entity) entity.show = false
          } else {
            entities.removeById(id)
            owned.delete(id)
          }
        }
      const shownTrack = objects.some(
        (obj) =>
          obj.id === selected && obj.satellite?.norad_id === track?.norad_id,
      )
        ? track
        : null
      if (shownTrack !== previousTrack) {
        clearTrack()
        previousTrack = shownTrack
        if (shownTrack)
          splitGroundTrack(shownTrack.points).forEach((points, index) => {
            const id = `atlas-predicted-track:${index}`
            entities.add({
              id,
              polyline: {
                positions: points.map((point) =>
                  Cartesian3.fromDegrees(point.longitude, point.latitude, 100),
                ),
                width: 2,
                material: new PolylineDashMaterialProperty({
                  color: Color.MAGENTA,
                }),
              },
            })
            tracks.push(id)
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
      owned.has(id) && entities.getById(id)?.show
        ? id.slice('atlas-satellite:'.length)
        : null,
    destroy: () => {
      for (const id of owned) entities.removeById(id)
      owned.clear()
      clearTrack()
      previousTrack = null
      render()
    },
  }
}
