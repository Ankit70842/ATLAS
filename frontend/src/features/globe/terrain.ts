import { EllipsoidTerrainProvider, type Viewer } from 'cesium'
import { createIonTerrain } from './ionTerrain'

export function createTerrain(
  viewer: Pick<Viewer, 'terrainProvider' | 'scene'>,
  report: (message: string) => void,
  revision?: string,
) {
  let generation = 0
  let destroyed = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let removeError: (() => void) | undefined
  let provisioning: AbortController | undefined
  const clear = () => {
    clearTimeout(timer)
    removeError?.()
    removeError = undefined
  }
  const fallback = (message: string) => {
    provisioning?.abort()
    generation++
    clear()
    viewer.terrainProvider = new EllipsoidTerrainProvider()
    report(message)
    viewer.scene.requestRender()
  }
  const offline = () => fallback('Offline · ellipsoid surface')
  window.addEventListener('offline', offline)
  return {
    configure(nextRevision: string) {
      revision = nextRevision
    },
    select(enabled: boolean) {
      if (destroyed) return
      fallback('Ellipsoid surface')
      if (!enabled) return
      if (!revision || !navigator.onLine) {
        report(
          'Terrain unavailable · ellipsoid surface (online ion token required)',
        )
        return
      }
      const version = generation
      provisioning = new AbortController()
      report('Loading Cesium World Terrain · ellipsoid underneath')
      timer = setTimeout(
        () => fallback('Terrain timed out · ellipsoid surface'),
        12000,
      )
      void createIonTerrain(provisioning.signal)
        .then((provider) => {
          if (!provider || destroyed || version !== generation) return
          clear()
          removeError = provider.errorEvent.addEventListener((error) => {
            error.retry = false
            fallback('Terrain unavailable · ellipsoid surface')
          })
          viewer.terrainProvider = provider
          report('Cesium World Terrain · elevation, not 3D buildings')
          viewer.scene.requestRender()
        })
        .catch(() => {
          if (!destroyed && version === generation)
            fallback('Terrain unavailable · ellipsoid surface')
        })
    },
    destroy() {
      destroyed = true
      provisioning?.abort()
      generation++
      clear()
      window.removeEventListener('offline', offline)
    },
  }
}
