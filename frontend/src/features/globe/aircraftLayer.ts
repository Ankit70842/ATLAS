import { markerScale, selectionLabel } from './markerStyle'
import {
  Cartesian3,
  Color,
  ConstantPositionProperty,
  ConstantProperty,
  type EntityCollection,
} from 'cesium'
import type { IntelligenceObject } from '../intelligence/api'
import { aircraftKey, observationStale } from '../intelligence/aircraft'

const marker = (shape: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="${shape}" fill="white" stroke="#07111c" stroke-width="1.5"/></svg>`)}`
const arrow = marker('M12 2 21 21 12 17 3 21Z')
const unknown = marker('M12 3 21 12 12 21 3 12Z')
export const headingRotation = (heading: number | null) =>
  heading === null ? 0 : (-heading * Math.PI) / 180

export function createAircraftLayer(
  entities: EntityCollection,
  render: () => void,
) {
  const owned = new Map<string, string>()
  function update(
    objects: IntelligenceObject[],
    selected: string | null,
    now: number,
  ) {
    const keep = new Set<string>()
    entities.suspendEvents()
    try {
      for (const obj of objects) {
        const key = aircraftKey(obj)
        keep.add(key)
        const id = `atlas-aircraft:${key}`
        let entity = entities.getById(id)
        if (!entity) {
          entity = entities.add({
            id,
            label: selectionLabel(),
            billboard: {
              scaleByDistance: markerScale(),
              width: 24,
              height: 24,
              alignedAxis: Cartesian3.UNIT_Z,
            },
          })
          owned.set(key, id)
        }
        entity.position = new ConstantPositionProperty(
          Cartesian3.fromDegrees(
            obj.longitude,
            obj.latitude,
            Math.max(0, obj.altitude ?? 0),
          ),
        )
        entity.label!.text = new ConstantProperty(obj.name)
        entity.label!.show = new ConstantProperty(key === selected)
        const billboard = entity.billboard!
        billboard.image = new ConstantProperty(
          obj.heading === null ? unknown : arrow,
        )
        billboard.rotation = new ConstantProperty(headingRotation(obj.heading))
        billboard.color = new ConstantProperty(
          key === selected
            ? Color.YELLOW
            : observationStale(obj, now)
              ? Color.ORANGE
              : Color.CYAN,
        )
        billboard.scale = new ConstantProperty(key === selected ? 1.4 : 1)
      }
      for (const [key, id] of owned)
        if (!keep.has(key)) {
          entities.removeById(id)
          owned.delete(key)
        }
    } finally {
      entities.resumeEvents()
    }
    render()
  }
  return {
    update,
    pick: (id: string) =>
      [...owned].find(([, entityId]) => id === entityId)?.[0] ?? null,
    destroy: () => {
      for (const id of owned.values()) entities.removeById(id)
      owned.clear()
      render()
    },
  }
}
