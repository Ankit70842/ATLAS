import { useEffect, useRef, useState } from 'react'
import { libraryRequest, type StorageStatus } from './api'
export function StorageControls() {
  const [status, setStatus] = useState<StorageStatus | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState(false)
  const request = useRef<AbortController | null>(null)
  useEffect(() => {
    const c = new AbortController()
    request.current = c
    void libraryRequest<StorageStatus>('/status', { signal: c.signal })
      .then(setStatus)
      .catch((e: unknown) => {
        if (!c.signal.aborted)
          setError(e instanceof Error ? e.message : 'Storage unavailable')
      })
    return () => c.abort()
  }, [])
  async function update(path: string, init: RequestInit) {
    setBusy(true)
    setError('')
    try {
      const next = await libraryRequest<StorageStatus>(path, {
        ...init,
        signal: request.current?.signal,
      })
      if (request.current?.signal.aborted) return
      setStatus(next)
      setConfirm(false)
      if (path === '/history')
        window.dispatchEvent(new Event('atlas-library-cleared'))
    } catch (e) {
      if (!request.current?.signal.aborted)
        setError(e instanceof Error ? e.message : 'Storage unavailable')
    } finally {
      if (!request.current?.signal.aborted) setBusy(false)
    }
  }
  return (
    <details className="library-storage">
      <summary>Local tracking storage</summary>
      <p>
        History is recorded only while ATLAS receives permitted data. Saved data
        is historical; watchlists do not request providers. No credentials are
        stored here.
      </p>
      {error && <p role="alert">{error}</p>}
      {status?.error && (
        <p role="alert">Last storage warning: {status.error}</p>
      )}
      {!status && !error && <p role="status">Loading local storage...</p>}
      {status && (
        <>
          <p>
            {status.records} records; {status.elements} GP element versions;{' '}
            {(status.bytes / 1048576).toFixed(2)} MiB /{' '}
            {status.max_bytes / 1048576} MiB maximum. Up to{' '}
            {status.max_records.toLocaleString()} records.
          </p>
          <p className="storage-path">{status.path}</p>
          <p>{status.policy}</p>
          <label>
            Retain history{' '}
            <select
              aria-label="History retention"
              disabled={busy}
              value={status.hours}
              onChange={(e) =>
                void update('/retention', {
                  method: 'PUT',
                  body: JSON.stringify({ hours: Number(e.target.value) }),
                })
              }
            >
              {[1, 24, 72, 168].map((h) => (
                <option value={h} key={h}>
                  {h} hours
                </option>
              ))}
            </select>
          </label>
          <p>
            Oldest records are removed automatically. Investigation references
            can expire. Clearing history removes observations and GP metadata;
            watchlists and investigation notes remain. Newly received data may
            be recorded again.
          </p>
          {!confirm ? (
            <button
              className="button secondary"
              onClick={() => setConfirm(true)}
            >
              Clear History
            </button>
          ) : (
            <div role="group" aria-label="Confirm clear history">
              <p>Delete all retained observations and predictions?</p>
              <button
                className="button secondary"
                disabled={busy}
                onClick={() => void update('/history', { method: 'DELETE' })}
              >
                Delete retained history
              </button>
              <button
                className="button secondary"
                onClick={() => setConfirm(false)}
              >
                Cancel
              </button>
            </div>
          )}
        </>
      )}
    </details>
  )
}
