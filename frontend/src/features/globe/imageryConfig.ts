export type ImageryMode = 'offline' | 'blue-marble' | 'sentinel' | 'osm' | 'ion'
export type ImageryState = {
  active: ImageryMode
  phase: 'loading' | 'ready' | 'fallback'
  message: string
}
export const imageryNames = {
  sentinel: 'Satellite Global · EOX Sentinel-2 (2016)',
  'blue-marble': 'Blue Marble · NASA composite',
  offline: 'Offline Earth · Natural Earth',
  osm: 'Streets · OpenStreetMap',
  ion: 'Online aerial · Cesium ion · detail varies',
}
