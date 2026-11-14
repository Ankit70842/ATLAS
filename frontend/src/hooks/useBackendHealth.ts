import { useEffect, useState } from 'react'
import { checkBackend, type HealthResult } from '../lib/health'

export type BackendHealth = HealthResult | { status: 'checking' }

export function useBackendHealth() {
  const [health, setHealth] = useState<BackendHealth>({ status: 'checking' })
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    void checkBackend(controller.signal).then((result) => {
      if (!controller.signal.aborted) setHealth(result)
    })
    return () => controller.abort()
  }, [revision])
  function retry() {
    setHealth({ status: 'checking' })
    setRevision((value) => value + 1)
  }
  return { health, retry }
}
