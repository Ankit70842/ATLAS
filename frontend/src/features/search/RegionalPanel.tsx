import { useMemo, useState } from 'react'
import { useTimeline } from '../timeline/useTimeline'
import {
  exportAllowed,
  inside,
  makeExport,
  regionError,
  summarize,
  type Region,
  type Result,
} from './investigation'
import type { useInvestigation } from './useInvestigation'
import { ResultList } from './ResultList'
import './investigation.css'

export function RegionalPanel({
  region,
  onRegion,
  onDraw,
  onFocus,
  data,
  onSelect,
}: {
  region: Region | null
  onRegion: (region: Region | null) => void
  onDraw: () => void
  onFocus: () => void
  data: ReturnType<typeof useInvestigation>
  onSelect: (row: Result) => void
}) {
  const timeline = useTimeline()
  const [bounds, setBounds] = useState<Record<keyof Region, string>>(() => ({
    south: String(region?.south ?? -60),
    north: String(region?.north ?? 80),
    west: String(region?.west ?? -180),
    east: String(region?.east ?? 180),
  }))
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [visibleOnly, setVisibleOnly] = useState(true)
  const [page, setPage] = useState(0)
  const analyzed = useMemo(
    () =>
      region
        ? data.rows.filter(
            (row) =>
              inside(region, row) &&
              row.filtered &&
              (!visibleOnly || row.visible),
          )
        : [],
    [region, data.rows, visibleOnly],
  )
  const restricted = analyzed.some((row) => !exportAllowed(row))
  const maxPage = Math.max(0, Math.ceil(analyzed.length / 50) - 1)
  const currentPage = Math.min(page, maxPage)
  function download(format: 'csv' | 'geojson') {
    if (!region) return
    try {
      const text = makeExport(analyzed, format, {
        region,
        selectedTime:
          timeline?.clock.mode === 'historical'
            ? new Date(timeline.clock.at).toISOString()
            : 'Live/current available snapshots',
        mode: timeline?.clock.mode ?? 'live',
        eventWindowSeconds: (timeline?.eventWindow ?? 0) / 1000,
      })
      const url = URL.createObjectURL(
        new Blob([text], {
          type:
            format === 'csv'
              ? 'text/csv;charset=utf-8'
              : 'application/geo+json',
        }),
      )
      const a = document.createElement('a')
      a.href = url
      a.download = `atlas-region.${format}`
      document.body.append(a)
      a.click()
      a.remove()
      // Browser has captured the URL before it is released; no retained timer.
      URL.revokeObjectURL(url)
      setNotice(
        `Exported ${analyzed.length} available records as ${format.toUpperCase()}.`,
      )
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Export unavailable.')
    }
  }
  return (
    <div className="regional-panel">
      <p>
        Investigate available snapshots only. Counts do not imply activity,
        safety or risk.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (Object.values(bounds).some((value) => value.trim() === '')) {
            setError('Enter all four bounds.')
            return
          }
          const next = Object.fromEntries(
            Object.entries(bounds).map(([k, v]) => [k, Number(v)]),
          ) as Region
          const invalid = regionError(next)
          setError(invalid)
          setNotice('')
          if (!invalid) {
            onRegion(next)
            setPage(0)
          }
        }}
      >
        <fieldset>
          <legend>Manual region bounds (degrees)</legend>
          <div className="region-bounds">
            {(['south', 'north', 'west', 'east'] as const).map((key) => (
              <label key={key}>
                {key}
                <input
                  type="number"
                  step="any"
                  min={key === 'south' || key === 'north' ? -90 : -180}
                  max={key === 'south' || key === 'north' ? 90 : 180}
                  required
                  value={bounds[key]}
                  onChange={(event) =>
                    setBounds({ ...bounds, [key]: event.target.value })
                  }
                />
              </label>
            ))}
          </div>
        </fieldset>
        <p>
          West greater than east crosses the antimeridian. Polar bounds may
          reach ±90°. Whole-world bounds are allowed: queries scan only bounded
          local data.
        </p>
        <div className="region-actions">
          <button className="button secondary" type="submit">
            Apply bounds
          </button>
          <button className="button secondary" type="button" onClick={onDraw}>
            Select rectangle on globe
          </button>
        </div>
      </form>
      <div role="alert">{error}</div>
      <p role="status">{notice}</p>
      {region ? (
        <>
          <h3>
            Region: {Number(region.south.toFixed(4))}° to{' '}
            {Number(region.north.toFixed(4))}° latitude;{' '}
            {Number(region.west.toFixed(4))}° to{' '}
            {Number(region.east.toFixed(4))}° longitude
          </h3>
          <div className="region-actions">
            <button className="button secondary" onClick={onFocus}>
              Focus region
            </button>
            <button
              className="button secondary"
              onClick={() => {
                onRegion(null)
                setError('')
                setNotice('')
              }}
            >
              Clear region
            </button>
          </div>
          <p>
            Selected time:{' '}
            {timeline?.clock.mode === 'historical'
              ? new Date(timeline.clock.at).toISOString()
              : 'Live/current snapshots (not continuously tracked)'}
            {timeline?.clock.mode === 'historical' &&
              ` · Earthquake trailing window: ${timeline.eventWindow / 60000} minutes`}
          </p>
          <p>
            Observations use retained samples and existing hold limits;
            satellites are supported SGP4 predictions; earthquakes use
            occurrence times; weather requires genuine timestamped validity.
            Gaps stay unavailable.
          </p>
          <label>
            <input
              type="checkbox"
              checked={visibleOnly}
              onChange={(event) => {
                setVisibleOnly(event.target.checked)
                setPage(0)
              }}
            />{' '}
            Analyze visible layers only
          </label>
          <p>
            {visibleOnly
              ? 'Hidden layers excluded from matching results and export.'
              : 'Hidden layers included where retained records exist.'}{' '}
            Existing layer filters always apply. Total counts precede filters;
            filtered counts ignore visibility.
          </p>
          <div className="region-summary">
            {data.layers.map((layer) => {
              const count = summarize(data.rows, region, layer.category)
              const included = data.rows.filter(
                (r) => r.category === layer.category && inside(region, r),
              )
              return (
                <section
                  key={layer.category}
                  aria-label={`${layer.category} regional summary`}
                >
                  <h4>
                    {layer.category === 'weather'
                      ? 'Weather samples (not events)'
                      : layer.category}
                  </h4>
                  <p>
                    {count.total
                      ? `Total available ${count.total} · Matching filters ${count.filtered} · Visible ${count.visible}`
                      : 'Unavailable regional coverage: no retained samples / events at this time.'}
                  </p>
                  <p>
                    {layer.source} ·{' '}
                    {layer.demo ? 'DEMO synthetic' : 'Real source / unchecked'}{' '}
                    · {layer.status} ·{' '}
                    {layer.enabled ? 'Layer enabled' : 'Layer hidden'}
                  </p>
                  <p>
                    {layer.stale
                      ? 'Freshness warning: stale or unavailable source.'
                      : included.length
                        ? [...new Set(included.map((r) => r.freshness))].join(
                            ' · ',
                          )
                        : 'Freshness unavailable.'}
                  </p>
                  <p>{layer.coverage}</p>
                </section>
              )
            })}
          </div>
          <p>
            Coverage is incomplete and bounded by loaded snapshots / history
            retention; zero matching filters does not establish zero activity.{' '}
            {timeline?.history?.truncated
              ? 'History result limit reached.'
              : ''}
          </p>
          <h3>Matching results ({analyzed.length})</h3>
          {analyzed.length ? (
            <ResultList
              rows={analyzed.slice(currentPage * 50, (currentPage + 1) * 50)}
              onSelect={onSelect}
            />
          ) : (
            <p>
              No available results under the current time, filters and
              visibility scope.
            </p>
          )}
          {maxPage > 0 && (
            <div className="region-actions">
              <button
                disabled={currentPage === 0}
                onClick={() => setPage(currentPage - 1)}
              >
                Previous results
              </button>
              <span>
                Page {currentPage + 1} / {maxPage + 1}
              </span>
              <button
                disabled={currentPage === maxPage}
                onClick={() => setPage(currentPage + 1)}
              >
                Next results
              </button>
            </div>
          )}
          <p>
            Export: maximum 1000 records / 2 MiB. Synthetic fixtures and
            public-domain USGS catalog only. Real aircraft, vessels, orbital and
            weather exports are disabled pending redistribution review. Exports
            include attribution and timestamp semantics.
          </p>
          {restricted && (
            <p role="status">
              Export disabled: matching results include restricted or unreviewed
              provider data. Narrow layer filters or visibility to eligible
              records.
            </p>
          )}
          <div className="region-actions">
            {(['csv', 'geojson'] as const).map((format) => (
              <button
                className="button secondary"
                key={format}
                disabled={
                  !analyzed.length || analyzed.length > 1000 || restricted
                }
                onClick={() => download(format)}
              >
                Export {format.toUpperCase()}
              </button>
            ))}
          </div>
        </>
      ) : (
        <p>
          No region selected. Apply bounds or select two corners on the globe.
        </p>
      )}
    </div>
  )
}
