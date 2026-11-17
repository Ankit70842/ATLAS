import { markerScale, selectionLabel } from './markerStyle'
import {
  Cartesian3,
  Cartographic,
  Math as CesiumMath,
  Color,
  ConstantPositionProperty,
  ConstantProperty,
  JulianDate,
  type EntityCollection,
} from 'cesium'
import type { IntelligenceObject } from '../intelligence/api'
import { aircraftKey, observationStale } from '../intelligence/aircraft'

const marker = (shape: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="${shape}" fill="white" stroke="#07111c" stroke-width="1.5"/></svg>`)}`
const arrow = marker(
  'M12 1 14 3 14 9 22 14 22 17 14 14 14 19 17 21 17 23 12 21 7 23 7 21 10 19 10 14 2 17 2 14 10 9 10 3Z',
)
const unknown = marker('M12 3 21 12 12 21 3 12Z')
export const headingRotation = (heading: number | null) =>
  heading === null ? 0 : (-heading * Math.PI) / 180

// A visual arrival tween between two real, consecutive observations only.
// Never extrapolate, bridge stale gaps or animate historical samples.
export function canTransition(
  previous: IntelligenceObject,
  next: IntelligenceObject,
  now: number,
) {
  const elapsed =
    (Date.parse(next.observed_at) - Date.parse(previous.observed_at)) / 1000
  if (
    elapsed <= 0 ||
    elapsed > 240 ||
    observationStale(next, now) ||
    now - Date.parse(previous.observed_at) > 300000
  )
    return false
  const from = Cartesian3.fromDegrees(
    previous.longitude,
    previous.latitude,
    previous.altitude ?? 0,
  )
  const to = Cartesian3.fromDegrees(
    next.longitude,
    next.latitude,
    next.altitude ?? 0,
  )
  return (
    Number.isFinite(elapsed) &&
    Cartesian3.distance(from, to) <= elapsed * 400 + 1000
  )
}

export function createAircraftLayer(
  entities: EntityCollection,
  render: () => void,
) {
  const owned = new Map<string, string>()
  const records = new Map<string, IntelligenceObject>()
  const tweens = new Map<
    string,
    {
      from: Cartesian3
      to: Cartesian3
      start: number
      headingFrom: number
      headingTo: number
    }
  >()
  let frame: number | undefined
  function animate() {
    frame = undefined
    const now = performance.now()
    for (const [key, tween] of tweens) {
      const entity = entities.getById(owned.get(key)!)
      if (!entity) {
        tweens.delete(key)
        continue
      }
      const fraction = Math.min(1, (now - tween.start) / 650)
      const a = Cartographic.fromCartesian(tween.from),
        b = Cartographic.fromCartesian(tween.to)
      const delta = CesiumMath.negativePiToPi(b.longitude - a.longitude)
      const position =
        fraction === 1
          ? tween.to
          : Cartesian3.fromRadians(
              a.longitude + delta * fraction,
              a.latitude + (b.latitude - a.latitude) * fraction,
              a.height + (b.height - a.height) * fraction,
            )
      if (entity.position instanceof ConstantPositionProperty)
        entity.position.setValue(position)
      else entity.position = new ConstantPositionProperty(position)
      const turn = ((tween.headingTo - tween.headingFrom + 540) % 360) - 180
      entity.billboard!.rotation = new ConstantProperty(
        headingRotation(tween.headingFrom + turn * fraction),
      )
      if (fraction === 1) tweens.delete(key)
    }
    render()
    if (tweens.size) frame = requestAnimationFrame(animate)
  }
  function update(
    objects: IntelligenceObject[],
    selected: string | null,
    now: number,
    smooth = false,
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
        const previous = records.get(key)
        const target = Cartesian3.fromDegrees(
          obj.longitude,
          obj.latitude,
          Math.max(0, obj.altitude ?? 0),
        )
        if (
          !smooth ||
          !previous ||
          previous.observed_at !== obj.observed_at ||
          previous.latitude !== obj.latitude ||
          previous.longitude !== obj.longitude ||
          previous.altitude !== obj.altitude
        ) {
          const from = entity.position?.getValue(JulianDate.now())
          if (smooth && previous && from && canTransition(previous, obj, now)) {
            tweens.set(key, {
              from,
              to: target,
              start: performance.now(),
              headingFrom: previous.heading ?? obj.heading ?? 0,
              headingTo: obj.heading ?? previous.heading ?? 0,
            })
          } else {
            tweens.delete(key)
            entity.position = new ConstantPositionProperty(target)
          }
        }
        records.set(key, obj)
        entity.label!.text = new ConstantProperty(obj.name)
        entity.label!.show = new ConstantProperty(key === selected)
        const billboard = entity.billboard!
        billboard.image = new ConstantProperty(
          obj.heading === null ? unknown : arrow,
        )
        if (!tweens.has(key))
          billboard.rotation = new ConstantProperty(
            headingRotation(obj.heading),
          )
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
          records.delete(key)
          tweens.delete(key)
        }
    } finally {
      entities.resumeEvents()
    }
    if (tweens.size && frame === undefined)
      frame = requestAnimationFrame(animate)
    render()
  }
  return {
    update,
    pick: (id: string) =>
      [...owned].find(([, entityId]) => id === entityId)?.[0] ?? null,
    destroy: () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
      tweens.clear()
      records.clear()
      for (const id of owned.values()) entities.removeById(id)
      owned.clear()
      render()
    },
  }
}
