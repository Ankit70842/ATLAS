import { useState } from 'react'
import {
  defaults,
  preferenceKey,
  readPreferences,
  type Preferences,
} from '../lib/preferences'

export function usePreferences() {
  const [state, setState] = useState(readPreferences)
  function update(preferences: Preferences) {
    let storageAvailable = true
    try {
      localStorage.setItem(preferenceKey, JSON.stringify(preferences))
    } catch {
      storageAvailable = false
    }
    setState({ preferences, storageAvailable })
  }
  return { ...state, update, reset: () => update({ ...defaults }) }
}
