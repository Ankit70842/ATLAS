import type { ReactNode } from 'react'
import { SatelliteContext, useSatelliteState } from './useSatellites'
export function SatelliteProvider({ children }: { children: ReactNode }) {
  const value = useSatelliteState()
  return (
    <SatelliteContext.Provider value={value}>
      {children}
    </SatelliteContext.Provider>
  )
}
