import { markerScale, selectionLabel } from './markerStyle'
import {
  Cartesian3,
  SampledPositionProperty,
  CallbackPositionProperty,
  JulianDate,
  Color,
  ConstantPositionProperty,
  ConstantProperty,
  PolylineDashMaterialProperty,
  type EntityCollection,
} from 'cesium'
import type { IntelligenceObject } from '../intelligence/api'
import type { Orbit, GroundTrack } from '../intelligence/satellites'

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
  let previousOrbit: Orbit | null = null
  let orbitIds: string[] = []
  let frame: number | undefined
  let offset = 0,
    stamp = ''
  let renderedAt = 0
  const animate = (now: number) => {
    if (now - renderedAt >= 32) {
      renderedAt = now
      render()
    }
    frame = requestAnimationFrame(animate)
  }
  const clearOrbit = () => {
    for (const id of orbitIds) entities.removeById(id)
    orbitIds = []
    if (frame !== undefined) cancelAnimationFrame(frame)
    frame = undefined
  }

  function clearTrack() {
    for (const id of tracks) entities.removeById(id)
    tracks.length = 0
  }
  function update(
    objects: IntelligenceObject[],
    selected: string | null,
    track: GroundTrack | null,
    pending = false,
    orbit: Orbit | null = null,
    showOrbit = true,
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
        if (
          obj.id === selected &&
          orbit &&
          entity.position instanceof CallbackPositionProperty
        ) {
          /* sampled SGP4 display remains authoritative between samples */
        } else if (entity.position instanceof ConstantPositionProperty)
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
      const selectedObject = objects.find((o) => o.id === selected)
      const shownOrbit =
        selectedObject && orbit?.norad_id === selectedObject.satellite?.norad_id
          ? orbit
          : null
      if (shownOrbit !== previousOrbit) {
        clearOrbit()
        previousOrbit = shownOrbit
        if (shownOrbit) {
          const sampled = new SampledPositionProperty()
          for (const p of shownOrbit.points)
            sampled.addSample(
              JulianDate.fromIso8601(p.at),
              Cartesian3.fromDegrees(p.longitude, p.latitude, p.altitude),
            )
          const entity = entities.getById(`atlas-satellite:${selected}`)
          const currentStamp = selectedObject!.satellite!.propagated_at
          if (stamp !== currentStamp) {
            stamp = currentStamp
            offset =
              selectedObject!.metadata.demonstration === true
                ? Date.parse(currentStamp) - Date.now()
                : 0
          }
          if (entity)
            entity.position = new CallbackPositionProperty(
              (_time, result) =>
                sampled.getValue(
                  JulianDate.fromDate(new Date(Date.now() + offset)),
                  result,
                ),
              false,
            )
          for (const future of [false, true]) {
            const points = shownOrbit.points.filter((p) =>
              future
                ? Date.parse(p.at) >= Date.parse(shownOrbit.start_at)
                : Date.parse(p.at) <= Date.parse(shownOrbit.start_at),
            )
            if (points.length < 2) continue
            const id = `atlas-orbit:${future ? 'future' : 'past'}`
            entities.add({
              id,
              polyline: {
                positions: points.map((p) =>
                  Cartesian3.fromDegrees(p.longitude, p.latitude, p.altitude),
                ),
                width: 2,
                material: new PolylineDashMaterialProperty({
                  color: future ? Color.MAGENTA : Color.CYAN,
                }),
              },
            })
            orbitIds.push(id)
          }
          frame = requestAnimationFrame(animate)
        }
      } else if (shownOrbit && selectedObject) {
        // Preserve sampled motion when only selection/receipt state changes.
        const entity = entities.getById(`atlas-satellite:${selected}`)
        if (entity && !(entity.position instanceof CallbackPositionProperty)) {
          previousOrbit = null
        }
      }
      for (const id of orbitIds) {
        const path = entities.getById(id)
        if (path) path.show = showOrbit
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
      clearOrbit()
      previousTrack = null
      render()
    },
  }
}
