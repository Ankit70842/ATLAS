export type Preferences = {
  imagery: 'offline' | 'blue-marble' | 'sentinel' | 'osm' | 'ion'
  terrain?: boolean
  sidebar: 'auto' | 'expanded' | 'compact'
  motion: 'system' | 'reduce'
  density: 'comfortable' | 'compact'
}

export const preferenceKey = 'atlas.preferences.v1'
export const defaults: Preferences = {
  imagery: 'blue-marble',
  sidebar: 'auto',
  motion: 'system',
  density: 'comfortable',
}

export function validatePreferences(value: unknown): Preferences {
  if (!value || typeof value !== 'object') return { ...defaults }
  const record = value as Record<string, unknown>
  return {
    ...(record.terrain === true ? { terrain: true } : {}),
    imagery:
      record.imagery === 'offline' ||
      record.imagery === 'osm' ||
      record.imagery === 'ion' ||
      record.imagery === 'sentinel' ||
      record.imagery === 'blue-marble'
        ? record.imagery
        : defaults.imagery,
    sidebar:
      record.sidebar === 'expanded' || record.sidebar === 'compact'
        ? record.sidebar
        : defaults.sidebar,
    motion: record.motion === 'reduce' ? 'reduce' : defaults.motion,
    density: record.density === 'compact' ? 'compact' : defaults.density,
  }
}

export function readPreferences(): {
  preferences: Preferences
  storageAvailable: boolean
} {
  try {
    if (typeof window === 'undefined')
      return { preferences: { ...defaults }, storageAvailable: true }
    const stored = localStorage.getItem(preferenceKey)
    return {
      preferences: stored
        ? validatePreferences(JSON.parse(stored))
        : { ...defaults },
      storageAvailable: true,
    }
  } catch {
    return { preferences: { ...defaults }, storageAvailable: false }
  }
}
