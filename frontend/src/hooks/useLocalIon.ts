import { useEffect, useRef, useState } from 'react'
import { ionConfiguration } from '../features/globe/localIon'

export function useLocalIon() {
  const [revision, setRevision] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(true)
  const request = useRef<AbortController | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    request.current = controller
    const timer = setTimeout(() => controller.abort(), 5000)
    void ionConfiguration('POST', undefined, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setRevision(value.revision)
      })
      .catch(() => {
        if (request.current === controller)
          setError(
            'Protected ion configuration could not be loaded. Check the local backend or save a token below.',
          )
      })
      .finally(() => {
        clearTimeout(timer)
        if (request.current === controller) setBusy(false)
      })
    return () => {
      request.current?.abort()
      request.current = null
    }
  }, [])
  async function saveToken(token: string) {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const timer = setTimeout(() => controller.abort(), 5000)
    setBusy(true)
    setError('')
    try {
      const value = await ionConfiguration(
        token ? 'PUT' : 'DELETE',
        token,
        controller.signal,
      )
      if (!controller.signal.aborted) setRevision(value.revision)
    } catch {
      if (request.current === controller)
        setError(
          'Protected ion configuration could not be updated. The previous saved setting is retained.',
        )
      throw new Error('Protected ion configuration could not be updated.')
    } finally {
      clearTimeout(timer)
      if (request.current === controller) setBusy(false)
    }
  }
  return { revision, error, busy, saveToken }
}
