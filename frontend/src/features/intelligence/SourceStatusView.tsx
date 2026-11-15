import { useEffect, useRef, useState } from 'react'
import { intelligenceRequest, type Snapshot } from './api'

export function SourceStatusView() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  async function load(refresh = false, initial = false) {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    if (!initial) {
      setLoading(true)
      setError('')
    }
    try {
      const result = await intelligenceRequest(controller.signal, refresh)
      if (!controller.signal.aborted) setSnapshot(result)
    } catch {
      if (!controller.signal.aborted)
        setError(
          'Source status unavailable. Try again later; refresh may be cooling down.',
        )
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }
  useEffect(() => {
    const timer = setTimeout(() => void load(false, true), 0)
    return () => {
      clearTimeout(timer)
      request.current?.abort()
    }
  }, [])
  const stale = snapshot?.stale
  return (
    <section className="notice" aria-label="Data-source status">
      <div>
        <h3>Data-source status</h3>
        <p>No live provider configured.</p>
        <div role="status">
          {loading
            ? 'Loading source status...'
            : error ||
              (snapshot?.source.status === 'unconfigured' ? (
                'No data provider enabled.'
              ) : (
                <>
                  <p>
                    {snapshot?.source.demo
                      ? 'Fixture/demo data ... synthetic, never live intelligence.'
                      : 'Configured provider'}
                  </p>
                  <p>
                    {snapshot?.source.status === 'error'
                      ? 'Provider error'
                      : snapshot?.last_success_at
                        ? stale
                          ? 'Stale data'
                          : 'Fresh snapshot (ingestion time)'
                        : 'Not refreshed'}
                    {stale && snapshot?.source.status === 'error'
                      ? ' ... Stale data'
                      : ''}
                  </p>
                  <p>
                    {snapshot?.total === 0
                      ? 'Empty snapshot.'
                      : `${snapshot?.total} objects cached. Globe markers are unavailable.`}
                  </p>
                  {snapshot?.last_success_at && (
                    <p>Last successful refresh: {snapshot.last_success_at}</p>
                  )}
                </>
              ))}
        </div>
        <button
          className="button secondary"
          aria-disabled={loading}
          onClick={() => {
            if (!loading) void load()
          }}
        >
          Check status
        </button>
        {snapshot?.source.demo && (
          <button
            className="button secondary"
            aria-disabled={loading}
            onClick={() => {
              if (!loading) void load(true)
            }}
          >
            Refresh demonstration
          </button>
        )}
      </div>
    </section>
  )
}
