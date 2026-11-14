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
            Automatic adapts to your screen width.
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
