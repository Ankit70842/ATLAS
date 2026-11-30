import type { GlobalItem } from '../global/model'
export type ViewBounds = {
  west: number
  east: number
  south: number
  north: number
}
export type GlobalView = {
  altitude: number
  bounds?: ViewBounds
  selected?: string | null
}
export type GlobalMarker = {
  id: string
  latitude: number
  longitude: number
  items: GlobalItem[]
}
export function clusterStep(altitude: number) {
  return altitude > 5_000_000
    ? 20
    : altitude > 1_000_000
      ? 5
      : altitude > 200_000
        ? 1
        : altitude > 50_000
          ? 0.2
          : 0.025
}
export function inView(item: GlobalItem, bounds?: ViewBounds) {
  if (!bounds) return true
  return (
    item.latitude >= bounds.south &&
    item.latitude <= bounds.north &&
    (bounds.west <= bounds.east
      ? item.longitude >= bounds.west && item.longitude <= bounds.east
      : item.longitude >= bounds.west || item.longitude <= bounds.east)
  )
}
export function clusterGlobal(
  items: GlobalItem[],
  view: GlobalView,
): GlobalMarker[] {
  const step = clusterStep(view.altitude),
    buckets = new Map<string, GlobalItem[]>()
  const singles: GlobalMarker[] = []
  for (const item of items) {
    if (
      !Number.isFinite(item.latitude) ||
      !Number.isFinite(item.longitude) ||
      Math.abs(item.latitude) > 90 ||
      Math.abs(item.longitude) > 180
    )
      continue
    if (item.id === view.selected) {
      singles.push({
        id: item.id,
        latitude: item.latitude,
        longitude: item.longitude,
        items: [item],
      })
      continue
    }
    if (!inView(item, view.bounds)) continue
    if (item.kind === 'hazards') {
      singles.push({
        id: item.id,
        latitude: item.latitude,
        longitude: item.longitude,
        items: [item],
      })
      continue
    }
    const longitude = ((item.longitude + 180) % 360) - 180
    const key = `${item.kind}:${item.event?.category ?? ''}:${step}:${Math.floor((item.latitude + 90) / step)}:${Math.floor((longitude + 180) / step)}`
    const list = buckets.get(key)
    if (list) list.push(item)
    else buckets.set(key, [item])
  }
  const result = Array.from(buckets, ([key, list]) => ({
    id: list.length === 1 ? list[0].id : `cluster:${key}`,
    latitude: list.reduce((a, i) => a + i.latitude, 0) / list.length,
    longitude:
      list.reduce((a, i) => a + (((i.longitude + 180) % 360) - 180), 0) /
      list.length,
    items: list,
  }))
  return [...result, ...singles]
}
