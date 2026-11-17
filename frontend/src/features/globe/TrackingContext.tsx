import { createContext, useContext, useState, type ReactNode } from 'react'
export type FollowTarget = {
  kind: 'aircraft' | 'satellite'
  key: string
  perspective: 'above' | 'behind'
}
function useStateValue() {
  const [target, setTarget] = useState<FollowTarget | null>(null)
  const [message, setMessage] = useState('')
  const [overview, setOverview] = useState(0)
  return {
    target,
    message,
    overview,
    start: (value: FollowTarget) => {
      setMessage('')
      setTarget(value)
    },
    stop: (reason = 'Follow stopped. Camera preserved.') => {
      setTarget(null)
      setMessage(reason)
    },
    home: () => {
      setTarget(null)
      setMessage('Overview')
      setOverview((v) => v + 1)
    },
  }
}
const Context = createContext<ReturnType<typeof useStateValue> | null>(null)
// Context and hook share this small provider module.
// eslint-disable-next-line react-refresh/only-export-components
export const useTracking = () => useContext(Context)
export function TrackingProvider({ children }: { children: ReactNode }) {
  return <Context.Provider value={useStateValue()}>{children}</Context.Provider>
}
