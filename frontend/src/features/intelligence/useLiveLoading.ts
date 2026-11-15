import { useEffect, useRef, useState } from 'react'
import { useDataMode } from './DataModeContext'

export function useLayerEnabled(name: string, initial = true) {
  const dataMode = useDataMode()
  const [enabled, setEnabled] = useState(() => {
    if (!dataMode) return false // Isolated legacy consumers keep opt-in behavior.
    try {
      const value = localStorage.getItem(`atlas.layer.${name}.v1`)
      return value === 'true' ? true : value === 'false' ? false : initial
    } catch {
      return initial
    }
  })
  return [
    enabled,
    (next: boolean) => {
      setEnabled(next)
      try {
        localStorage.setItem(`atlas.layer.${name}.v1`, String(next))
      } catch {
        /* Session-only. */
      }
    },
  ] as const
}

export function useLiveLoading(
  enabled: boolean,
  historical: boolean,
  load: (refresh: boolean) => Promise<void>,
  reset: () => void,
  interval: number,
  regionAware = false,
) {
  const dataMode = useDataMode()
  const mode = dataMode?.mode
  const latest = useRef({ load, reset })
  useEffect(() => {
    latest.current = { load, reset }
  })
  useEffect(() => {
    if (!mode) return
    let debounce: ReturnType<typeof setTimeout> | undefined
    const start = setTimeout(() => {
      latest.current.reset()
      if (enabled && !historical) void latest.current.load(mode !== 'offline')
    }, 0)
    if (!enabled || historical) return () => clearTimeout(start)
    const poll = setInterval(() => {
      if (!document.hidden && mode !== 'offline') void latest.current.load(true)
    }, interval)
    const camera = () => {
      if (!regionAware || mode !== 'live') return
      clearTimeout(debounce)
      debounce = setTimeout(() => {
        if (!document.hidden) void latest.current.load(true)
      }, 1500)
    }
    window.addEventListener('atlas-focus', camera)
    return () => {
      clearTimeout(start)
      clearTimeout(debounce)
      clearInterval(poll)
      window.removeEventListener('atlas-focus', camera)
      latest.current.reset()
    }
  }, [mode, enabled, historical, interval, regionAware])
}
