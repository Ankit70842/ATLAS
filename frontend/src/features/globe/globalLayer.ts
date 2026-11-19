import { Cartesian3, Color, EntityCollection, HeightReference } from 'cesium'
import { globalColors, type GlobalItem } from '../global/model'
export function createGlobalLayer(
  entities: EntityCollection,
  render: () => void,
) {
  const owned = new Set<string>()
  let previous: GlobalItem[] | null = null
  return {
    update(items: GlobalItem[]) {
      if (items === previous) return
      previous = items
      entities.suspendEvents()
      try {
        for (const id of owned) entities.removeById(id)
        owned.clear()
        for (const item of items.slice(0, 1000)) {
          if (
            !Number.isFinite(item.latitude) ||
            !Number.isFinite(item.longitude) ||
            Math.abs(item.latitude) > 90 ||
            Math.abs(item.longitude) > 180
          )
            continue
          const id = `atlas-global:${item.id}`
          if (owned.has(id)) continue
          entities.add({
            id,
            name: item.name,
            position: Cartesian3.fromDegrees(item.longitude, item.latitude),
            point: {
              pixelSize: item.kind === 'hazards' ? 9 : 6,
              color: Color.fromCssColorString(globalColors[item.kind]),
              outlineColor: Color.BLACK,
              outlineWidth: 1,
              heightReference: HeightReference.CLAMP_TO_GROUND,
            },
          })
          owned.add(id)
        }
      } finally {
        entities.resumeEvents()
      }
      render()
    },
    pick(id: string) {
      return owned.has(id) ? id.slice('atlas-global:'.length) : null
    },
    destroy() {
      for (const id of owned) entities.removeById(id)
      owned.clear()
      previous = null
      render()
    },
  }
}
