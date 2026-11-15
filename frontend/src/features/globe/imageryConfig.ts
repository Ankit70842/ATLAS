export type ImageryMode = 'offline' | 'blue-marble' | 'osm' | 'ion'
export type ImageryState = {
  active: ImageryMode
  phase: 'loading' | 'ready' | 'fallback'
  message: string
}
export const imageryNames = {
  'blue-marble': 'Blue Marble · NASA composite',
  offline: 'Offline Earth · Natural Earth',
  osm: 'Online map · OpenStreetMap',
  ion: 'Online aerial · Cesium ion',
}
