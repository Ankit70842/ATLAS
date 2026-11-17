import {
  CesiumTerrainProvider,
  EllipsoidTerrainProvider,
  IonResource,
  type Viewer,
} from 'cesium'

export function createTerrain(
  viewer: Pick<Viewer, 'terrainProvider' | 'scene'>,
  report: (message: string) => void,
  token?: string,
) {
  let generation = 0
  let destroyed = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let removeError: (() => void) | undefined
  const clear = () => {
    clearTimeout(timer)
    removeError?.()
    removeError = undefined
  }
  const fallback = (message: string) => {
    generation++
    clear()
    viewer.terrainProvider = new EllipsoidTerrainProvider()
    report(message)
    viewer.scene.requestRender()
  }
  const offline = () => fallback('Offline · ellipsoid surface')
  window.addEventListener('offline', offline)
  return {
    configure(nextToken: string) {
      token = nextToken
    },
    select(enabled: boolean) {
      if (destroyed) return
      fallback('Ellipsoid surface')
      if (!enabled) return
      if (!token?.trim() || !navigator.onLine) {
        report(
          'Terrain unavailable · ellipsoid surface (online ion token required)',
        )
        return
      }
      const version = generation
      report('Loading Cesium World Terrain · ellipsoid underneath')
      timer = setTimeout(
        () => fallback('Terrain timed out · ellipsoid surface'),
        12000,
      )
      void IonResource.fromAssetId(1, {
        accessToken: token.trim(),
      })
        .then((resource) => {
          if (destroyed || version !== generation) return null
          return CesiumTerrainProvider.fromUrl(resource)
        })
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
      generation++
      clear()
      window.removeEventListener('offline', offline)
    },
  }
}
