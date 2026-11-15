import type { ReactNode } from 'react'
import { MaritimeContext, useMaritimeState } from './useMaritime'
export function MaritimeProvider({ children }: { children: ReactNode }) {
  const value = useMaritimeState()
  return (
    <MaritimeContext.Provider value={value}>
      {children}
    </MaritimeContext.Provider>
  )
}
