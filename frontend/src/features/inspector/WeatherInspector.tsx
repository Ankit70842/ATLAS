import { useWeather } from '../intelligence/useWeather'
import { weatherCondition, weatherFreshness } from '../intelligence/weather'
export function WeatherInspector() {
  const weather = useWeather()
  const location = weather?.inspectionLocation ?? weather?.location
  if (
    !weather ||
    (!weather.enabled && !weather.inspectionLocation) ||
    !location
  )
    return null
  const { data } = weather
  const distance = (p: { latitude: number; longitude: number }) =>
    (p.latitude - location.latitude) ** 2 +
    Math.min(
      Math.abs(p.longitude - location.longitude),
      360 - Math.abs(p.longitude - location.longitude),
    ) **
      2
  const point = data?.points.reduce<(typeof data.points)[number] | undefined>(
    (best, p) => (!best || distance(p) < distance(best) ? p : best),
    undefined,
  )
  const value = (v: number | null | undefined, unit: string) =>
    v == null ? 'Not available' : `${v.toFixed(1)} ${unit}`
  const rows = point
    ? {
        'Model grid position': `${point.latitude.toFixed(4)}°, ${point.longitude.toFixed(4)}°`,
        Temperature: value(point.temperature_c, '°C'),
        'Feels like': value(point.apparent_temperature_c, '°C'),
        Humidity: value(point.humidity_percent, '%'),
        Wind: value(point.wind_mps, 'm/s'),
        'Wind direction (from north)': value(point.wind_direction_deg, '°'),
        Gusts: value(point.gust_mps, 'm/s'),
        'Surface pressure': value(point.pressure_hpa, 'hPa'),
        'Precipitation (reported interval)': value(
          point.precipitation_mm,
          'mm',
        ),
        'Reported interval': value(point.interval_seconds, 's'),
        'Cloud cover': value(point.cloud_percent, '%'),
        Condition: weatherCondition(point.condition_code),
        'Model validity (UTC)': point.valid_at,
        'Retrieved (UTC)': point.retrieved_at,
        Source: data?.demo
          ? 'DEMO — synthetic fixture, never live'
          : 'Open-Meteo · model-derived current conditions',
        Freshness: weatherFreshness(point, weather.now),
        'Forecast lead time':
          'Unavailable; model run initialization not supplied',
      }
    : {}
  return (
    <div className="inspector-content aircraft-details">
      <h3>Weather · {location.name}</h3>
      <p>
        Requested: {location.latitude.toFixed(4)}°,{' '}
        {location.longitude.toFixed(4)}°
      </p>
      <p role="status">
        {weather.loading
          ? 'Loading weather…'
          : weather.error ||
            data?.error ||
            (!point
              ? 'Weather unavailable.'
              : 'Model-derived current conditions; not a station observation.')}
      </p>
      <dl className="metadata">
        {Object.entries(rows).map(([label, text]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      <a href="https://open-meteo.com/">Weather data by Open-Meteo.com</a> ·{' '}
      <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
    </div>
  )
}
