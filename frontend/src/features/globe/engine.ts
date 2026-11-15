import { createSeismicLayer, preferredSeismicPick } from './seismicLayer'
import { createWeatherLayer } from './weatherLayer'
import { createRegionLayer } from './regionLayer'
import {
  Viewer,
  UrlTemplateImageryProvider,
  GeographicTilingScheme,
  EllipsoidTerrainProvider,
  Color,
  Credit,
  Cartesian2,
  Cartesian3,
  Cartographic,
  Math as CesiumMath,
  ScreenSpaceEventHandler,
  ScreenSpaceEventType,
  IonImageryProvider,
  IonWorldImageryStyle,
  VerticalOrigin,
} from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import {
  HOME,
  MAX_ALTITUDE,
  MIN_ALTITUDE,
  planCamera,
  satelliteCameraPlan,
} from './camera'
import { validPoint } from './telemetry'
import { createVesselLayer } from './vesselLayer'
import { createSatelliteLayer } from './satelliteLayer'
import { createAircraftLayer } from './aircraftLayer'
import type { GeoPoint, GlobeHandle, GlobeOptions, Telemetry } from './types'

export async function createGlobe(
  container: HTMLElement,
  options: GlobeOptions,
): Promise<GlobeHandle> {
  const { signal, onStatus, onTelemetry } = options
  // Fail clearly if deployment omitted workers rather than hanging on a blank canvas.
  const asset = await fetch('/cesium/Workers/createVerticesFromHeightmap.js', {
    signal,
  })
  if (!asset.ok || !asset.headers.get('content-type')?.includes('javascript'))
    throw new Error(
      'Cesium worker assets are unavailable. Restart with npm run dev or rebuild the application.',
    )
  signal.throwIfAborted()
  let viewer: Viewer | undefined
  const cleanups: (() => void)[] = []
  let destroyed = false
  let failed = false
  const later = (callback: () => void, ms: number) => {
    const timer = setTimeout(() => {
      if (!destroyed) callback()
    }, ms)
    cleanups.push(() => clearTimeout(timer))
    return timer
  }
  const destroy = () => {
    if (destroyed) return
    destroyed = true
    cleanups.reverse().forEach((cleanup) => cleanup())
    if (viewer && !viewer.isDestroyed()) viewer.destroy()
    container.replaceChildren()
  }
  try {
    viewer = new Viewer(container, {
      baseLayer: false,
      terrainProvider: new EllipsoidTerrainProvider(),
      animation: false,
      timeline: false,
      baseLayerPicker: false,
      geocoder: false,
      homeButton: false,
      sceneModePicker: false,
      navigationHelpButton: false,
      fullscreenButton: false,
      infoBox: false,
      selectionIndicator: false,
      scene3DOnly: true,
      skyBox: false,
      requestRenderMode: true,
      maximumRenderTimeChange: Infinity,
      shouldAnimate: false,
      showRenderLoopErrors: false,
      msaaSamples: 1,
    })
    const active = viewer
    const { scene, camera } = active
    scene.canvas.setAttribute(
      'aria-label',
      'Interactive Earth. Use the adjacent camera controls to zoom, return home or orient north.',
    )
    scene.backgroundColor = Color.fromCssColorString('#080d14')
    if (scene.sun) scene.sun.show = false
    if (scene.moon) scene.moon.show = false
    scene.globe.baseColor = Color.fromCssColorString('#17364b')
    scene.globe.enableLighting = false
    scene.fog.enabled = false
    scene.screenSpaceCameraController.minimumZoomDistance = MIN_ALTITUDE
    scene.screenSpaceCameraController.maximumZoomDistance = MAX_ALTITUDE
    camera.percentageChanged = 0.001
    active.useBrowserRecommendedResolution = true
    active.resolutionScale = 1
    const local = new UrlTemplateImageryProvider({
      url: '/cesium/Assets/Textures/NaturalEarthII/{z}/{x}/{reverseY}.jpg',
      tilingScheme: new GeographicTilingScheme(),
      minimumLevel: 0,
      maximumLevel: 2,
      credit: new Credit(
        '<a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener noreferrer">Made with Natural Earth</a>',
        true,
      ),
      enablePickFeatures: false,
    })
    const localLayer = active.imageryLayers.addImageryProvider(local)
    let imageryWarning = false
    cleanups.push(
      local.errorEvent.addEventListener(() => {
        imageryWarning = true
        onStatus({
          kind: 'warning',
          message:
            'Local basemap imagery could not load. The Earth and camera controls remain available. Retry to reload the assets.',
        })
      }),
    )
    let initialTiles = false
    const loadingDeadline = later(() => {
      if (!initialTiles) {
        onStatus({
          kind: 'warning',
          message:
            'Basemap tiles are taking longer than expected. You can continue navigating or retry.',
        })
      }
    }, 12000)
    cleanups.push(
      scene.postRender.addEventListener(() => {
        if (!initialTiles && scene.globe.tilesLoaded) {
          initialTiles = true
          clearTimeout(loadingDeadline)
          if (!imageryWarning) onStatus({ kind: 'ready' })
        }
      }),
    )
    cleanups.push(
      scene.renderError.addEventListener(() => {
        failed = true
        active.useDefaultRenderLoop = false
        onStatus({
          kind: 'error',
          message:
            'The globe renderer stopped. Check browser graphics acceleration, then retry.',
        })
      }),
    )
    const contextLost = (event: Event) => {
      event.preventDefault()
      failed = true
      active.useDefaultRenderLoop = false
      onStatus({
        kind: 'error',
        message:
          'The browser lost its graphics context. Close other graphics-heavy tabs, then retry the globe.',
      })
    }
    scene.canvas.addEventListener('webglcontextlost', contextLost)
    cleanups.push(() =>
      scene.canvas.removeEventListener('webglcontextlost', contextLost),
    )
    let cursor: GeoPoint | null = null
    let telemetryTimer: ReturnType<typeof setTimeout> | undefined
    const publish = () => {
      telemetryTimer = undefined
      if (destroyed || failed) return
      const position = camera.positionCartographic
      const point = {
        latitude: CesiumMath.toDegrees(position.latitude),
        longitude: CesiumMath.toDegrees(position.longitude),
      }
      const data: Telemetry = {
        cursor,
        camera:
          validPoint(point) && Number.isFinite(position.height)
            ? {
                ...point,
                altitude: Math.max(0, position.height),
                heading: CesiumMath.toDegrees(camera.heading),
              }
            : null,
      }
      onTelemetry(data)
    }
    const schedule = () => {
      if (telemetryTimer === undefined)
        telemetryTimer = setTimeout(publish, 200)
    }
    cleanups.push(() => clearTimeout(telemetryTimer))
    cleanups.push(camera.changed.addEventListener(schedule))
    const handler = new ScreenSpaceEventHandler(scene.canvas)
    const region = createRegionLayer(active)
    cleanups.push(() => region.destroy())
    const aircraft = createAircraftLayer(active.entities, () =>
      scene.requestRender(),
    )
    cleanups.push(() => aircraft.destroy())
    const satellites = createSatelliteLayer(active.entities, () =>
      scene.requestRender(),
    )
    cleanups.push(() => satellites.destroy())
    const weather = createWeatherLayer(active.entities, () =>
      scene.requestRender(),
    )
    cleanups.push(() => weather.destroy())
    let seismic: ReturnType<typeof createSeismicLayer> | null = null
    cleanups.push(() => seismic?.destroy())
    const vessels = createVesselLayer(active.entities, () =>
      scene.requestRender(),
    )
    cleanups.push(() => vessels.destroy())
    handler.setInputAction((event: { position: Cartesian2 }) => {
      if (region.pick(event.position)) return
      const picks = scene.drillPick(event.position, 8)
      const cluster = preferredSeismicPick(
        picks.map((picked) => seismic?.pick(picked?.id) ?? null),
      )
      if (cluster?.kind === 'cluster') {
        options.onSeismicClusterSelect?.(cluster.ids)
        return
      }
      for (const picked of picks) {
        const quake = seismic?.pick(picked?.id)
        if (quake) {
          if (quake.kind === 'event') options.onSeismicSelect?.(quake.id)
          else options.onSeismicClusterSelect?.(quake.ids)
          break
        }
        const vessel = picked?.id?.id ? vessels.pick(picked.id.id) : null
        if (vessel) {
          options.onVesselSelect?.(vessel)
          break
        }
        const satellite = picked?.id?.id ? satellites.pick(picked.id.id) : null
        if (satellite) {
          options.onSatelliteSelect?.(satellite)
          break
        }
        const key = picked?.id?.id ? aircraft.pick(picked.id.id) : null
        if (key) {
          options.onAircraftSelect?.(key)
          break
        }
      }
    }, ScreenSpaceEventType.LEFT_CLICK)
    cleanups.push(() => {
      if (!handler.isDestroyed()) handler.destroy()
    })
    handler.setInputAction((movement: { endPosition: Cartesian2 }) => {
      const picked = camera.pickEllipsoid(
        movement.endPosition,
        scene.globe.ellipsoid,
      )
      const position = picked ? Cartographic.fromCartesian(picked) : undefined
      cursor = position
        ? {
            latitude: CesiumMath.toDegrees(position.latitude),
            longitude: CesiumMath.toDegrees(position.longitude),
          }
        : null
      schedule()
    }, ScreenSpaceEventType.MOUSE_MOVE)
    const leave = () => {
      cursor = null
      schedule()
    }
    scene.canvas.addEventListener('mouseleave', leave)
    scene.canvas.addEventListener('pointerleave', leave)
    cleanups.push(() => scene.canvas.removeEventListener('mouseleave', leave))
    cleanups.push(() => scene.canvas.removeEventListener('pointerleave', leave))
    const resize = new ResizeObserver(() => {
      if (!destroyed) {
        active.resize()
        scene.requestRender()
      }
    })
    resize.observe(container)
    cleanups.push(() => resize.disconnect())
    const visibility = () => {
      if (!destroyed) {
        active.useDefaultRenderLoop = !document.hidden && !failed
        if (!document.hidden) {
          active.resize()
          scene.requestRender()
        }
      }
    }
    document.addEventListener('visibilitychange', visibility)
    cleanups.push(() =>
      document.removeEventListener('visibilitychange', visibility),
    )
    const setPose = (pose: typeof HOME) => ({
      destination: Cartesian3.fromDegrees(
        pose.longitude,
        pose.latitude,
        pose.altitude,
      ),
      orientation: {
        heading: CesiumMath.toRadians(pose.heading),
        pitch: CesiumMath.toRadians(pose.pitch),
        roll: 0,
      },
    })
    camera.setView(setPose(HOME))
    publish()
    scene.requestRender()
    const token = options.ionToken?.trim()
    if (token) {
      let settled = false
      const deadline = later(() => {
        settled = true
        imageryWarning = true
        onStatus({
          kind: 'warning',
          message:
            'Optional ion imagery timed out. Using the local Natural Earth basemap.',
        })
      }, 8000)
      void IonImageryProvider.fromAssetId(IonWorldImageryStyle.AERIAL, {
        accessToken: token,
      })
        .then((provider) => {
          if (destroyed || settled) return
          settled = true
          clearTimeout(deadline)
          const layer = active.imageryLayers.addImageryProvider(provider)
          cleanups.push(
            provider.errorEvent.addEventListener(() => {
              imageryWarning = true
              active.imageryLayers.remove(layer, true)
              localLayer.show = true
              onStatus({
                kind: 'warning',
                message:
                  'Optional ion imagery failed. Using the local Natural Earth basemap.',
              })
              scene.requestRender()
            }),
          )
          scene.requestRender()
        })
        .catch(() => {
          if (destroyed || settled) return
          settled = true
          imageryWarning = true
          clearTimeout(deadline)
          onStatus({
            kind: 'warning',
            message:
              'Optional ion imagery is unavailable. Using the local Natural Earth basemap.',
          })
        })
    }
    signal.addEventListener('abort', destroy, { once: true })
    cleanups.push(() => signal.removeEventListener('abort', destroy))
    return {
      destroy,
      region: region.update,
      selectRegion: region.select,
      seismic: (events, selected) => {
        if (destroyed || failed) return
        if (events.length === 0) {
          seismic?.destroy()
          seismic = null
        } else {
          seismic ??= createSeismicLayer(active)
          seismic.update(events, selected)
        }
      },
      focusSeismicCluster: (ids, reducedMotion) =>
        seismic?.zoom(ids, reducedMotion),
      weather: (points, opacity) => {
        if (!destroyed && !failed) weather.update(points, opacity)
      },
      vessels: (objects, selected, trail, now) => {
        if (!destroyed && !failed) vessels.update(objects, selected, trail, now)
      },
      satellites: (objects, selected, track, pending) => {
        if (!destroyed && !failed)
          satellites.update(objects, selected, track, pending)
      },
      focusSatellite: (object, reducedMotion) => {
        if (destroyed || failed) return
        const plan = satelliteCameraPlan(object, reducedMotion)
        if (!plan) return
        camera.cancelFlight()
        camera.flyTo({
          destination: Cartesian3.fromDegrees(
            plan.longitude,
            plan.latitude,
            plan.altitude,
          ),
          orientation: { heading: 0, pitch: -Math.PI / 2, roll: 0 },
          duration: plan.duration,
        })
        scene.requestRender()
      },
      aircraft: (objects, selected, now) => {
        if (!destroyed && !failed) aircraft.update(objects, selected, now)
      },
      locate: (location, reducedMotion) => {
        if (destroyed || failed || !validPoint(location)) return
        camera.cancelFlight()
        active.entities.removeById('atlas-selected-location')
        active.entities.add({
          id: 'atlas-selected-location',
          position: Cartesian3.fromDegrees(
            location.longitude,
            location.latitude,
          ),
          point: {
            pixelSize: 10,
            color: Color.CYAN,
            outlineColor: Color.BLACK,
            outlineWidth: 2,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          },
          label: {
            text: location.name,
            font: '14px sans-serif',
            fillColor: Color.WHITE,
            outlineColor: Color.BLACK,
            outlineWidth: 3,
            verticalOrigin: VerticalOrigin.BOTTOM,
            pixelOffset: new Cartesian2(0, -14),
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          },
        })
        camera.flyTo({
          destination: Cartesian3.fromDegrees(
            location.longitude,
            location.latitude,
            120000,
          ),
          orientation: { heading: 0, pitch: -Math.PI / 2, roll: 0 },
          duration: reducedMotion ? 0 : 1.2,
        })
        scene.requestRender()
      },
      command: (command, reducedMotion) => {
        if (destroyed) return
        camera.cancelFlight()
        const position = camera.positionCartographic
        const pose = {
          longitude: CesiumMath.toDegrees(position.longitude),
          latitude: CesiumMath.toDegrees(position.latitude),
          altitude: position.height,
          heading: CesiumMath.toDegrees(camera.heading),
          pitch: CesiumMath.toDegrees(camera.pitch),
        }
        const target = camera.pickEllipsoid(
          new Cartesian2(
            scene.canvas.clientWidth / 2,
            scene.canvas.clientHeight / 2,
          ),
          scene.globe.ellipsoid,
        )
        const center = target ? Cartographic.fromCartesian(target) : null
        const plan = planCamera(
          command,
          pose,
          center
            ? {
                latitude: CesiumMath.toDegrees(center.latitude),
                longitude: CesiumMath.toDegrees(center.longitude),
              }
            : null,
          reducedMotion,
        )
        if (plan.kind === 'zoom') camera.zoomIn(plan.distance)
        else camera.flyTo({ ...setPose(plan.pose), duration: plan.duration })
        scene.requestRender()
        schedule()
      },
    }
  } catch (error) {
    destroy()
    throw error
  }
}
