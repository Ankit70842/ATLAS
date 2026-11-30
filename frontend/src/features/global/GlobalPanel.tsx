import { useState } from 'react'
import { useDataMode } from '../intelligence/DataModeContext'
import { useGlobalLayers } from './GlobalContext'
import {
  globalColors,
  globalNames,
  safeSourceUrl,
  type GlobalItem,
  type GlobalKind,
} from './model'
import './global.css'
import { EventFeed } from '../events/EventFeed'

export function GlobalDetails({ item }: { item: GlobalItem }) {
  const hazardSnapshot = useGlobalLayers()?.snapshots.hazards
  const url = safeSourceUrl(item.url)
  return (
    <div className="inspector-content global-object-details">
      <h3>{item.name}</h3>
      <p>
        {item.kind === 'hazards'
          ? 'Approximate event geometry'
          : item.kind === 'cameras'
            ? 'Published camera mount'
            : 'Static infrastructure'}
      </p>
      <p>
        {item.kind === 'hazards'
          ? item.detail
              .split(', ')
              .map(
                (category) =>
                  ({
                    wildfires: 'Wildfire',
                    severeStorms: 'Severe storm',
                    volcanoes: 'Volcano',
                    floods: 'Flood',
                  })[category] ?? category,
              )
              .join(', ')
          : item.detail}
      </p>
      <dl className="metadata">
        <div>
          <dt>Position{item.kind === 'hazards' ? ' (approximate)' : ''}</dt>
          <dd>
            {item.latitude.toFixed(4)}°, {item.longitude.toFixed(4)}°
          </dd>
        </div>
        {item.country && (
          <div>
            <dt>Country context</dt>
            <dd>{item.country}</dd>
          </div>
        )}
        {item.country_method && (
          <div>
            <dt>Country method</dt>
            <dd>{item.country_method}</dd>
          </div>
        )}
        {item.observed_at && (
          <div>
            <dt>Geometry UTC</dt>
            <dd>
              <time dateTime={item.observed_at}>
                {new Date(item.observed_at).toLocaleString('en-GB', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                  timeZone: 'UTC',
                })}{' '}
                UTC
              </time>
            </dd>
          </div>
        )}
        {item.operator && (
          <div>
            <dt>Operator</dt>
            <dd>{item.operator}</dd>
          </div>
        )}
        {item.camera_type && (
          <div>
            <dt>Camera type</dt>
            <dd>{item.camera_type}</dd>
          </div>
        )}
        {item.availability && (
          <div>
            <dt>Availability</dt>
            <dd>{item.availability}</dd>
          </div>
        )}
        {item.validated_at && (
          <div>
            <dt>Viewer link checked</dt>
            <dd>{item.validated_at}</dd>
          </div>
        )}
      </dl>
      {item.kind === 'hazards' && (
        <p>
          Latest dated Point supplied by NASA EONET. Not an incident perimeter,
          current warning or forecast. Geometry can be old even when the feed
          was just fetched.
        </p>
      )}
      {item.kind === 'hazards' && (
        <p>
          Feed fetched: {hazardSnapshot?.last_success_at ?? 'unknown'} ·{' '}
          {hazardSnapshot?.stale
            ? 'Retained/stale metadata'
            : 'Available catalog metadata; not a live incident position'}
        </p>
      )}
      <p>
        Source: {item.source}
        {url && (
          <>
            {' '}
            ·{' '}
            <a href={url} target="_blank" rel="noopener noreferrer">
              Open source
            </a>
          </>
        )}
      </p>
    </div>
  )
}
export function GlobalPanel() {
  const global = useGlobalLayers(),
    mode = useDataMode()?.mode
  const [filter, setFilter] = useState('')
  if (!global) return null
  const row = (kind: GlobalKind) => (
    <div className="global-layer-row" key={kind}>
      <label>
        <input
          type="checkbox"
          aria-label={globalNames[kind]}
          checked={global.enabled[kind]}
          onChange={(e) => global.toggle(kind, e.target.checked)}
        />
        <span style={{ color: globalColors[kind] }}>{globalNames[kind]}</span>
        <small>
          {kind === 'events'
            ? `${global.news?.items.length ?? 0} retained reports · ${global.news?.filtered.filter((e) => e.location).length ?? 0} mapped`
            : `${global.snapshots[kind]?.items.length ?? 0} catalog records`}
        </small>
      </label>
      {global.enabled[kind] && (
        <p role="status">
          {kind === 'events'
            ? global.news?.loading
              ? 'Loading bounded metadata…'
              : global.news?.error || global.news?.snapshot.status
            : global.loading[kind]
              ? 'Loading…'
              : global.errors[kind] ||
                global.snapshots[kind]?.error ||
                global.snapshots[kind]?.status ||
                'Not loaded'}
        </p>
      )}
    </div>
  )
  return (
    <section className="global-layers" aria-label="Global intelligence layers">
      <h3>Infrastructure</h3>
      {row('airports')}
      {row('ports')}
      <h3>World events</h3>
      {row('events')}
      <EventFeed />
      {row('hazards')}
      {global.enabled.hazards && (
        <>
          <label>
            Hazard category
            <select
              aria-label="Hazard category"
              value={global.hazardCategory}
              onChange={(e) => global.setHazardCategory(e.target.value)}
            >
              <option value="all">All available</option>
              <option value="wildfires">Wildfires</option>
              <option value="severeStorms">Severe storms</option>
              <option value="volcanoes">Volcanoes</option>
              <option value="floods">Floods</option>
            </select>
          </label>
          <p>
            Approximate NASA EONET locations · latest dated Point only · not
            emergency warnings.
          </p>
          <p>
            Last fetch: {global.snapshots.hazards?.last_success_at ?? 'none'}
            {global.snapshots.hazards?.stale ? ' · retained/stale' : ''}
          </p>
          <p>
            {mode === 'offline'
              ? 'Offline: server-memory cache; cleared on restart.'
              : mode === 'demo'
                ? 'No synthetic hazard data is supplied.'
                : 'Shared 15-minute minimum upstream backoff. No background polling.'}
          </p>
        </>
      )}
      <h3>Observation</h3>
      {row('cameras')}
      <details>
        <summary>Official camera viewers and directories</summary>
        <p>
          11 geolocated GeoNet views; 22 unlocated NPS viewers; two directory
          links. Camera uptime and image freshness are unverified. No media is
          embedded or polled.
        </p>
        <label>
          Filter camera links
          <input value={filter} onChange={(e) => setFilter(e.target.value)} />
        </label>
        <ul className="global-results">
          {global.cameras
            .filter((c) =>
              (c.name + ' ' + c.detail)
                .toLowerCase()
                .includes(filter.toLowerCase()),
            )
            .map((c) => (
              <li key={c.id}>
                <a
                  href={safeSourceUrl(c.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {c.name}
                </a>
                <small>
                  {c.operator} · {c.camera_type} ·{' '}
                  {c.availability ?? 'Status unverified'}
                </small>
              </li>
            ))}
        </ul>
      </details>
      <details>
        <summary>Visibility and source information</summary>
        <label>
          <input
            type="checkbox"
            checked={global.regionOnly}
            onChange={(e) => global.setRegionOnly(e.target.checked)}
          />{' '}
          Only pinned region (±10°)
        </label>
        <button className="button secondary" onClick={global.loadArea}>
          Use current map area
        </button>
        <p>
          Pinned center: {global.area.latitude.toFixed(2)}°,{' '}
          {global.area.longitude.toFixed(2)}°. Reference visibility never
          requests aircraft data. Infrastructure clusters by zoom; click a
          cluster to zoom in. Selected records remain visible.
        </p>
        <p>
          {global.indexStatus}. Airport/port catalogs retrieved 2026-11-19;
          source vintage and operations may differ. Camera metadata © GeoNet /
          Earth Sciences NZ, CC BY 3.0 NZ; OurAirports / Natural Earth public
          domain.
        </p>
        <button className="button secondary" onClick={global.refreshHazards}>
          Retry enabled overlays / read cache
        </button>
      </details>
    </section>
  )
}
