import type { Preferences } from '../../lib/preferences'

export function SettingsPanel({
  preferences,
  storageAvailable,
  onChange,
  onReset,
}: {
  preferences: Preferences
  storageAvailable: boolean
  onChange: (preferences: Preferences) => void
  onReset: () => void
}) {
  return (
    <div className="settings-panel">
      <p className="panel-intro">
        Make this workspace yours. Preferences stay in this browser.
      </p>
      <div className="setting-row">
        <label htmlFor="imagery-preference">
          <strong>Globe basemap</strong>
          <span id="imagery-description">
            NASA Blue Marble is a static composite, not current imagery. Natural
            Earth always remains available. Online maps contact their provider.
            Satellite mosaics show historical imagery, not live observations or
            3D buildings.
          </span>
        </label>
        <select
          id="imagery-preference"
          aria-describedby="imagery-description"
          value={preferences.imagery}
          onChange={(event) =>
            onChange({
              ...preferences,
              imagery: event.target.value as Preferences['imagery'],
            })
          }
        >
          <option value="blue-marble">Offline aerial · NASA Blue Marble</option>
          <option value="offline">Offline Earth · Natural Earth</option>
          <option value="sentinel">
            Online satellite · Sentinel-2 2016 (EOX)
          </option>
          <option
            value="osm"
            disabled={import.meta.env.VITE_ATLAS_OSM_ENABLED === 'false'}
          >
            Online map · OpenStreetMap
          </option>
          <option
            value="ion"
            disabled={!import.meta.env.VITE_CESIUM_ION_TOKEN?.trim()}
          >
            Online aerial · Cesium ion (token required)
          </option>
        </select>
      </div>
      <p className="panel-intro">
        EOX 2016: CC BY 4.0, best-effort fair-use service. About 10 m land
        detail; close zoom remains limited. No tile downloads or offline packs.
      </p>
      <div className="setting-row">
        <label htmlFor="terrain-preference">
          <strong>Elevation terrain</strong>
          <span>
            Optional Cesium World Terrain. Requires a public ion token; falls
            back to the ellipsoid. Offline disables terrain.
          </span>
        </label>
        <input
          id="terrain-preference"
          type="checkbox"
          checked={preferences.terrain === true}
          disabled={!import.meta.env.VITE_CESIUM_ION_TOKEN?.trim()}
          onChange={(event) =>
            onChange({ ...preferences, terrain: event.target.checked })
          }
        />
      </div>
      <p className="panel-intro">
        OpenStreetMap is a detailed street map, not satellite imagery. Its
        community tile service is best-effort and capacity-limited.{' '}
        <a
          href="https://operations.osmfoundation.org/policies/tiles/"
          target="_blank"
          rel="noreferrer"
        >
          Tile usage policy
        </a>{' '}
        ·{' '}
        <a
          href="https://www.openstreetmap.org/fixthemap"
          target="_blank"
          rel="noreferrer"
        >
          Report a map issue
        </a>
        . No offline tile downloads.
      </p>
      <div className="setting-row appearance-setting">
        <div>
          <h3>Appearance</h3>
          <p>Dark theme, designed for focused monitoring.</p>
        </div>
        <span className="tag">Dark</span>
      </div>
      <div className="setting-row">
        <label htmlFor="sidebar-preference">
          <strong id="sidebar-label">Sidebar behavior</strong>
          <span id="sidebar-description">
            Automatic uses a compact floating rail.
          </span>
        </label>
        <select
          id="sidebar-preference"
          aria-labelledby="sidebar-label"
          aria-describedby="sidebar-description"
          value={preferences.sidebar}
          onChange={(event) =>
            onChange({
              ...preferences,
              sidebar: event.target.value as Preferences['sidebar'],
            })
          }
        >
          <option value="auto">Automatic</option>
          <option value="expanded">Expanded</option>
          <option value="compact">Compact</option>
        </select>
      </div>
      <div className="setting-row">
        <label htmlFor="motion-preference">
          <strong id="motion-label">Motion</strong>
          <span id="motion-description">
            System always respects reduced-motion settings.
          </span>
        </label>
        <select
          id="motion-preference"
          aria-labelledby="motion-label"
          aria-describedby="motion-description"
          value={preferences.motion}
          onChange={(event) =>
            onChange({
              ...preferences,
              motion: event.target.value as Preferences['motion'],
            })
          }
        >
          <option value="system">Use system preference</option>
          <option value="reduce">Reduce motion</option>
        </select>
      </div>
      <div className="setting-row">
        <label htmlFor="density-preference">
          <strong id="density-label">Interface density</strong>
          <span id="density-description">
            Adjust spacing in navigation and panels.
          </span>
        </label>
        <select
          id="density-preference"
          aria-labelledby="density-label"
          aria-describedby="density-description"
          value={preferences.density}
          onChange={(event) =>
            onChange({
              ...preferences,
              density: event.target.value as Preferences['density'],
            })
          }
        >
          <option value="comfortable">Comfortable</option>
          <option value="compact">Compact</option>
        </select>
      </div>
      {!storageAvailable && (
        <p role="status" className="storage-notice">
          Preferences work for this session, but browser storage is unavailable
          or invalid.
        </p>
      )}
      <div className="settings-footer">
        <p>No account or cloud sync required.</p>
        <button type="button" className="button secondary" onClick={onReset}>
          Reset preferences
        </button>
      </div>
    </div>
  )
}
