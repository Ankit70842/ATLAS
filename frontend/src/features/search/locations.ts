export type Location = {
  name: string
  latitude: number
  longitude: number
  viewAltitude?: number
  focusOnly?: boolean
}

export function validLocation(value: unknown): value is Location {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return (
    typeof item.name === 'string' &&
    item.name.trim().length > 0 &&
    item.name.length <= 300 &&
    typeof item.latitude === 'number' &&
    Number.isFinite(item.latitude) &&
    Math.abs(item.latitude) <= 90 &&
    typeof item.longitude === 'number' &&
    Number.isFinite(item.longitude) &&
    Math.abs(item.longitude) <= 180
  )
}

export function parseCoordinates(input: string): Location | null {
  const match =
    /^\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*,\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*$/.exec(
      input,
    )
  if (!match) return null
  const latitude = Number(match[1]),
    longitude = Number(match[2])
  const location = { name: `${latitude}, ${longitude}`, latitude, longitude }
  return validLocation(location) ? location : null
}

export function readLocations(key: string): Location[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(data)
      ? data
          .filter(validLocation)
          .filter(
            (item, index, all) =>
              all.findIndex(
                (candidate) =>
                  candidate.latitude === item.latitude &&
                  candidate.longitude === item.longitude,
              ) === index,
          )
          .slice(0, 20)
      : []
  } catch {
    return []
  }
}

export function saveLocations(key: string, items: Location[]): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(items.slice(0, 20)))
    return true
  } catch {
    return false
  }
}

export function insertLocation(
  items: Location[],
  location: Location,
): Location[] {
  return [
    location,
    ...items.filter(
      (item) =>
        item.latitude !== location.latitude ||
        item.longitude !== location.longitude,
    ),
  ].slice(0, 20)
}
