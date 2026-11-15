import type { ReactNode } from 'react'
import { AircraftContext, useAircraftState } from './useAircraft'
export function AircraftProvider({ children }: { children: ReactNode }) {
  const value = useAircraftState()
  return (
    <AircraftContext.Provider value={value}>
      {children}
    </AircraftContext.Provider>
  )
}
