import { createContext, useContext } from 'react'
import type { GlobalItem, GlobalKind, GlobalSnapshot } from './model'
import type { CameraEntry, Place } from './explore'
import type { Location } from '../search/locations'
import type { EventsState } from '../events/useEvents'
import type { WorldEvent } from '../events/model'
export type GlobalState = {
  news?: EventsState
  openEvent?: (event: WorldEvent, fly?: boolean) => void
  enabled: Record<GlobalKind, boolean>
  snapshots: Partial<Record<GlobalKind, GlobalSnapshot>>
  loading: Partial<Record<GlobalKind, boolean>>
  errors: Partial<Record<GlobalKind, string>>
  visible: GlobalItem[]
  selection: GlobalItem | null
  focus: GlobalItem | null
  area: { latitude: number; longitude: number }
  catalog: GlobalItem[]
  cameras: CameraEntry[]
  places: Place[]
  indexStatus: string
  context: Location | null
  regionOnly: boolean
  hazardCategory: string
  setRegionOnly: (value: boolean) => void
  setHazardCategory: (value: string) => void
  explore: (point: Location) => void
  returnToRegion: () => void
  toggle: (kind: GlobalKind, value: boolean) => void
  loadArea: () => void
  refreshHazards: () => void
  select: (id: string | null) => void
  locate: (item: GlobalItem) => void
}
export const GlobalContext = createContext<GlobalState | null>(null)
export const useGlobalLayers = () => useContext(GlobalContext)
