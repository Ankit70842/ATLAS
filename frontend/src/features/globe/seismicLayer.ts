import {
  BoundingSphere,
  Cartesian2,
  Cartesian3,
  Color,
  ConstantPositionProperty,
  ConstantProperty,
  CustomDataSource,
  HeadingPitchRange,
  HeightReference,
  HorizontalOrigin,
  VerticalOrigin,
  LabelStyle,
  type Entity,
  type Viewer,
} from 'cesium'
import type { SeismicEvent } from '../intelligence/seismic'

export function seismicStyle(magnitude: number | null) {
  return {
    size: magnitude === null ? 7 : Math.max(6, Math.min(24, 6 + 2 * magnitude)),
    color:
      magnitude === null
        ? Color.GRAY
        : magnitude < 3
          ? Color.DODGERBLUE
          : magnitude < 5
            ? Color.ORANGE
            : Color.RED,
  }
}
export type SeismicPick =
  { kind: 'event'; id: string } | { kind: 'cluster'; ids: string[] }
export function preferredSeismicPick(hits: (SeismicPick | null)[]) {
  return (
    hits.find((hit) => hit?.kind === 'cluster') ??
    hits.find((hit) => hit?.kind === 'event') ??
    null
  )
}
export function createSeismicLayer(
  viewer: Pick<Viewer, 'dataSources' | 'entities' | 'camera' | 'scene'>,
) {
  const source = new CustomDataSource('ATLAS earthquakes')
  source.clustering.enabled = true
  source.clustering.pixelRange = 35
  source.clustering.minimumClusterSize = 3
  source.clustering.clusterLabels = false
  source.clustering.clusterBillboards = false
  const render = () => viewer.scene.requestRender()
  const records = new Map<string, SeismicEvent>()
  let destroyed = false,
    selectedEntity: Entity | undefined
  const added = viewer.dataSources.add(source)
  void added.then(() => {
    if (viewer.dataSources.isDestroyed()) return
    if (destroyed) viewer.dataSources.remove(source, true)
    else render()
  })
  const removeCluster = source.clustering.clusterEvent.addEventListener(
    (entities, cluster) => {
      const ids = entities.map((entity) => entity.id)
      const tag = { seismicCluster: ids }
      cluster.billboard.show = false
      cluster.point.show = true
      cluster.point.pixelSize = 22
      cluster.point.color = Color.CYAN
      cluster.point.outlineColor = Color.BLACK
      cluster.point.outlineWidth = 2
      cluster.point.id = tag
      cluster.label.show = true
      cluster.label.text = String(ids.length)
      cluster.label.fillColor = Color.WHITE
      cluster.label.outlineColor = Color.BLACK
      cluster.label.outlineWidth = 2
      cluster.label.style = LabelStyle.FILL_AND_OUTLINE
      cluster.label.horizontalOrigin = HorizontalOrigin.CENTER
      cluster.label.verticalOrigin = VerticalOrigin.BOTTOM
      cluster.label.font = 'bold 13px sans-serif'
      cluster.label.pixelOffset = new Cartesian2(0, -12)
      cluster.label.id = tag
    },
  )
  const setClustering = () => {
    const next = viewer.camera.positionCartographic.height >= 80000
    if (source.clustering.enabled !== next) {
      source.clustering.enabled = next
      render()
    }
  }
  const removeCamera = viewer.camera.changed.addEventListener(setClustering)
  setClustering()
  function style(entity: Entity, event: SeismicEvent, selected: boolean) {
    const { size, color } = seismicStyle(event.magnitude)
    const position = Cartesian3.fromDegrees(
      event.longitude,
      event.latitude,
      1000,
    )
    if (entity.position instanceof ConstantPositionProperty)
      entity.position.setValue(position)
    else entity.position = new ConstantPositionProperty(position)
    entity.point!.outlineColor = new ConstantProperty(
      selected ? Color.WHITE : Color.BLACK,
    )
    entity.point!.pixelSize = new ConstantProperty(selected ? size + 4 : size)
    entity.point!.color = new ConstantProperty(selected ? Color.YELLOW : color)
  }
  return {
    source,
    update(events: SeismicEvent[], selected: string | null) {
      if (destroyed) return
      records.clear()
      for (const event of events.slice(0, 1000))
        records.set(`atlas-seismic:${event.id}`, event)
      source.entities.suspendEvents()
      viewer.entities.suspendEvents()
      try {
        const selectedKey = selected ? `atlas-seismic:${selected}` : null
        if (selectedEntity && selectedEntity.id !== selectedKey) {
          viewer.entities.remove(selectedEntity)
          selectedEntity = undefined
        }
        for (const entity of [...source.entities.values])
          if (!records.has(entity.id) || entity.id === selectedKey)
            source.entities.remove(entity)
        for (const [id, event] of records) {
          const target = id === selectedKey ? viewer.entities : source.entities
          const entity =
            target.getById(id) ??
            target.add({
              id,
              point: {
                outlineColor: Color.BLACK,
                outlineWidth: 2,
                heightReference: HeightReference.CLAMP_TO_GROUND,
              },
            })
          if (id === selectedKey) selectedEntity = entity
          style(entity, event, id === selectedKey)
        }
        if (selectedEntity && !records.has(selectedEntity.id)) {
          viewer.entities.remove(selectedEntity)
          selectedEntity = undefined
        }
      } finally {
        source.entities.resumeEvents()
        viewer.entities.resumeEvents()
      }
      render()
    },
    pick(value: unknown): SeismicPick | null {
      if (!value || typeof value !== 'object') return null
      const candidate = value as { id?: unknown; seismicCluster?: unknown }
      if (Array.isArray(candidate.seismicCluster)) {
        const ids = candidate.seismicCluster.filter(
          (id): id is string => typeof id === 'string' && records.has(id),
        )
        return ids.length ? { kind: 'cluster', ids } : null
      }
      return typeof candidate.id === 'string' && records.has(candidate.id)
        ? { kind: 'event', id: records.get(candidate.id)!.id }
        : null
    },
    zoom(ids: string[], reducedMotion: boolean) {
      const points = ids.flatMap((id) => {
        const event = records.get(id)
        return event
          ? [Cartesian3.fromDegrees(event.longitude, event.latitude, 1000)]
          : []
      })
      if (points.length === 0 || destroyed) return
      const sphere = BoundingSphere.fromPoints(points)
      viewer.camera.cancelFlight()
      viewer.camera.flyToBoundingSphere(sphere, {
        offset: new HeadingPitchRange(
          0,
          -Math.PI / 2,
          Math.max(15000, sphere.radius * 3),
        ),
        duration: reducedMotion ? 0 : 0.5,
      })
      render()
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      removeCluster()
      removeCamera()
      source.entities.removeAll()
      records.clear()
      if (selectedEntity) viewer.entities.remove(selectedEntity)
      viewer.dataSources.remove(source, true)
      source.clustering.destroy()
      render()
    },
  }
}
