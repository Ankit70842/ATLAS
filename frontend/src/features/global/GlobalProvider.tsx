import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { telemetryStore, validPoint } from '../globe/telemetry'
import { useDataMode } from '../intelligence/DataModeContext'
import { GlobalContext } from './GlobalContext'
import type { GlobalItem, GlobalKind, GlobalSnapshot } from './model'

const kinds: GlobalKind[] = ['airports', 'ports', 'hazards']
export function GlobalProvider({ children }: { children: ReactNode }) {
  const mode = useDataMode()?.mode ?? 'offline'
  const [enabled, setEnabled] = useState({
    airports: false,
    ports: false,
    hazards: false,
  })
  const [area, setArea] = useState({ latitude: 47, longitude: 8 })
  const [revision, setRevision] = useState(0)
  const [snapshots, setSnapshots] = useState<
    Partial<Record<GlobalKind, GlobalSnapshot>>
  >({})
  const [loading, setLoading] = useState<Partial<Record<GlobalKind, boolean>>>(
    {},
  )
  const [errors, setErrors] = useState<Partial<Record<GlobalKind, string>>>({})
  const [selected, setSelected] = useState<string | null>(null)
  const [focus, setFocus] = useState<GlobalItem | null>(null)
  const key = kinds.filter((k) => enabled[k]).join(',')
  useEffect(() => {
    const controller = new AbortController()
    for (const kind of key.split(',').filter(Boolean) as GlobalKind[]) {
      const url =
        kind === 'hazards'
          ? '/api/v1/global/hazards'
          : `/api/v1/global/catalog/${kind}?latitude=${area.latitude}&longitude=${area.longitude}&span=10`
      void (async () => {
        setLoading((s) => ({ ...s, [kind]: true }))
        setErrors((s) => ({ ...s, [kind]: '' }))
        try {
          const response = await fetch(url, {
            signal: controller.signal,
            headers: { 'X-Atlas-Data-Mode': mode },
          })
          if (!response.ok) throw Error('Request failed')
          const snapshot = (await response.json()) as GlobalSnapshot
          if (!controller.signal.aborted)
            setSnapshots((s) => ({ ...s, [kind]: snapshot }))
        } catch {
          if (!controller.signal.aborted)
            setErrors((s) => ({
              ...s,
              [kind]:
                'Unavailable. Retry loading; no replacement data is shown.',
            }))
        } finally {
          if (!controller.signal.aborted)
            setLoading((s) => ({ ...s, [kind]: false }))
        }
      })()
    }
    return () => controller.abort()
  }, [key, area, mode, revision])
  const visible = useMemo(
    () =>
      kinds.flatMap((kind) => {
        if (
          !enabled[kind] ||
          loading[kind] ||
          errors[kind] ||
          (kind === 'hazards' && mode === 'demo')
        )
          return []
        const snapshot = snapshots[kind]
        if (
          kind !== 'hazards' &&
          (snapshot?.area?.latitude !== area.latitude ||
            snapshot?.area?.longitude !== area.longitude)
        )
          return []
        return snapshot?.items ?? []
      }),
    [enabled, snapshots, loading, errors, mode, area],
  )
  const selection = visible.find((item) => item.id === selected) ?? null
  return (
    <GlobalContext.Provider
      value={{
        enabled,
        snapshots,
        loading,
        errors,
        visible,
        selection,
        focus,
        area,
        toggle: (kind, value) => setEnabled((s) => ({ ...s, [kind]: value })),
        loadArea: () => {
          const state = telemetryStore.getSnapshot()
          const point = state.focus
          if (point && validPoint(point) && !state.moving && !state.following)
            setArea({
              latitude: Math.round(point.latitude * 100) / 100,
              longitude: Math.round(point.longitude * 100) / 100,
            })
        },
        refreshHazards: () => setRevision((s) => s + 1),
        select: setSelected,
        locate: (item) => {
          setSelected(item.id)
          setFocus({ ...item })
        },
      }}
    >
      {children}
    </GlobalContext.Provider>
  )
}
