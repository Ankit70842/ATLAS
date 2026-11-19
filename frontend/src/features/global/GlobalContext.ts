import { createContext, useContext } from 'react'
import type { GlobalItem, GlobalKind, GlobalSnapshot } from './model'
export type GlobalState = {
  enabled: Record<GlobalKind, boolean>
  snapshots: Partial<Record<GlobalKind, GlobalSnapshot>>
  loading: Partial<Record<GlobalKind, boolean>>
  errors: Partial<Record<GlobalKind, string>>
  visible: GlobalItem[]
  selection: GlobalItem | null
  focus: GlobalItem | null
  area: { latitude: number; longitude: number }
  toggle: (kind: GlobalKind, value: boolean) => void
  loadArea: () => void
  refreshHazards: () => void
  select: (id: string | null) => void
  locate: (item: GlobalItem) => void
}
export const GlobalContext = createContext<GlobalState | null>(null)
export const useGlobalLayers = () => useContext(GlobalContext)
