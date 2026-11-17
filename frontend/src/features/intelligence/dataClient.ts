export type DataMode = 'live' | 'demo' | 'offline'
let mode: DataMode | null = null
let focus = { latitude: 47, longitude: 8 }
export function getDataFocus() {
  return { ...focus }
}
export function configureDataClient(next: DataMode | null) {
  mode = next
}
export function setDataFocus(latitude: number, longitude: number) {
  focus = { latitude: Math.round(latitude), longitude: Math.round(longitude) }
}
export function dataRequest(url: string, init?: RequestInit) {
  if (!mode) return fetch(url, init)
  const headers = new Headers(init?.headers)
  headers.set('X-Atlas-Data-Mode', mode)
  if (!headers.has('X-Atlas-Latitude'))
    headers.set('X-Atlas-Latitude', String(focus.latitude))
  if (!headers.has('X-Atlas-Longitude'))
    headers.set('X-Atlas-Longitude', String(focus.longitude))
  return fetch(url, { ...init, headers })
}
