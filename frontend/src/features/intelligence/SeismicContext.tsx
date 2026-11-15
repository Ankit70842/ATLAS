import type { ReactNode } from 'react'
import { SeismicContext, useSeismicState } from './useSeismic'
export function SeismicProvider({ children }: { children: ReactNode }) {
  const state = useSeismicState()
  return (
    <SeismicContext.Provider value={state}>{children}</SeismicContext.Provider>
  )
}
