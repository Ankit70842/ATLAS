import { useTimeline } from '../timeline/useTimeline'
import type { Location } from '../search/locations'
import { useAircraft } from './useAircraft'
import { useSatellites } from './useSatellites'
import { useMaritime } from './useMaritime'
import { useState } from 'react'
import { useWeather } from './useWeather'
import { parseCoordinates } from '../search/locations'
import { weatherFreshness } from './weather'
export function WeatherControls({
  onLocate,
}: {
  onLocate?: (location: Location) => void
}) {
  const historical = useTimeline()?.clock.mode === 'historical'
  const weather = useWeather()
  const aircraft = useAircraft()
  const satellites = useSatellites()
  const maritime = useMaritime()
  const [coordinates, setCoordinates] = useState('47, 8')
  const [invalid, setInvalid] = useState(false)
  if (!weather) return null
  const { data, location } = weather
  return (
    <section className="aircraft-controls" aria-label="Weather layer">
      <h3>Weather</h3>
      {historical && (
        <p>
          Historical timeline active. Source refresh is available in
          Live/current mode. Empty results indicate unavailable samples or
          active local filters.
        </p>
      )}
      <label>
        <input
          type="checkbox"
          role="switch"
          checked={weather.enabled}
          onChange={(e) => weather.setEnabled(e.target.checked)}
        />{' '}
        Show weather layer
      </label>
      {weather.enabled && (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const point = parseCoordinates(coordinates)
              setInvalid(!point)
              if (point) {
                weather.setLocation(point)
                onLocate?.(point)
                aircraft?.select(null)
                satellites?.select(null)
                maritime?.select(null)
              }
            }}
          >
            <label>
              Weather coordinates (latitude, longitude)
              <input
                value={coordinates}
                onChange={(e) => setCoordinates(e.target.value)}
              />
            </label>
            <button type="submit">Inspect weather location</button>
          </form>
          {invalid && <p role="alert">Enter valid latitude, longitude.</p>}
          <button
            type="button"
            disabled={historical}
            onClick={weather.followCamera}
          >
            Follow camera focus
          </button>
          <p>
            {location
              ? `${location.name} · ${location.latitude.toFixed(2)}°, ${location.longitude.toFixed(2)}°`
              : 'Select a geographic search result or enter coordinates.'}
          </p>
          <label>
            <input
              type="checkbox"
              checked={weather.overlay}
              onChange={(e) => weather.setOverlay(e.target.checked)}
            />{' '}
            Regional temperature samples
          </label>
          <label>
            Weather opacity {Math.round(weather.opacity * 100)}%
            <input
              aria-label="Weather opacity"
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={weather.opacity}
              onChange={(e) => weather.setOpacity(Number(e.target.value))}
            />
          </label>
          <button
            type="button"
            disabled={historical || !location || weather.loading}
            onClick={weather.refresh}
          >
            Refresh weather (cached up to 10 min)
          </button>
          <p role="status">
            {weather.loading
              ? 'Loading weather…'
              : weather.error ||
                data?.error ||
                (data?.status === 'unconfigured'
                  ? 'Weather source not configured.'
                  : data?.status === 'empty'
                    ? 'No weather data available.'
                    : data
                      ? `${data.demo ? 'DEMO — synthetic, never live' : 'Open-Meteo model current'} · ${data.points.length} samples`
                      : 'No weather requested.')}
          </p>
          {data && (
            <>
              <p>{data.methodology}</p>
              <p>
                Last retrieved: {data.points[0]?.retrieved_at ?? 'Unavailable'}
              </p>
              <p>Model validity: {data.points[0]?.valid_at ?? 'Unavailable'}</p>
              <p>
                {data.points[0] &&
                  weatherFreshness(data.points[0], weather.now)}
              </p>
            </>
          )}
          {weather.overlay && (
            <div aria-label="Temperature legend">
              <p>Temperature · °C · discrete samples</p>
              <div
                style={{
                  height: 12,
                  background:
                    'linear-gradient(to right, rgb(0,80,255), rgb(255,80,0))',
                }}
              />
              <p>−20 °C → 40 °C (colors clamp outside range)</p>
              <p>
                Coverage: nine requested samples within one degree of selection,
                clipped at poles and wrapped at the antimeridian. Model grid
                positions may differ. Circles mark samples, not area coverage.
              </p>
            </div>
          )}
          <a href="https://open-meteo.com/">Weather data by Open-Meteo.com</a> ·{' '}
          <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
        </>
      )}
    </section>
  )
}
