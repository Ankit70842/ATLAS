import { StorageControls } from '../library/StorageControls'
import type { Preferences } from '../../lib/preferences'
import { useState } from 'react'

export function SettingsPanel({
  ionConfigured = false,
  ionError = '',
  ionBusy = false,
  onIonToken,
  preferences,
  storageAvailable,
  onChange,
  onReset,
}: {
  ionConfigured?: boolean
  ionError?: string
  ionBusy?: boolean
  onIonToken?: (token: string) => void | Promise<void>
  preferences: Preferences
  storageAvailable: boolean
  onChange: (preferences: Preferences) => void
  onReset: () => void
}) {
  const [token, setToken] = useState('')
  return (
    <div className="settings-panel">
      <StorageControls />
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
            Satellite Global · Sentinel-2 2016 (EOX)
          </option>
          <option
            value="osm"
            disabled={import.meta.env.VITE_ATLAS_OSM_ENABLED === 'false'}
          >
            Streets · OpenStreetMap
          </option>
          <option value="ion" disabled={!ionConfigured}>
            Online aerial · ion (configure to verify HD)
          </option>
        </select>
      </div>
      <details className="ion-config">
        <summary>Configure high-resolution imagery</summary>
        <p>
          Use your own eligible Cesium ion account and a public read-only token
          authorized for Bing Maps Aerial (asset 2). Coverage, image age and
          building detail vary. A token alone does not verify image quality.
        </p>
        <form
          onSubmit={async (event) => {
            event.preventDefault()
            if (!token.trim()) return
            const next = token.trim()
            setToken('')
            try {
              await onIonToken?.(next)
              onChange({ ...preferences, imagery: 'ion' })
            } catch {
              /* The protected-configuration status shows the failure. */
            }
          }}
        >
          <label htmlFor="ion-session-token">Public read-only ion token</label>
          <input
            id="ion-session-token"
            type="password"
            autoComplete="off"
            spellCheck={false}
            maxLength={4096}
            value={token}
            onChange={(event) => setToken(event.target.value)}
            aria-describedby="ion-token-help"
          />
          <p id="ion-token-help">
            Saved for your Windows user with DPAPI encryption, outside the app
            and release ZIP. Loads again after refresh or restart. Use only a
            public read-only token restricted to required assets and your local
            app origins. Offline makes no remote imagery requests.
          </p>
          <button
            className="button secondary"
            disabled={ionBusy || !token.trim()}
          >
            Apply and load aerial
          </button>
          {ionConfigured && (
            <button
              className="text-button"
              type="button"
              disabled={ionBusy}
              onClick={() => {
                void Promise.resolve(onIonToken?.('')).catch(() => {})
              }}
            >
              Forget token
            </button>
          )}
        </form>
        <p role="status">
          {ionBusy
            ? 'Updating protected ion configuration...'
            : ionConfigured
              ? 'Protected token saved for this Windows user. Check Map sources for loading or failure status.'
              : 'No saved token. Existing global and offline imagery remain available.'}
        </p>
        {ionError && <p role="alert">{ionError}</p>}
        <p>
          <a
            href="https://ion.cesium.com/tokens"
            target="_blank"
            rel="noreferrer"
          >
            Create a restricted token
          </a>{' '}
          ·{' '}
          <a
            href="https://cesium.com/platform/cesium-ion/pricing/"
            target="_blank"
            rel="noreferrer"
          >
            Eligibility and quotas
          </a>
          . Community access is for eligible personal/non-commercial use and
          evaluation, with limited sessions. No tiles are bundled or saved for
          offline use.
        </p>
      </details>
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
          disabled={!ionConfigured}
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
