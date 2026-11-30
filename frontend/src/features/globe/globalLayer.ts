import {
  Cartesian2,
  Cartesian3,
  Color,
  ConstantPositionProperty,
  ConstantProperty,
  EntityCollection,
  HeightReference,
  LabelStyle,
  NearFarScalar,
} from 'cesium'
import { globalColors, globalNames, type GlobalItem } from '../global/model'
import { clusterGlobal, type GlobalView } from './globalClusters'
import { eventColors, eventSymbols } from '../events/model'
export function createGlobalLayer(
  entities: EntityCollection,
  render: () => void,
) {
  const owned = new Map<string, ReturnType<typeof clusterGlobal>[number]>()
  let lastItems: GlobalItem[] | null = null,
    lastView = '',
    hovered: string | null = null
  let metrics = { generationMs: 0, records: 0, markers: 0, clusters: 0 }
  return {
    update(items: GlobalItem[], view: GlobalView = { altitude: 12_500_000 }) {
      const key = JSON.stringify(view)
      if (items === lastItems && key === lastView) return
      lastItems = items
      lastView = key
      const started = performance.now(),
        markers = clusterGlobal(items, view)
      metrics = {
        generationMs: performance.now() - started,
        records: items.length,
        markers: markers.length,
        clusters: markers.filter((m) => m.items.length > 1).length,
      }
      const keep = new Set<string>()
      entities.suspendEvents()
      try {
        for (const marker of markers) {
          const id = `atlas-global:${marker.id}`,
            item = marker.items[0],
            cluster = marker.items.length > 1,
            selected = marker.id === view.selected
          keep.add(id)
          owned.set(id, marker)
          const entity =
            entities.getById(id) ??
            entities.add({
              id,
              point: { heightReference: HeightReference.CLAMP_TO_GROUND },
              label: {
                font: '12px sans-serif',
                fillColor: Color.WHITE,
                outlineColor: Color.BLACK,
                outlineWidth: 3,
                style: LabelStyle.FILL_AND_OUTLINE,
                pixelOffset: new Cartesian2(0, -16),
                scaleByDistance: new NearFarScalar(10_000, 1, 20_000_000, 0.7),
              },
            })
          entity.name = cluster
            ? `${marker.items.length} ${globalNames[item.kind]}`
            : item.name
          entity.position = new ConstantPositionProperty(
            Cartesian3.fromDegrees(marker.longitude, marker.latitude),
          )
          const hazardColor = item.detail.includes('wildfires')
            ? '#edb183'
            : item.detail.includes('floods')
              ? '#80badb'
              : item.detail.includes('severeStorms')
                ? '#b3acd9'
                : '#d8bd83'
          entity.point!.pixelSize = new ConstantProperty(
            selected
              ? 12
              : cluster
                ? Math.min(18, 8 + Math.log2(marker.items.length))
                : item.kind === 'hazards'
                  ? 9
                  : 6,
          )
          entity.point!.color = new ConstantProperty(
            selected
              ? Color.YELLOW
              : Color.fromCssColorString(
                  item.kind === 'hazards'
                    ? hazardColor
                    : item.event
                      ? eventColors[item.event.category]
                      : globalColors[item.kind],
                ),
          )
          entity.point!.outlineColor = new ConstantProperty(
            selected ? Color.WHITE : Color.BLACK,
          )
          entity.point!.outlineWidth = new ConstantProperty(selected ? 2 : 1)
          entity.label!.text = new ConstantProperty(
            cluster
              ? String(marker.items.length)
              : item.event
                ? `${eventSymbols[item.event.category]} ${item.name} · approximate ${item.event.geo_precision}`
                : item.name,
          )
          entity.label!.show = new ConstantProperty(
            cluster || selected || id === hovered,
          )
        }
        for (const id of owned.keys())
          if (!keep.has(id)) {
            entities.removeById(id)
            owned.delete(id)
          }
      } finally {
        entities.resumeEvents()
      }
      render()
    },
    pick(id: string) {
      const marker = owned.get(id)
      return marker
        ? marker.items.length === 1
          ? marker.items[0].id
          : {
              latitude: marker.latitude,
              longitude: marker.longitude,
              count: marker.items.length,
            }
        : null
    },
    hover(id: string | null) {
      if (hovered === id) return
      for (const key of [hovered, id]) {
        const entity = key ? entities.getById(key) : null
        const marker = key ? owned.get(key) : null
        if (entity?.label && marker)
          entity.label.show = new ConstantProperty(
            key === id ||
              marker.items.length > 1 ||
              marker.id === JSON.parse(lastView || '{}').selected,
          )
      }
      hovered = id
      render()
    },
    metrics: () => metrics,
    destroy() {
      for (const id of owned.keys()) entities.removeById(id)
      owned.clear()
      lastItems = null
      render()
    },
  }
}
