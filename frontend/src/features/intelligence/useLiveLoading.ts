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
    let active = true
    let poll: ReturnType<typeof setTimeout> | undefined
    let flight: Promise<void> | null = null
    let debounce: ReturnType<typeof setTimeout> | undefined
    const run = (refresh: boolean) => {
      // Share local camera/poll requests; the next interval starts only after
      // completion, so it cannot arrive just before the server's cooldown ends.
      flight ??= latest.current.load(refresh).finally(() => {
        flight = null
      })
      return flight
    }
    const schedule = () => {
      if (!active || !enabled || historical || mode === 'offline') return
      poll = setTimeout(() => {
        if (document.hidden) schedule()
        else void run(true).finally(schedule)
      }, interval)
    }
    const start = setTimeout(() => {
      latest.current.reset()
      if (enabled && !historical) void run(mode !== 'offline').finally(schedule)
    }, 0)
    if (!enabled || historical) return () => clearTimeout(start)
    const camera = () => {
      if (!regionAware || mode !== 'live') return
      clearTimeout(debounce)
      debounce = setTimeout(() => {
        if (!document.hidden) void run(true)
      }, 1500)
    }
    window.addEventListener('atlas-focus', camera)
    return () => {
      active = false
      clearTimeout(start)
      clearTimeout(debounce)
      clearTimeout(poll)
      window.removeEventListener('atlas-focus', camera)
      latest.current.reset()
    }
  }, [mode, enabled, historical, interval, regionAware])
}
