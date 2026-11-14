import { Icon } from '../components/Icon'
import { IconButton } from '../components/ui'
import type { BackendHealth } from '../hooks/useBackendHealth'

export function StatusBar({
  health,
  onRetry,
}: {
  health: BackendHealth
  onRetry: () => void
}) {
  const label =
    health.status === 'checking'
      ? 'Checking backend'
      : health.status === 'connected'
        ? 'Backend connected'
        : 'Backend disconnected'
  return (
    <footer className="statusbar">
      <div className="status-left">
        <span className="frontend-status">
          <span className="small-dot success" />
          Frontend running
        </span>
        <div className="backend-status">
          <span className={`small-dot ${health.status}`} />
          <span
            role="status"
            title={
              health.status === 'disconnected'
                ? health.reason
                : health.status === 'connected'
                  ? `Last verified ${health.checkedAt.toUTCString()}. Use refresh to check again.`
                  : 'Checking the backend health endpoint.'
            }
          >
            {label}
            {health.status === 'disconnected' && (
              <span className="sr-only">. {health.reason}</span>
            )}
          </span>
          <IconButton
            label="Check backend connection"
            icon="refresh"
            onClick={onRetry}
            disabled={health.status === 'checking'}
          />
        </div>
        <span className="feed-status">
          <Icon name="layers" /> Feeds not connected
        </span>
      </div>
      <div className="status-right">
        <span className="coordinates">LAT — &nbsp; LON —</span>
        <span className="development-tag">DEV</span>
        <span>v0.1.0</span>
      </div>
    </footer>
  )
}
