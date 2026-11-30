import { useEffect, useMemo, useRef, useState } from 'react'
import { IconButton } from '../../components/ui'
import { Icon } from '../../components/Icon'
import { useDataMode } from '../intelligence/DataModeContext'
import { useGlobalLayers } from '../global/GlobalContext'
import { safeSourceUrl } from '../global/model'
import { validLocation, type Location } from './locations'
import type { Result } from './investigation'
import { buildSearchIndex, querySearch, type SearchRow } from './unified'
export function UnifiedSearch({
  intelligence = [],
  onSelect,
  onResultSelect,
  recents = [],
}: {
  intelligence?: Result[]
  onSelect?: (p: Location) => void
  onResultSelect?: (r: Result) => void
  recents?: Location[]
}) {
  const global = useGlobalLayers()!,
    mode = useDataMode()?.mode
  const [query, setQuery] = useState(''),
    [places, setPlaces] = useState<Location[]>([]),
    [notice, setNotice] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const catalog = useMemo(
    () => [
      ...global.catalog,
      ...(mode === 'demo' ? [] : (global.snapshots.hazards?.items ?? [])),
    ],
    [global.catalog, global.snapshots.hazards, mode],
  )
  const referenceIndex = useMemo(
    () =>
      buildSearchIndex(
        catalog,
        global.places,
        global.cameras,
        [],
        global.news?.filtered,
      ),
    [catalog, global.places, global.cameras, global.news?.filtered],
  )
  const index = useMemo(
    () => [...referenceIndex, ...buildSearchIndex([], [], [], intelligence)],
    [referenceIndex, intelligence],
  )
  const rows = useMemo(() => querySearch(index, query), [index, query])
  const displayed: SearchRow[] = [
    ...places.map((p, i) => ({
      id: 'geocode:' + i,
      group: 'Locations',
      label: p.name,
      detail: 'OpenCage / OpenStreetMap · place result',
      text: '',
      location: p,
    })),
    ...rows,
  ]
  const groups = [...new Set(displayed.map((r) => r.group))]
  function select(row: SearchRow) {
    if (row.event) global.openEvent?.(row.event, true)
    else if (row.reference) global.locate(row.reference)
    else if (row.intelligence) onResultSelect?.(row.intelligence)
    else if (row.location) onSelect?.(row.location)
  }
  async function remote() {
    request.current?.abort()
    setPlaces([])
    if (mode === 'offline') {
      setNotice(
        'Offline: local catalogs, available observations, coordinates and saved locations only.',
      )
      return
    }
    if (!query.trim()) return
    const controller = new AbortController()
    request.current = controller
    setNotice('Looking up optional place provider…')
    const timer = setTimeout(() => controller.abort(), 12000)
    try {
      const response = await fetch(
        `/api/geocode?q=${encodeURIComponent(query.trim())}`,
        { signal: controller.signal },
      )
      const data = await response.json()
      if (controller.signal.aborted) return
      if (!response.ok)
        throw Error(
          typeof data.detail === 'string'
            ? data.detail
            : 'Place provider unavailable',
        )
      setPlaces(
        Array.isArray(data.results) ? data.results.filter(validLocation) : [],
      )
      setNotice(
        'Local results remain available. OpenCage / © OpenStreetMap contributors.',
      )
    } catch {
      if (request.current === controller)
        setNotice(
          'Optional place provider unavailable or timed out. Use local results or coordinates.',
        )
    } finally {
      clearTimeout(timer)
    }
  }
  return (
    <div className="search-panel unified-search">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (displayed.length)
            document
              .querySelector<HTMLButtonElement>('.unified-results button')
              ?.focus()
          else void remote()
        }}
      >
        <label className="sr-only" htmlFor="unified-query">
          Search locations or objects
        </label>
        <div className="search-field">
          <Icon name="search" />
          <input
            id="unified-query"
            type="search"
            maxLength={200}
            placeholder="Place, airport, callsign, NORAD ID, camera…"
            value={query}
            onChange={(e) => {
              request.current?.abort()
              setQuery(e.target.value)
              setPlaces([])
              setNotice('')
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                document
                  .querySelector<HTMLButtonElement>('.unified-results button')
                  ?.focus()
              }
            }}
          />
          {query && (
            <IconButton
              icon="close"
              label="Clear search"
              onClick={() => {
                request.current?.abort()
                setQuery('')
                setPlaces([])
                setNotice('')
                document.getElementById('unified-query')?.focus()
              }}
            />
          )}
          <button className="button secondary" type="submit">
            Search
          </button>
        </div>
      </form>
      <p className="panel-intro">
        Local catalogs and loaded intelligence · grouped by type. Arrow keys
        navigate; Enter selects. Coordinates support offline navigation. No
        provider request while typing.
      </p>
      <div
        className="unified-results location-list"
        role="region"
        aria-label="Search results"
        onKeyDown={(e) => {
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
          const buttons = Array.from(
              e.currentTarget.querySelectorAll<HTMLButtonElement>(
                'button,a[href]',
              ),
            ),
            at = buttons.indexOf(document.activeElement as HTMLButtonElement)
          const next =
            e.key === 'Home'
              ? 0
              : e.key === 'End'
                ? buttons.length - 1
                : Math.max(
                    0,
                    Math.min(
                      buttons.length - 1,
                      at + (e.key === 'ArrowDown' ? 1 : -1),
                    ),
                  )
          e.preventDefault()
          buttons[next]?.focus()
        }}
      >
        {groups.map((group) => (
          <section key={group} aria-label={`${group} results`}>
            <h3>{group}</h3>
            {displayed
              .filter((r) => r.group === group)
              .map((row) =>
                row.directory ? (
                  <a
                    className="location-result"
                    key={row.id}
                    href={safeSourceUrl(row.directory.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <strong>↗ {row.label}</strong>
                    <span>{row.detail}</span>
                  </a>
                ) : (
                  <button
                    className="location-result"
                    type="button"
                    key={row.id}
                    onClick={() => select(row)}
                  >
                    <strong>
                      <Icon
                        name={
                          row.group === 'Aircraft' || row.group === 'Airports'
                            ? 'plane'
                            : row.group === 'Satellite predictions'
                              ? 'satellite'
                              : row.group === 'Earthquakes'
                                ? 'seismic'
                                : 'globe'
                        }
                      />
                      {row.label}
                    </strong>
                    <span>{row.detail}</span>
                  </button>
                ),
              )}
          </section>
        ))}
        {query && !displayed.length && (
          <p role="status">
            No available local matches. Try a code, another name, coordinates,
            or the optional place lookup. Missing observations do not imply zero
            activity.
          </p>
        )}
        {!query && (
          <>
            {global.indexStatus}
            <h3>Recent locations</h3>
            {recents.map((p) => (
              <button
                key={`${p.latitude}/${p.longitude}`}
                className="location-result"
                onClick={() => onSelect?.(p)}
              >
                {p.name}
              </button>
            ))}
          </>
        )}
      </div>
      <p>{displayed.length} matches shown (maximum 60 local results).</p>
      <button className="text-button" onClick={() => void remote()}>
        Look up additional place names
      </button>
      {notice && <p role="status">{notice}</p>}
      <p className="panel-footnote">
        Optional place lookup:{' '}
        <a href="https://opencagedata.com" target="_blank" rel="noreferrer">
          OpenCage
        </a>{' '}
        /{' '}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          © OpenStreetMap contributors
        </a>{' '}
        · development/testing only.
      </p>
    </div>
  )
}
