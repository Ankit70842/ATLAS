export type ImageryMode = 'offline' | 'osm' | 'ion'
export type ImageryState = {
  active: ImageryMode
  phase: 'loading' | 'ready' | 'fallback'
  message: string
}
export const imageryNames = {
  offline: 'Offline Earth · Natural Earth',
  osm: 'Online map · OpenStreetMap',
  ion: 'Online aerial · Cesium ion',
}
