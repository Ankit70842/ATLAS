import {
  Credit,
  GeographicTilingScheme,
  OpenStreetMapImageryProvider,
  UrlTemplateImageryProvider,
  type ImageryLayer,
  type ImageryProvider,
  type Viewer,
} from 'cesium'
import { createIonAerial, ionFailureMessage } from './ionAerial'

import {
  imageryNames,
  type ImageryMode,
  type ImageryState,
} from './imageryConfig'

export function createImagery(
  viewer: Pick<Viewer, 'imageryLayers' | 'scene'>,
  report: (state: ImageryState) => void,
  revision?: string,
) {
  const local = new UrlTemplateImageryProvider({
    url: '/cesium/Assets/Textures/NaturalEarthII/{z}/{x}/{reverseY}.jpg',
    tilingScheme: new GeographicTilingScheme(),
    maximumLevel: 2,
    credit: new Credit(
      '<a href="https://www.naturalearthdata.com/">Made with Natural Earth</a>',
      true,
    ),
    enablePickFeatures: false,
  })
  const base = viewer.imageryLayers.addImageryProvider(local)
  const layers = new Map<ImageryMode, ImageryLayer>()
  const listeners = new Map<ImageryMode, () => void>()
  let mode: ImageryMode | undefined
  let generation = 0
  let destroyed = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let loading = false
  let localFailed = false
  let provisioning: AbortController | undefined
  const publish = (phase: ImageryState['phase'], message: string) => {
    report({
      active: phase === 'fallback' ? 'offline' : (mode ?? 'offline'),
      phase,
      message,
    })
    viewer.scene.requestRender()
  }
  const stop = () => {
    clearTimeout(timer)
    loading = false
  }
  const fallback = (message: string) => {
    provisioning?.abort()
    stop()
    generation++
    if (mode && mode !== 'offline') {
      listeners.get(mode)?.()
      listeners.delete(mode)
      const layer = layers.get(mode)
      if (layer) viewer.imageryLayers.remove(layer, true)
      layers.delete(mode)
    }
    base.show = true
    publish(
      'fallback',
      `${message} ${localFailed ? 'Local imagery is also unavailable; showing the plain ellipsoid.' : 'Using offline Natural Earth.'} Select another basemap, then reselect to retry.`,
    )
  }
  const removeLocalError = local.errorEvent.addEventListener((error) => {
    error.retry = false
    localFailed = true
    if (!mode || mode === 'offline' || !layers.has(mode)) {
      stop()
      publish(
        'fallback',
        'Local imagery unavailable. The labelled ellipsoid and camera remain usable; check local assets and retry the globe.',
      )
    }
  })
  const removeProgress =
    viewer.scene.globe.tileLoadProgressEvent.addEventListener((pending) => {
      if (
        !loading &&
        pending > 0 &&
        mode &&
        layers.has(mode) &&
        mode !== 'blue-marble'
      ) {
        loading = true
        publish(
          'loading',
          `Loading ${imageryNames[mode]}; detail varies by location.`,
        )
        timer = setTimeout(() => fallback('Imagery tiles timed out.'), 12000)
      }
    })
  const removeRender = viewer.scene.postRender.addEventListener(() => {
    if (
      loading &&
      mode &&
      (mode === 'offline' || layers.has(mode)) &&
      viewer.scene.globe.tilesLoaded
    ) {
      stop()
      publish('ready', imageryNames[mode ?? 'offline'])
    }
  })
  const attach = (
    provider: ImageryProvider,
    selected: ImageryMode,
    version: number,
  ) => {
    if (destroyed || generation !== version) return
    const layer = viewer.imageryLayers.addImageryProvider(provider)
    base.show = selected !== 'ion'
    layers.set(selected, layer)
    listeners.set(
      selected,
      provider.errorEvent.addEventListener((error) => {
        error.retry = false
        if (mode === selected) fallback('Selected imagery unavailable.')
        else {
          listeners.get(selected)?.()
          listeners.delete(selected)
          viewer.imageryLayers.remove(layer, true)
          layers.delete(selected)
        }
      }),
    )
    viewer.scene.requestRender()
  }
  function select(selected: ImageryMode) {
    if (destroyed || selected === mode) return
    provisioning?.abort()
    stop()
    mode = selected
    const version = ++generation
    // Remove deselected providers: hidden online layers can retain in-flight work
    // and textures. Only the local underlay and selected provider are owned.
    for (const [key, layer] of layers) {
      listeners.get(key)?.()
      listeners.delete(key)
      viewer.imageryLayers.remove(layer, true)
    }
    layers.clear()
    base.show = true // Always retain the local underlay, including Mercator polar caps.
    if (selected === 'offline') {
      if (localFailed) {
        publish(
          'fallback',
          'Local imagery unavailable; showing the plain ellipsoid. Check local assets and retry the globe.',
        )
      } else {
        loading = true
        publish('loading', 'Loading offline Natural Earth.')
        timer = setTimeout(() => {
          stop()
          publish(
            'fallback',
            'Local tiles are taking longer than expected. The ellipsoid and controls remain usable; check local assets or retry the globe.',
          )
        }, 12000)
      }
      return
    }
    if (selected === 'ion' && !revision) {
      fallback('Cesium ion needs a configured browser-public token.')
      return
    }
    if (
      selected === 'osm' &&
      import.meta.env.VITE_ATLAS_OSM_ENABLED === 'false'
    ) {
      fallback('OpenStreetMap is disabled for this deployment.')
      return
    }
    if (selected !== 'blue-marble' && !navigator.onLine) {
      fallback('This browser is offline.')
      return
    }
    loading = true
    publish(
      'loading',
      `Loading ${imageryNames[selected]}; offline Earth remains underneath.`,
    )
    timer = setTimeout(() => fallback('Online imagery timed out.'), 12000)
    try {
      if (selected === 'blue-marble') {
        attach(
          new UrlTemplateImageryProvider({
            url: '/imagery/blue-marble.png',
            tilingScheme: new GeographicTilingScheme({
              numberOfLevelZeroTilesX: 1,
              numberOfLevelZeroTilesY: 1,
            }),
            maximumLevel: 0,
            tileWidth: 2048,
            tileHeight: 1024,
            enablePickFeatures: false,
            credit: new Credit(
              '<a href="https://svs.gsfc.nasa.gov/2915/">NASA/Goddard Space Flight Center Scientific Visualization Studio · Blue Marble · Reto Stöckli / NASA Earth Observatory</a>',
              true,
            ),
          }),
          selected,
          version,
        )
      } else if (selected === 'sentinel') {
        attach(
          new UrlTemplateImageryProvider({
            url: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',
            maximumLevel: 14,
            enablePickFeatures: false,
            credit: new Credit(
              '<a href="https://cloudless.eox.at">EOxCloudless</a> by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016) · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>',
              true,
            ),
          }),
          selected,
          version,
        )
      } else if (selected === 'osm') {
        const provider = new OpenStreetMapImageryProvider({
          url: 'https://tile.openstreetmap.org/',
          maximumLevel: 19,
          credit: new Credit(
            '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',
            true,
          ),
        })
        provider.enablePickFeatures = false
        attach(provider, selected, version)
      } else {
        provisioning = new AbortController()
        void createIonAerial(provisioning.signal)
          .then((provider) => attach(provider, selected, version))
          .catch((error: unknown) => {
            if (!destroyed && generation === version)
              fallback(ionFailureMessage(error))
          })
      }
    } catch {
      fallback('Online imagery unavailable.')
    }
  }
  const offline = () => {
    if (mode && mode !== 'offline' && (loading || layers.has(mode)))
      fallback('This browser went offline.')
  }
  window.addEventListener('offline', offline)
  return {
    select,
    configure(nextRevision: string) {
      if (destroyed || nextRevision === revision) return
      revision = nextRevision
      if (mode === 'ion') {
        mode = undefined
        select('ion')
      }
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      provisioning?.abort()
      generation++
      stop()
      window.removeEventListener('offline', offline)
      removeLocalError()
      removeProgress()
      removeRender()
      for (const remove of listeners.values()) remove()
      for (const layer of layers.values())
        viewer.imageryLayers.remove(layer, true)
      viewer.imageryLayers.remove(base, true)
      layers.clear()
      listeners.clear()
    },
  }
}
