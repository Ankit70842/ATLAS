import { useEffect, useRef, useState } from 'react'
import type { IntelligenceObject } from '../intelligence/api'
import { useAircraft } from '../intelligence/useAircraft'
import { useSatellites } from '../intelligence/useSatellites'
import { useDataMode } from '../intelligence/DataModeContext'
import { useTimeline } from '../timeline/useTimeline'
import type { Region } from '../search/investigation'
import {
  identityKey,
  identityOf,
  libraryRequest,
  permitted,
  savedHistory,
  type Identity,
  type Investigation,
  type SavedRecord,
  type StorageStatus,
  type Watchlist,
} from './api'
import './library.css'

const blank = (): Investigation => ({
  title: '',
  description: '',
  notes: '',
  identities: [],
  record_ids: [],
  region: null,
  revision: 0,
})
export function LibraryPanel({
  selected,
  region,
  onObject,
}: {
  selected: IntelligenceObject | null
  region: Region | null
  onObject: (object: IntelligenceObject, historical: boolean) => void
}) {
  const mode = useDataMode()?.mode,
    timeline = useTimeline(),
    aircraft = useAircraft(),
    satellites = useSatellites()
  const [tab, setTab] = useState('watchlists'),
    [lists, setLists] = useState<Watchlist[]>([]),
    [investigations, setInvestigations] = useState<Investigation[]>([]),
    [records, setRecords] = useState<SavedRecord[]>([]),
    [status, setStatus] = useState<StorageStatus | null>(null)
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [version, refresh] = useState(0),
    [listTitle, setListTitle] = useState(''),
    [listId, setListId] = useState(''),
    [filter, setFilter] = useState<Identity | null>(null),
    [draft, setDraft] = useState<Investigation>(blank),
    [nextPage, setNextPage] = useState<number | null>(null),
    [confirmDelete, setConfirmDelete] = useState('')
  const namespace = filter
    ? filter.source.startsWith('demo-')
      ? 'demo'
      : 'live'
    : mode === 'demo'
      ? 'demo'
      : 'live'
  const [elementInfo, setElementInfo] = useState('')
  const life = useRef<AbortController | null>(null)
  useEffect(() => {
    const c = new AbortController()
    life.current = c
    return () => c.abort()
  }, [])
  useEffect(() => {
    const c = new AbortController()
    const query = new URLSearchParams({ namespace, limit: '50' })
    if (filter) {
      query.set('category', filter.category)
      query.set('source', filter.source)
      query.set('object_id', filter.object_id)
    }
    void Promise.all([
      libraryRequest<Watchlist[]>('/watchlists', { signal: c.signal }),
      libraryRequest<Investigation[]>('/investigations', { signal: c.signal }),
      libraryRequest<SavedRecord[]>('/records?' + query, { signal: c.signal }),
      libraryRequest<StorageStatus>('/status', { signal: c.signal }),
    ])
      .then(([l, i, r, s]) => {
        if (c.signal.aborted) return
        setLists(l)
        setInvestigations(i)
        setRecords(r)
        setStatus(s)
        setNextPage(r.length === 50 ? r.at(-1)!.record_id : null)
        setError('')
        setLoading(false)
      })
      .catch((e: unknown) => {
        if (!c.signal.aborted) {
          setError(e instanceof Error ? e.message : 'Library unavailable')
          setLoading(false)
        }
      })
    return () => c.abort()
  }, [namespace, filter, version])
  async function action(work: () => Promise<unknown>, reload = true) {
    setBusy(true)
    setError('')
    try {
      await work()
      if (!life.current?.signal.aborted && reload) refresh((v) => v + 1)
    } catch (e) {
      if (!life.current?.signal.aborted)
        setError(e instanceof Error ? e.message : 'Library unavailable')
    } finally {
      if (!life.current?.signal.aborted) setBusy(false)
    }
  }
  const request = <T,>(path: string, init: RequestInit = {}) =>
    libraryRequest<T>(path, { ...init, signal: life.current?.signal })
  async function review(
    identity?: Identity,
    investigation?: Investigation,
    anchor?: number,
  ) {
    await action(async () => {
      const params = new URLSearchParams({
        namespace: identity?.source.startsWith('demo-') ? 'demo' : namespace,
      })
      if (identity) {
        params.set('category', identity.category)
        params.set('source', identity.source)
        params.set('object_id', identity.object_id)
      }
      if (anchor) params.set('before', String(anchor + 1))
      if (investigation?.id) params.set('investigation_id', investigation.id)
      const h = await savedHistory(params.toString(), life.current?.signal)
      if (!h.observations.length)
        throw new Error(
          'No retained records for this reference. Data may have expired or been cleared.',
        )
      timeline?.restore?.(h)
      onObject(h.observations[0].object, true)
    })
  }
  const available = (identity: Identity) => {
    if (timeline?.clock.mode === 'historical' || mode === 'offline') return null
    const state = identity.category === 'aircraft' ? aircraft : satellites
    if (
      !state?.enabled ||
      state.error ||
      state.snapshot?.source.status !== 'ready'
    )
      return null
    return (
      state.total.find(
        (o) =>
          o.source === identity.source &&
          (o.satellite?.norad_id ?? o.aircraft?.icao24 ?? o.id) ===
            identity.object_id &&
          (namespace === 'demo' ||
            Date.now() - Date.parse(o.observed_at) <
              (o.aircraft ? 300000 : 120000)),
      ) ?? null
    )
  }
  const candidates = new Map<string, Identity>()
  for (const o of draft.identities) candidates.set(identityKey(o), o)
  for (const l of lists)
    for (const e of l.entries) candidates.set(identityKey(e), e)
  if (selected && permitted(selected))
    candidates.set(identityKey(identityOf(selected)), identityOf(selected))
  return (
    <div className="library-panel">
      <p>
        Saved locally. Aircraft records are observations; satellite positions
        are predictions. Saved identities do not imply current availability.{' '}
        {namespace === 'demo'
          ? 'DEMO history is separate from real data.'
          : 'Showing retained live-source history.'}
      </p>
      <div role="group" aria-label="Library sections" className="library-tabs">
        {['watchlists', 'history', 'investigations'].map((t) => (
          <button
            key={t}
            className="button secondary"
            aria-pressed={tab === t}
            onClick={() => {
              setTab(t)
              setConfirmDelete('')
            }}
          >
            {t === 'watchlists'
              ? 'Watchlists'
              : t === 'history'
                ? 'History'
                : 'Investigations'}
          </button>
        ))}
      </div>
      {loading && <p role="status">Loading local library...</p>}
      {error && <p role="alert">{error}</p>}
      {status?.error && (
        <p role="alert">Last storage warning: {status.error}</p>
      )}
      {status && (
        <p className="muted">
          {status.records} stored records; retention {status.hours} hours. Reads
          here never fetch provider data.
        </p>
      )}
      <fieldset disabled={busy || loading} className="library-content">
        {tab === 'watchlists' && (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void action(async () => {
                  const id = await request<string>('/watchlists', {
                    method: 'POST',
                    body: JSON.stringify({ title: listTitle }),
                  })
                  setListId(id)
                  setListTitle('')
                })
              }}
            >
              <label>
                Watchlist name
                <input
                  maxLength={100}
                  required
                  value={listTitle}
                  onChange={(e) => setListTitle(e.target.value)}
                />
              </label>
              <button className="button secondary">Create watchlist</button>
            </form>
            {lists.length === 0 && <p>No watchlists saved yet.</p>}
            {selected && permitted(selected) && (
              <div className="library-save">
                <p>
                  Selected: {selected.name} ({selected.id})
                </p>
                <label>
                  Save in watchlist
                  <select
                    aria-label="Save in watchlist"
                    value={listId || lists[0]?.id || ''}
                    onChange={(e) => setListId(e.target.value)}
                  >
                    <option value="" disabled>
                      Choose a watchlist
                    </option>
                    {lists.map((l) => (
                      <option value={l.id} key={l.id}>
                        {l.title}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="button secondary"
                  disabled={!lists.length}
                  onClick={() =>
                    void action(() =>
                      request(`/watchlists/${listId || lists[0].id}/entries`, {
                        method: 'POST',
                        body: JSON.stringify(identityOf(selected)),
                      }),
                    )
                  }
                >
                  Save selected object
                </button>
              </div>
            )}
            {lists.map((l) => (
              <section key={l.id} className="library-item">
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    const name = new FormData(e.currentTarget).get('title')
                    void action(() =>
                      request(`/watchlists/${l.id}`, {
                        method: 'PUT',
                        body: JSON.stringify({ title: name }),
                      }),
                    )
                  }}
                >
                  <label>
                    Rename watchlist
                    <input
                      name="title"
                      aria-label={`Name for ${l.title}`}
                      key={l.title}
                      defaultValue={l.title}
                      required
                      maxLength={100}
                    />
                  </label>
                  <button className="button secondary">Rename watchlist</button>
                </form>
                {l.entries.length === 0 && <p>No saved objects.</p>}
                {l.entries.map((e) => {
                  const current = available(e)
                  return (
                    <div key={identityKey(e)} className="library-entry">
                      <strong>
                        {e.last_known?.object.name ?? e.object_id}
                      </strong>
                      <p>
                        {e.category} / {e.source} / {e.object_id}
                      </p>
                      <p>
                        {e.last_known
                          ? `Last saved ${e.category === 'satellite' ? 'prediction' : 'observation'}: ${e.last_known.object.observed_at}`
                          : 'No retained information. The identity remains saved.'}{' '}
                        {current
                          ? 'Available in current loaded data.'
                          : 'Not currently available; saved information is historical.'}
                      </p>
                      <button
                        className="button secondary"
                        disabled={!current}
                        onClick={() => current && onObject(current, false)}
                      >
                        Open current Inspector
                      </button>
                      <button
                        className="button secondary"
                        onClick={() => {
                          setFilter(e)
                          setTab('history')
                          setNextPage(null)
                        }}
                      >
                        View saved history
                      </button>
                      <button
                        className="button secondary"
                        onClick={() =>
                          void action(() =>
                            request(`/watchlists/${l.id}/entries`, {
                              method: 'DELETE',
                              body: JSON.stringify({
                                category: e.category,
                                source: e.source,
                                object_id: e.object_id,
                              }),
                            }),
                          )
                        }
                      >
                        Remove {e.object_id}
                      </button>
                    </div>
                  )
                })}
                <button
                  className="button secondary"
                  onClick={() => setConfirmDelete(l.id)}
                >
                  Delete watchlist
                </button>
                {confirmDelete === l.id && (
                  <button
                    className="button secondary"
                    onClick={() =>
                      void action(() =>
                        request(`/watchlists/${l.id}`, { method: 'DELETE' }),
                      )
                    }
                  >
                    Confirm delete watchlist
                  </button>
                )}
              </section>
            ))}
          </>
        )}
        {tab === 'history' && (
          <>
            <p>
              {filter
                ? `${filter.category} ${filter.source}/${filter.object_id}`
                : 'Most recently ingested records (50 per page).'}{' '}
              No markers are loaded until you review a bounded set.
            </p>
            <button
              className="button secondary"
              onClick={() => {
                setFilter(null)
                refresh((v) => v + 1)
              }}
            >
              All saved records
            </button>
            <button
              className="button secondary"
              disabled={!records.length}
              onClick={() => void review(filter ?? undefined)}
            >
              Review on timeline
            </button>
            {records.length === 0 && (
              <p>No retained observations or predictions in this view.</p>
            )}
            <div className="library-table">
              <table>
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Object / kind</th>
                    <th>Source time / metrics</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((r, i) => {
                    const next = records[i + 1]
                    const gap =
                      next &&
                      next.object.id === r.object.id &&
                      Date.parse(r.object.observed_at) -
                        Date.parse(next.object.observed_at) >=
                        300000
                    return (
                      <tr key={r.record_id}>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`Include record ${r.record_id}`}
                            checked={draft.record_ids.includes(r.record_id)}
                            onChange={(e) =>
                              setDraft((d) => ({
                                ...d,
                                record_ids: e.target.checked
                                  ? [...d.record_ids, r.record_id].slice(0, 100)
                                  : d.record_ids.filter(
                                      (id) => id !== r.record_id,
                                    ),
                              }))
                            }
                          />
                          <button
                            className="text-button"
                            onClick={() =>
                              void review(
                                identityOf(r.object),
                                undefined,
                                r.record_id,
                              )
                            }
                          >
                            {r.object.id}
                          </button>
                        </td>
                        <td>
                          {r.object.name}
                          <br />
                          {r.kind === 'prediction'
                            ? 'Saved SGP4 prediction, not telemetry'
                            : r.kind === 'synthetic'
                              ? 'DEMO synthetic'
                              : 'Recorded observation'}
                          <br />
                          {r.object.source}
                        </td>
                        <td>
                          {r.object.observed_at}
                          <br />
                          {r.object.latitude.toFixed(4)},{' '}
                          {r.object.longitude.toFixed(4)}
                          <br />
                          Altitude {r.object.altitude ?? 'unavailable'} m; speed{' '}
                          {r.object.speed ?? 'unavailable'} m/s
                          <br />
                          Ingested {r.ingested_at}
                          <br />
                          Freshness at collection:{' '}
                          {Date.parse(r.ingested_at) > Date.parse(r.fresh_until)
                            ? 'stale/delayed'
                            : 'within source freshness window'}
                          <br />
                          {gap && 'Observation gap: no path inferred.'}
                          <small>{r.attribution}</small>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {nextPage && (
              <button
                className="button secondary"
                onClick={() =>
                  void action(async () => {
                    const q = new URLSearchParams({
                      namespace,
                      before: String(nextPage),
                      limit: '50',
                    })
                    if (filter) {
                      q.set('category', filter.category)
                      q.set('source', filter.source)
                      q.set('object_id', filter.object_id)
                    }
                    const rows = await request<SavedRecord[]>('/records?' + q)
                    setRecords(rows)
                    setNextPage(
                      rows.length === 50 ? rows.at(-1)!.record_id : null,
                    )
                  }, false)
                }
              >
                Older records
              </button>
            )}
            <button
              className="button secondary"
              onClick={() => setTab('investigations')}
            >
              Use checked references in investigation
            </button>
            {filter?.category === 'satellite' && (
              <button
                className="button secondary"
                onClick={() =>
                  void action(async () => {
                    const rows = await request<
                      {
                        epoch: string
                        ingested_at: string
                        source: string
                        gp: Record<string, unknown>
                      }[]
                    >('/elements?object_id=' + filter.object_id)
                    setElementInfo(
                      rows
                        .map(
                          (r) =>
                            `${r.source} GP epoch ${r.epoch}; collected ${r.ingested_at}; mean motion ${String(r.gp.MEAN_MOTION)} rev/day`,
                        )
                        .join('\n') ||
                        'No archived GP metadata for this satellite.',
                    )
                  })
                }
              >
                Show saved GP metadata
              </button>
            )}
            {elementInfo && <p className="storage-path">{elementInfo}</p>}
          </>
        )}
        {tab === 'investigations' && (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void action(async () => {
                  const id = await request<string>(
                    '/investigations' + (draft.id ? '/' + draft.id : ''),
                    {
                      method: draft.id ? 'PUT' : 'POST',
                      body: JSON.stringify({
                        title: draft.title,
                        description: draft.description,
                        notes: draft.notes,
                        identities: draft.identities,
                        record_ids: draft.record_ids,
                        region: draft.region,
                        revision: draft.revision,
                        namespace: draft.namespace ?? namespace,
                      }),
                    },
                  )
                  setDraft(blank())
                  setConfirmDelete('')
                  return id
                })
              }}
            >
              <label>
                Investigation title
                <input
                  required
                  maxLength={100}
                  value={draft.title}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, title: e.target.value }))
                  }
                />
              </label>
              <label>
                Description (optional)
                <textarea
                  aria-label="Description (optional)"
                  maxLength={2000}
                  value={draft.description}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, description: e.target.value }))
                  }
                />
              </label>
              <label>
                User notes
                <textarea
                  aria-label="User notes"
                  maxLength={8000}
                  value={draft.notes}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, notes: e.target.value }))
                  }
                />
              </label>
              <p>
                {draft.record_ids.length} selected recorded references. New
                investigations with no checked references save the latest
                available sample for each selected identity. Expired or cleared
                data stays unavailable.
              </p>
              <div role="group" aria-label="Investigation objects">
                {[...candidates.values()]
                  .filter(
                    (o) =>
                      o.source.startsWith('demo-') ===
                      ((draft.namespace ?? namespace) === 'demo'),
                  )
                  .map((o) => (
                    <label key={identityKey(o)}>
                      <input
                        type="checkbox"
                        checked={draft.identities.some(
                          (i) => identityKey(i) === identityKey(o),
                        )}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            identities: e.target.checked
                              ? [...d.identities, o]
                              : d.identities.filter(
                                  (i) => identityKey(i) !== identityKey(o),
                                ),
                          }))
                        }
                      />
                      {o.category} {o.source}/{o.object_id}
                    </label>
                  ))}
              </div>
              <button
                className="button secondary"
                type="button"
                disabled={!region}
                onClick={() => setDraft((d) => ({ ...d, region }))}
              >
                Use current investigation/query region
              </button>
              {draft.region && (
                <p>
                  Saved region: {draft.region.south} to {draft.region.north} N,{' '}
                  {draft.region.west} to {draft.region.east} E.
                </p>
              )}
              <button className="button secondary">
                {draft.id
                  ? 'Save investigation changes'
                  : 'Create investigation'}
              </button>
              <button
                type="button"
                className="button secondary"
                onClick={() => setDraft(blank())}
              >
                New investigation
              </button>
            </form>
            {investigations.length === 0 && <p>No saved investigations.</p>}
            {investigations.map((i) => (
              <section className="library-item" key={i.id}>
                <h3>{i.title}</h3>
                <p>{i.description}</p>
                <p className="library-notes">{i.notes}</p>
                <p>
                  Created {i.created_at}; modified {i.modified_at}.{' '}
                  {i.record_ids.length} saved references.
                </p>
                <button
                  className="button secondary"
                  onClick={() => {
                    setDraft(i)
                  }}
                >
                  Edit investigation
                </button>
                <button
                  className="button secondary"
                  onClick={() => void review(undefined, i)}
                >
                  Review saved investigation
                </button>
                <button
                  className="button secondary"
                  onClick={() => setConfirmDelete(i.id!)}
                >
                  Delete investigation
                </button>
                {confirmDelete === i.id && (
                  <button
                    className="button secondary"
                    onClick={() =>
                      void action(() =>
                        request('/investigations/' + i.id, {
                          method: 'DELETE',
                        }),
                      )
                    }
                  >
                    Confirm delete investigation
                  </button>
                )}
              </section>
            ))}
          </>
        )}
      </fieldset>
    </div>
  )
}
