import { useWeather } from './useWeather'
import { weatherFreshness } from './weather'
export function WeatherLegend() {
  const weather = useWeather()
  const point = weather?.data?.points[0]
  if (!weather?.enabled || !weather.overlay || !point) return null
  return (
    <details className="weather-legend" aria-label="Globe temperature legend">
      <summary>
        {weather.data?.demo ? 'DEMO · synthetic' : 'Open-Meteo · model current'}{' '}
        · °C
      </summary>
      <div className="weather-color-scale" />
      <span>−20 → 40 °C · colors clamp · samples only</span>
      <span>
        Requested region: {weather.location?.latitude.toFixed(2)}°,{' '}
        {weather.location?.longitude.toFixed(2)}° ±1° (polar clip / 180° wrap)
      </span>
      <span>First sample UTC: {point.valid_at}</span>
      <span>{weatherFreshness(point, weather.now)}</span>
      <a href="https://open-meteo.com/">Open-Meteo · CC BY 4.0</a>
    </details>
  )
}
