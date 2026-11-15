import { dataRequest } from './dataClient'
export type WeatherPoint = {
  latitude: number
  longitude: number
  valid_at: string
  retrieved_at: string
  interval_seconds?: number | null
  kind: 'model_current'
  source: string
  temperature_c: number | null
  apparent_temperature_c: number | null
  humidity_percent: number | null
  wind_mps: number | null
  wind_direction_deg: number | null
  gust_mps: number | null
  pressure_hpa: number | null
  precipitation_mm: number | null
  cloud_percent: number | null
  condition_code: number | null
}
export type WeatherResponse = {
  points: WeatherPoint[]
  demo: boolean
  status: 'ready' | 'empty' | 'error' | 'unconfigured'
  error: string | null
  cache_expires_at: string | null
  methodology: string
  attribution: string
}
export function weatherFreshness(point: WeatherPoint, now: number) {
  const age = now - Date.parse(point.valid_at)
  return age < -15 * 60_000
    ? 'Future model validity time'
    : age > 90 * 60_000
      ? 'Stale model data'
      : 'Recent model data (not a station observation)'
}
export function temperatureColor(value: number) {
  const fraction = Math.max(0, Math.min(1, (value + 20) / 60))
  return `rgb(${Math.round(255 * fraction)}, 80, ${Math.round(255 * (1 - fraction))})`
}
export function weatherCondition(code: number | null) {
  if (code === null) return 'Not available'
  const conditions: Record<number, string> = {
    0: 'Clear sky',
    1: 'Mainly clear',
    2: 'Partly cloudy',
    3: 'Overcast',
    45: 'Fog',
    48: 'Depositing rime fog',
    51: 'Light drizzle',
    53: 'Moderate drizzle',
    55: 'Dense drizzle',
    56: 'Light freezing drizzle',
    57: 'Dense freezing drizzle',
    61: 'Slight rain',
    63: 'Moderate rain',
    65: 'Heavy rain',
    66: 'Light freezing rain',
    67: 'Heavy freezing rain',
    71: 'Slight snow',
    73: 'Moderate snow',
    75: 'Heavy snow',
    77: 'Snow grains',
    80: 'Slight rain showers',
    81: 'Moderate rain showers',
    82: 'Violent rain showers',
    85: 'Slight snow showers',
    86: 'Heavy snow showers',
    95: 'Thunderstorm',
    96: 'Thunderstorm with slight hail',
    99: 'Thunderstorm with heavy hail',
  }
  return conditions[code] ?? `Unknown WMO code ${code}`
}
export async function requestWeather(
  latitude: number,
  longitude: number,
  regional: boolean,
  signal: AbortSignal,
): Promise<WeatherResponse> {
  const response = await dataRequest('/api/v1/intelligence/weather/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ latitude, longitude, regional }),
    signal,
  })
  if (!response.ok)
    throw new Error(
      response.status === 429
        ? 'Weather cooldown/quota active. Wait before querying another location.'
        : 'Weather request failed. Check backend availability.',
    )
  const data: WeatherResponse = await response.json()
  if (
    !Array.isArray(data.points) ||
    data.points.length > 9 ||
    data.points.some(
      (p) =>
        !Number.isFinite(p.latitude) ||
        Math.abs(p.latitude) > 90 ||
        !Number.isFinite(p.longitude) ||
        Math.abs(p.longitude) > 180 ||
        !Number.isFinite(Date.parse(p.valid_at)) ||
        Object.entries(p).some(
          ([key, v]) => key.endsWith('_c') && v !== null && !Number.isFinite(v),
        ),
    )
  )
    throw new Error('Invalid weather response')
  return data
}
