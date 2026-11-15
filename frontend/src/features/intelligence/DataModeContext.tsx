import { createContext, useContext } from 'react'
import type { DataMode } from './dataClient'
export const DataModeContext = createContext<{
  mode: DataMode
  preference: DataMode
  online: boolean
  change: (mode: DataMode) => void
} | null>(null)
export const useDataMode = () => useContext(DataModeContext)
