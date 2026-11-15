import { useEffect, useId, useRef, useState } from 'react'
import { Icon } from '../../components/Icon'
import { IconButton, StateMessage } from '../../components/ui'
import { parseCoordinates, validLocation, type Location } from './locations'

export type SearchState =
  | { kind: 'unavailable' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }

export function SearchPanel({
  state,
  onSelect,
  recents = [],
  onClearRecents,
}: {
  state?: SearchState
  onSelect?: (location: Location) => void
  recents?: Location[]
  onClearRecents?: () => void
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Location[]>([])
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>(
    'idle',
  )
  const [message, setMessage] = useState('')
  const request = useRef<AbortController | null>(null)
  const id = useId()
  useEffect(() => () => request.current?.abort(), [])
  function cancel() {
    request.current?.abort()
    request.current = null
  }
  async function submit(event?: React.FormEvent) {
    event?.preventDefault()
    if (status === 'loading' || request.current) return
    cancel()
    const text = query.trim()
    if (!text) {
      setStatus('error')
      setMessage('Enter a location or latitude, longitude.')
      return
    }
    const coordinate = parseCoordinates(text)
    if (coordinate) {
      setResults([coordinate])
      setStatus('done')
      return
    }
    if (
      text.includes(',') &&
      text
        .split(',')
        .some((part) => /^\s*(?:[+-]?(?:\d|\.)|nan|infinity)/i.test(part))
    ) {
      setStatus('error')
      setMessage('Enter valid latitude (-90 to 90), longitude (-180 to 180).')
      return
    }
    const controller = new AbortController()
    request.current = controller
    setStatus('loading')
    let timedOut = false
    const deadline = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, 12000)
    try {
      const response = await fetch(
        `/api/geocode?q=${encodeURIComponent(text)}`,
        { signal: controller.signal },
      )
      const payload: unknown = await response.json()
      if (controller.signal.aborted) return
      if (!response.ok)
        throw new Error(
          typeof payload === 'object' &&
            payload &&
            'detail' in payload &&
            typeof payload.detail === 'string'
            ? payload.detail
            : 'Place search is unavailable.',
        )
      if (
        !payload ||
        typeof payload !== 'object' ||
        !('results' in payload) ||
        !Array.isArray(payload.results)
      )
        throw new Error('Place search returned an invalid response.')
      const data = payload as { results?: unknown }
      setResults(
        Array.isArray(data.results) ? data.results.filter(validLocation) : [],
      )
      setStatus('done')
    } catch (error) {
      if (timedOut && request.current === controller) {
        setStatus('error')
        setMessage('Place search timed out. Try again.')
      } else if (!controller.signal.aborted) {
        setStatus('error')
        setMessage(
          error instanceof Error
            ? error.message
            : 'Place search is unavailable.',
        )
      }
    } finally {
      clearTimeout(deadline)
      if (request.current === controller) request.current = null
    }
  }
  const effective =
    state?.kind === 'loading'
      ? 'loading'
      : state?.kind === 'error'
        ? 'error'
        : status
  return (
    <div className="search-panel">
      <form onSubmit={submit}>
        <label className="sr-only" htmlFor={id}>
          Search locations or objects
        </label>
        <div className="search-field">
          <Icon name="search" />
          <input
            id={id}
            type="search"
            placeholder="Location or latitude, longitude…"
            value={query}
            onChange={(event) => {
              cancel()
              setQuery(event.target.value)
              setStatus('idle')
              setResults([])
            }}
            autoComplete="off"
          />
          {query && (
            <IconButton
              label="Clear search"
              icon="close"
              onClick={() => {
                cancel()
                setQuery('')
                setResults([])
                setStatus('idle')
                document.getElementById(id)?.focus()
              }}
            />
          )}
          <button className="button secondary" type="submit">
            Search
          </button>
        </div>
      </form>
      <div role="region" aria-label="Search results" aria-live="polite">
        {effective === 'loading' ? (
          <>
            <StateMessage title="Searching" variant="loading">
              Waiting for results.
            </StateMessage>
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                cancel()
                setStatus('idle')
              }}
            >
              Cancel search
            </button>
          </>
        ) : effective === 'error' ? (
          <>
            <StateMessage title="Search unavailable" variant="error">
              {state?.kind === 'error' ? state.message : message}
            </StateMessage>
            <button
              type="button"
              className="button secondary"
              onClick={() => void submit()}
            >
              Retry search
            </button>
          </>
        ) : effective === 'done' ? (
          results.length ? (
            <div className="location-list">
              {results.map((item) => (
                <button
                  type="button"
                  className="location-result"
                  key={`${item.name}-${item.latitude}-${item.longitude}`}
                  onClick={() => onSelect?.(item)}
                >
                  <strong>{item.name}</strong>
                  <span>
                    {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <StateMessage title="No locations found">
              Try another search.
            </StateMessage>
          )
        ) : (
          <>
            <StateMessage icon="search" title="Find a location">
              Enter coordinates for offline navigation or submit a place name
              using the optional development provider.
            </StateMessage>
            {recents.length > 0 && (
              <div className="location-list">
                <div className="location-list-header">
                  <strong>Recent searches</strong>
                  <button
                    className="text-button"
                    type="button"
                    onClick={onClearRecents}
                  >
                    Clear history
                  </button>
                </div>
                {recents.map((item) => (
                  <button
                    type="button"
                    className="location-result"
                    key={`${item.latitude}-${item.longitude}`}
                    onClick={() => onSelect?.(item)}
                  >
                    <strong>{item.name}</strong>
                    <span>
                      {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      <div className="panel-footnote">
        <span>
          Place search:{' '}
          <a href="https://opencagedata.com" target="_blank" rel="noreferrer">
            OpenCage
          </a>{' '}
          testing only ·{' '}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
          >
            © OpenStreetMap contributors
          </a>
        </span>
        <span>
          <kbd>Ctrl / ⌘ K</kbd> to open
        </span>
      </div>
    </div>
  )
}
