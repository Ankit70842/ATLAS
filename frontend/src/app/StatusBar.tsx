import { useSeismic } from '../features/intelligence/useSeismic'
import { useWeather } from '../features/intelligence/useWeather'
import { Icon } from '../components/Icon'
import { IconButton } from '../components/ui'
import type { BackendHealth } from '../hooks/useBackendHealth'
import { useSyncExternalStore } from 'react'
import { useMaritime } from '../features/intelligence/useMaritime'
import { useAircraft } from '../features/intelligence/useAircraft'
import {
  formatAltitude,
  formatCoordinate,
  telemetryStore,
} from '../features/globe/telemetry'

export function StatusBar({
  health,
  onRetry,
}: {
  health: BackendHealth
  onRetry: () => void
}) {
  const seismic = useSeismic()
  const weather = useWeather()
  const aircraft = useAircraft()
  const maritime = useMaritime()
  const maritimeFeed = maritime?.enabled
    ? maritime.snapshot?.source.demo
      ? 'DEMO vessels'
      : 'Maritime layer enabled'
    : null
  const telemetry = useSyncExternalStore(
    telemetryStore.subscribe,
    telemetryStore.getSnapshot,
    telemetryStore.getServerSnapshot,
  )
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
          <Icon name="layers" />{' '}
          {seismic?.feedLabel ??
            weather?.feedLabel ??
            maritimeFeed ??
            (aircraft?.enabled
              ? aircraft.snapshot?.source.demo
                ? 'DEMO aircraft'
                : aircraft.snapshot?.source.id === 'opensky' ||
                    aircraft.snapshot?.source.id === 'adsblol'
                  ? `${aircraft.snapshot.source.id} snapshot`
                  : 'Aircraft source unchecked'
              : 'Feeds not connected')}
        </span>
      </div>
      <div className="status-right">
        <span className="coordinates" aria-label="Cursor coordinates">
          CURSOR {formatCoordinate(telemetry.cursor?.latitude, 'latitude')} ·{' '}
          {formatCoordinate(telemetry.cursor?.longitude, 'longitude')}
        </span>
        <span className="camera-altitude" aria-label="Camera altitude">
          CAM ALT {formatAltitude(telemetry.camera?.altitude)}
        </span>
        <span className="development-tag">
          {import.meta.env.PROD ? 'PREVIEW' : 'DEV'}
        </span>
        <span>v0.2.0</span>
      </div>
    </footer>
  )
}
