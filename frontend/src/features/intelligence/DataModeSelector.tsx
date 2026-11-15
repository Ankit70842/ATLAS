import { useDataMode } from './DataModeContext'
import type { DataMode } from './dataClient'
export function DataModeSelector() {
  const state = useDataMode()
  if (!state) return null
  return (
    <label className="data-mode-selector">
      Data
      <select
        aria-label="Data mode"
        value={state.preference}
        onChange={(e) => state.change(e.target.value as DataMode)}
      >
        <option value="live">Live</option>
        <option value="demo">Demo</option>
        <option value="offline">Offline</option>
      </select>
      {state.mode === 'offline' && state.preference === 'live' && (
        <span role="status">OFFLINE · retained data</span>
      )}
    </label>
  )
}
