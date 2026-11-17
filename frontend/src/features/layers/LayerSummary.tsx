import { Icon, type IconName } from '../../components/Icon'
import { useAircraft } from '../intelligence/useAircraft'
import { useSatellites } from '../intelligence/useSatellites'
import { useWeather } from '../intelligence/useWeather'
import { useSeismic } from '../intelligence/useSeismic'
import { useDataMode } from '../intelligence/DataModeContext'
import { useTimeline } from '../timeline/useTimeline'
import type { Snapshot } from '../intelligence/api'
import { sourceLabel } from './layerStatus'

export function LayerSummary() {
  const aircraft = useAircraft(),
    satellites = useSatellites(),
    seismic = useSeismic(),
    weather = useWeather()
  const mode = useDataMode()?.mode ?? 'live'
  const historical = useTimeline()?.clock.mode === 'historical'
  const layers = [
    {
      name: 'Aircraft',
      state: aircraft,
      source: `${aircraft?.snapshot?.source.id ?? 'OpenSky / adsb.lol'} - selected region only`,
      count: aircraft?.visible.length ?? 0,
    },
    {
      name: 'Satellites',
      state: satellites,
      source: 'CelesTrak · calculated SGP4 positions · Stations',
      count: satellites?.visible.length ?? 0,
    },
    {
      name: 'Earthquakes',
      state: seismic,
      source: seismic?.snapshot?.source.demo
        ? 'Synthetic earthquake fixtures'
        : 'USGS · occurrence timestamps',
      count: seismic?.visible.length ?? 0,
    },
  ]
  return (
    <div className="layer-summary" aria-label="Layer manager">
      {layers.map(
        ({ name, state, source, count }) =>
          state && (
            <section className="layer-summary-row" key={name}>
              <label>
                <Icon
                  name={
                    (
                      {
                        Aircraft: 'plane',
                        Satellites: 'satellite',
                        Earthquakes: 'seismic',
                      } as Record<string, IconName>
                    )[name]
                  }
                />
                <input
                  type="checkbox"
                  role="switch"
                  checked={state.enabled}
                  onChange={(e) => state.toggle(e.target.checked)}
                  aria-label={`Enable ${name}`}
                />{' '}
                {name} <strong>{count}</strong>
              </label>
              <span role="status">
                {historical
                  ? 'HISTORICAL'
                  : sourceLabel(
                      mode,
                      state.enabled,
                      state.loading,
                      state.error,
                      state.snapshot as Snapshot | null,
                      state.now,
                    )}
              </span>
              <small>
                {state.snapshot?.source.demo
                  ? 'DEMO · synthetic fixtures'
                  : source}
              </small>
              {name === 'Aircraft' &&
                mode === 'live' &&
                !historical &&
                aircraft && (
                  <>
                    <small>
                      Query {aircraft.region.latitude} N,{' '}
                      {aircraft.region.longitude} E; 4 by 4 degree box; 180 NM
                      provider radius, clipped to box; not worldwide
                    </small>
                    <small>
                      {aircraft.candidate
                        ? `Camera region ${aircraft.candidate.latitude} N, ${aircraft.candidate.longitude} E. Refresh Region to apply.`
                        : 'Point the center of the view at Earth to choose a region.'}
                    </small>
                    {aircraft.snapshot?.aircraft_region && (
                      <small>
                        {aircraft.snapshot.aircraft_region.requests_today}/
                        {aircraft.snapshot.aircraft_region.daily_budget} local
                        requests today; shared IP quota may be lower.
                        {aircraft.snapshot.aircraft_region.retry_after_seconds >
                          0 &&
                          ` Refresh interval/backoff: ${aircraft.snapshot.aircraft_region.retry_after_seconds}s at last check.`}
                      </small>
                    )}
                  </>
                )}
              {state.snapshot?.last_success_at && (
                <small className="summary-updated">
                  Updated{' '}
                  {new Date(state.snapshot.last_success_at)
                    .toISOString()
                    .slice(11, 19)}{' '}
                  UTC
                </small>
              )}
              {state.error && <small role="alert">{state.error}</small>}
              {state.snapshot?.source.error && (
                <small role="alert">{state.snapshot.source.error}</small>
              )}
              <button
                className={
                  name === 'Aircraft' && mode === 'live'
                    ? 'button secondary aircraft-region-refresh'
                    : 'button secondary'
                }
                aria-label={
                  name === 'Aircraft' && mode === 'live'
                    ? 'Refresh Region'
                    : `Refresh ${name}`
                }
                disabled={
                  !state.enabled ||
                  state.loading ||
                  mode === 'offline' ||
                  historical ||
                  (name === 'Aircraft' &&
                    mode === 'live' &&
                    !aircraft?.candidate)
                }
                onClick={() =>
                  void (name === 'Aircraft' && mode === 'live'
                    ? aircraft?.refreshRegion()
                    : state.load(true))
                }
              >
                <Icon name="refresh" />
                {name === 'Aircraft' && mode === 'live' && 'Refresh Region'}
              </button>
            </section>
          ),
      )}
      {weather && (
        <section className="layer-summary-row">
          <label>
            <Icon name="weather" />
            <input
              type="checkbox"
              role="switch"
              checked={weather.enabled}
              onChange={(e) => weather.setEnabled(e.target.checked)}
              aria-label="Enable Weather"
            />{' '}
            Weather <strong>{weather.data?.points.length ?? 0}</strong>
          </label>
          <span role="status">
            {!weather.enabled
              ? 'OFF'
              : historical
                ? 'HISTORICAL'
                : weather.loading
                  ? 'LOADING'
                  : mode === 'offline'
                    ? 'OFFLINE'
                    : weather.error || weather.data?.status === 'error'
                      ? 'ERROR'
                      : weather.data?.demo
                        ? 'DEMO'
                        : weather.data?.status === 'unconfigured'
                          ? 'CONFIGURATION REQUIRED'
                          : weather.data
                            ? 'LIVE'
                            : 'LOADING'}
          </span>
          <small>
            {weather.data?.demo
              ? 'Synthetic weather'
              : 'Open-Meteo · model estimates · camera focus only'}
          </small>
          {weather.data?.status === 'unconfigured' && (
            <small>
              Weather requires non-commercial use confirmation in server
              configuration; see docs/LIVE-DATA.md.
            </small>
          )}
          {(weather.error || weather.data?.error) && (
            <small role="alert">{weather.error || weather.data?.error}</small>
          )}
          {weather.data?.points[0] && (
            <small>Valid {weather.data.points[0].valid_at}</small>
          )}
          <button
            className="button secondary"
            aria-label="Refresh Weather"
            disabled={
              !weather.enabled ||
              weather.loading ||
              mode === 'offline' ||
              historical
            }
            onClick={weather.refresh}
          >
            <Icon name="refresh" />
          </button>
        </section>
      )}
    </div>
  )
}
