import { useGlobalLayers } from '../global/GlobalContext'
import { categories, eventSymbols, eventTime, externalEventUrl } from './model'
import './events.css'
export function EventFeed() {
  const global = useGlobalLayers(),
    news = global?.news
  if (!global || !news || !global.enabled.events) return null
  const f = news.filters
  return (
    <details className="event-feed" open>
      <summary>
        Events feed · {news.filtered.length} matching / {news.items.length}{' '}
        retained
      </summary>
      <p>
        Reported developments, not live observations. Approximate markers.
        Unlocated stories stay in this list.
      </p>
      <div className="event-filters">
        <label>
          Search events
          <input
            type="search"
            maxLength={200}
            value={f.query}
            onChange={(e) => news.setFilters({ ...f, query: e.target.value })}
          />
        </label>
        <label>
          Category
          <select
            value={f.category}
            onChange={(e) =>
              news.setFilters({ ...f, category: e.target.value })
            }
          >
            <option value="all">All categories</option>
            {Object.entries(categories).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          Action country (FIPS)
          <select
            value={f.country}
            onChange={(e) => news.setFilters({ ...f, country: e.target.value })}
          >
            <option value="all">All / unlocated</option>
            {[...new Set(news.items.map((e) => e.country).filter(Boolean))]
              .sort()
              .map((c) => (
                <option key={c} value={c!}>
                  {c}
                </option>
              ))}
          </select>
        </label>
        <label>
          Provider
          <select
            value={f.provider}
            onChange={(e) =>
              news.setFilters({ ...f, provider: e.target.value })
            }
          >
            <option value="all">All providers</option>
            {Object.keys(news.snapshot.providers).map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <label>
          Date basis
          <select
            value={f.basis}
            onChange={(e) =>
              news.setFilters({ ...f, basis: e.target.value as typeof f.basis })
            }
          >
            <option value="discovery">Discovery / ingestion</option>
            <option value="publication">Publication (known only)</option>
            <option value="occurrence">Occurrence / geometry</option>
          </select>
        </label>
        <label>
          Recent window
          <select
            value={f.hours}
            onChange={(e) =>
              news.setFilters({ ...f, hours: Number(e.target.value) })
            }
          >
            <option value={24}>24 hours</option>
            <option value={72}>3 days</option>
            <option value={168}>7 days retained</option>
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={f.regional}
            onChange={(e) =>
              news.setFilters({ ...f, regional: e.target.checked })
            }
          />{' '}
          Within 200 km of pinned region
        </label>
      </div>
      {news.clock && (
        <p>
          Shared historical timeline: {new Date(news.clock.start).toISOString()}{' '}
          → {new Date(news.clock.at).toISOString()}. Date basis above remains
          explicit.
        </p>
      )}
      <p role="status">
        {news.loading ? 'Retrieving bounded metadata…' : news.snapshot.status}{' '}
        {news.error} {news.snapshot.storage_error}
      </p>
      <button
        className="button secondary"
        disabled={news.loading}
        onClick={news.refresh}
      >
        Refresh events / read offline cache
      </button>
      <ul className="global-results event-list">
        {news.filtered.slice(0, 100).map((event) => (
          <li key={event.id}>
            <button
              className="text-button"
              onClick={() => global.openEvent?.(event, true)}
            >
              <span aria-hidden="true">{eventSymbols[event.category]} </span>
              {event.title}
            </button>
            <small>
              {categories[event.category]} ·{' '}
              {event.location_name ?? 'Unlocated'} · {event.geo_precision}
            </small>
            <small>
              {event.provider} · {f.basis}: {eventTime(event, f.basis)} ·
              publication: {event.published_at ?? 'unknown'}
            </small>
            {event.links[0] && externalEventUrl(event.links[0].url) && (
              <a
                href={externalEventUrl(event.links[0].url)}
                target="_blank"
                rel="noopener noreferrer"
              >
                Original source ↗
              </a>
            )}
          </li>
        ))}
      </ul>
      {!news.filtered.length && (
        <p>
          No retained records match this geography and date basis. Publication
          is often unavailable; it is never replaced with discovery time.
        </p>
      )}
      {news.filtered.length > 100 && (
        <p>
          First 100 shown. Narrow the filters; all matching located records
          remain eligible for clustering.
        </p>
      )}
      <details>
        <summary>Providers, freshness and attribution</summary>
        {Object.entries(news.snapshot.providers).map(([provider, s]) => (
          <p key={provider}>
            {provider} · last success: {s.last_success_at ?? 'none'} ·{' '}
            {s.stale ? 'retained / stale' : 'recent retrieval'} · retry in{' '}
            {s.retry_after_seconds}s. {s.error}
          </p>
        ))}
        <p>
          GDELT metadata retained at most 7 days / 1,000 records / 2 MB on this
          computer. No article text or images. NASA reads the existing hazard
          cache without another request.
        </p>
        <a
          href="https://www.gdeltproject.org/"
          target="_blank"
          rel="noreferrer"
        >
          Data from the GDELT Project
        </a>
      </details>
    </details>
  )
}
