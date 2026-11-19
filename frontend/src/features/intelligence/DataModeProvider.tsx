import { useEffect, useState, type ReactNode } from 'react'
import { configureDataClient, type DataMode } from './dataClient'
import { GlobalProvider } from '../global/GlobalProvider'
import { DataModeContext } from './DataModeContext'

function readMode(): DataMode {
  try {
    const saved = localStorage.getItem('atlas.dataMode.v1')
    if (saved === 'live' || saved === 'demo' || saved === 'offline')
      return saved
  } catch {
    /* Session-only preferences when storage is unavailable. */
  }
  return 'live'
}
export function DataModeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState(readMode)
  const [online, setOnline] = useState(() => navigator.onLine)
  const mode = preference === 'live' && !online ? 'offline' : preference
  // Configure before descendants start effects; requests capture headers at dispatch.
  configureDataClient(mode)
  useEffect(() => {
    configureDataClient(mode)
    return () => configureDataClient(null)
  }, [mode])
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  return (
    <DataModeContext.Provider
      value={{
        mode,
        preference,
        online,
        change: (next) => {
          setPreference(next)
          try {
            localStorage.setItem('atlas.dataMode.v1', next)
          } catch {
            /* Session-only. */
          }
        },
      }}
    >
      <GlobalProvider>{children}</GlobalProvider>
    </DataModeContext.Provider>
  )
}
