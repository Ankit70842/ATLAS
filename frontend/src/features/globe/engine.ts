import { createGlobalLayer } from './globalLayer'
import { createImagery } from './imagery'
import { createTerrain } from './terrain'
import { createHover } from './hover'
import { createSeismicLayer, preferredSeismicPick } from './seismicLayer'
import { createWeatherLayer } from './weatherLayer'
import { createRegionLayer } from './regionLayer'
import {
  Viewer,
  EllipsoidTerrainProvider,
  Color,
  Cartesian2,
  Cartesian3,
  Cartographic,
  Math as CesiumMath,
  ScreenSpaceEventHandler,
  ScreenSpaceEventType,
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
import { createSatelliteLayer } from './satelliteLayer'
import { createAircraftLayer } from './aircraftLayer'
import { createFollow } from './follow'
import { createAircraftTrail } from './aircraftTrail'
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
    scene.backgroundColor = Color.fromCssColorString('#070a10')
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
    let minimumAltitude = MIN_ALTITUDE
    const preserveCloseCamera = () => {
      // A coarser basemap must not make Cesium's collision controller push an
      // existing close camera outward. Raise the floor as the user zooms out.
      scene.screenSpaceCameraController.minimumZoomDistance = Math.max(
        1,
        Math.min(minimumAltitude, camera.positionCartographic.height),
      )
    }
    const imagery = createImagery(
      active,
      (state) => {
        if (state.active !== 'ion' || state.phase === 'fallback')
          minimumAltitude = MIN_ALTITUDE
        else if (state.phase === 'ready') minimumAltitude = 150
        preserveCloseCamera()
        options.onImagery?.(state)
      },
      options.ionRevision,
    )
    cleanups.push(() => imagery.destroy())
    const terrain = createTerrain(
      active,
      (message) => options.onTerrain?.(message),
      options.ionRevision,
    )
    cleanups.push(() => terrain.destroy())
    imagery.select('offline')
    onStatus({ kind: 'ready' })
    // Disable speculative terrain siblings/ancestors for bounded visible-tile work.
    scene.globe.preloadAncestors = false
    scene.globe.preloadSiblings = false
    scene.globe.showGroundAtmosphere = true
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
    let cameraMoving = false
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
      const focusCartesian = camera.pickEllipsoid(
        new Cartesian2(
          scene.canvas.clientWidth / 2,
          scene.canvas.clientHeight / 2,
        ),
        scene.globe.ellipsoid,
      )
      const center = focusCartesian
        ? Cartographic.fromCartesian(focusCartesian)
        : position
      const data: Telemetry = {
        cursor,
        moving: cameraMoving,
        following: follow.active(),
        focus: focusCartesian
          ? {
              latitude: CesiumMath.toDegrees(center.latitude),
              longitude: CesiumMath.toDegrees(center.longitude),
            }
          : null,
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
      // The existing 200 ms telemetry throttle also keeps reference decluttering
      // in step with follow-camera zoom and motion, without a per-frame scan.
      refreshGlobal()
    }
    const schedule = () => {
      if (telemetryTimer === undefined)
        telemetryTimer = setTimeout(publish, 200)
    }
    cleanups.push(() => clearTimeout(telemetryTimer))
    cleanups.push(
      camera.changed.addEventListener(() => {
        preserveCloseCamera()
        schedule()
      }),
    )
    const handler = new ScreenSpaceEventHandler(scene.canvas)
    const region = createRegionLayer(active)
    cleanups.push(() => region.destroy())
    const aircraft = createAircraftLayer(active.entities, () =>
      scene.requestRender(),
    )
    cleanups.push(() => aircraft.destroy())
    const follow = createFollow(active, (message) =>
      options.onFollowStop?.(message),
    )
    const recordedTrail = createAircraftTrail(active.entities, () =>
      scene.requestRender(),
    )
    cleanups.push(
      () => follow.destroy(),
      () => recordedTrail.destroy(),
    )
    const satellites = createSatelliteLayer(active.entities, () =>
      scene.requestRender(),
    )
    cleanups.push(() => satellites.destroy())
    const globalLayers = createGlobalLayer(active.entities, () =>
      scene.requestRender(),
    )
    cleanups.push(() => globalLayers.destroy())
    let globalItems: import('../global/model').GlobalItem[] = []
    let globalSelected: string | null = null
    const refreshGlobal = () => {
      const rect = camera.computeViewRectangle(scene.globe.ellipsoid)
      globalLayers.update(globalItems, {
        altitude: camera.positionCartographic.height,
        selected: globalSelected,
        bounds: rect
          ? {
              west: CesiumMath.toDegrees(rect.west),
              east: CesiumMath.toDegrees(rect.east),
              south: CesiumMath.toDegrees(rect.south),
              north: CesiumMath.toDegrees(rect.north),
            }
          : undefined,
      })
    }
    cleanups.push(camera.moveEnd.addEventListener(refreshGlobal))
    const weather = createWeatherLayer(active.entities, () =>
      scene.requestRender(),
    )
    cleanups.push(() => weather.destroy())
    let seismic: ReturnType<typeof createSeismicLayer> | null = null
    cleanups.push(() => seismic?.destroy())
    handler.setInputAction((event: { position: Cartesian2 }) => {
      if (region.pick(event.position)) return
      const picks = scene.drillPick(event.position, 8)
      // Tracking objects win overlapping picks over infrastructure.
      for (const hit of picks) {
        const id = hit?.id?.id
        if (!id) continue
        const plane = aircraft.pick(id),
          satellite = satellites.pick(id)
        if (plane) {
          options.onAircraftSelect?.(plane)
          return
        }
        if (satellite) {
          options.onSatelliteSelect?.(satellite)
          return
        }
      }
      if (
        !picks.some(
          (hit) =>
            seismic?.pick(hit?.id) ||
            (hit?.id?.id && globalLayers.pick(hit.id.id)),
        )
      )
        options.onDeselect?.()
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
        const satellite = picked?.id?.id ? satellites.pick(picked.id.id) : null
        if (satellite) {
          options.onSatelliteSelect?.(satellite)
          break
        }
        const reference = picked?.id?.id
          ? globalLayers.pick(picked.id.id)
          : null
        if (reference) {
          if (typeof reference === 'string') options.onGlobalSelect?.(reference)
          else if (!follow.active()) {
            camera.flyTo({
              destination: Cartesian3.fromDegrees(
                reference.longitude,
                reference.latitude,
                Math.max(2000, camera.positionCartographic.height * 0.3),
              ),
              duration: options.reducedMotion?.() ? 0 : 0.6,
            })
          }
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
    const hover = createHover((x, y) => {
      if (destroyed || failed || cameraMoving) return
      const hit = scene.pick(new Cartesian2(x, y))
      scene.canvas.style.cursor = hit?.id ? 'pointer' : 'grab'
      globalLayers.hover(hit?.id?.id ?? null)
    })
    const down = () => {
      hover.down()
      scene.canvas.style.cursor = 'grabbing'
    }
    const up = () => {
      hover.up()
      scene.canvas.style.cursor = 'grab'
    }
    scene.canvas.addEventListener('pointerdown', down)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    scene.canvas.addEventListener('wheel', hover.cancel, { passive: true })
    cleanups.push(
      camera.moveStart.addEventListener(() => {
        cameraMoving = true
        publish()
        hover.cancel()
      }),
    )
    cleanups.push(
      camera.moveEnd.addEventListener(() => {
        cameraMoving = false
        schedule()
      }),
    )
    cleanups.push(() => {
      hover.destroy()
      scene.canvas.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      scene.canvas.removeEventListener('wheel', hover.cancel)
    })
    handler.setInputAction((movement: { endPosition: Cartesian2 }) => {
      hover.move(movement.endPosition.x, movement.endPosition.y, cameraMoving)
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
      hover.cancel()
      cursor = null
      schedule()
    }
    scene.canvas.addEventListener('mouseleave', leave)
    scene.canvas.addEventListener('pointerleave', leave)
    cleanups.push(() => scene.canvas.removeEventListener('mouseleave', leave))
    cleanups.push(() => scene.canvas.removeEventListener('pointerleave', leave))
    const fitFrustum = () => {
      const aspect =
        Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight)
      // Cesium's fov is along the larger dimension. Keep a 50-degree field
      // along the shorter one so the home Earth fits on both portrait and landscape.
      if ('fov' in camera.frustum)
        camera.frustum.fov =
          2 *
          Math.atan(
            Math.tan(CesiumMath.toRadians(25)) * Math.max(aspect, 1 / aspect),
          )
    }
    fitFrustum()
    const resize = new ResizeObserver(() => {
      if (!destroyed) {
        fitFrustum()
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
    signal.addEventListener('abort', destroy, { once: true })
    cleanups.push(() => signal.removeEventListener('abort', destroy))
    let terrainEnabled = false
    return {
      globalLayers: (items, selected) => {
        if (!destroyed && !failed) {
          globalItems = items
          globalSelected = selected ?? null
          refreshGlobal()
        }
      },
      follow: (target, reduced) => {
        if (!destroyed && !failed) {
          if (target) follow.start(target, reduced)
          else follow.stop()
        }
      },
      aircraftTrail: (points) => {
        if (!destroyed && !failed) recordedTrail.update(points)
      },
      configureIon: (revision) => {
        imagery.configure(revision)
        terrain.configure(revision)
        terrain.select(terrainEnabled)
      },
      destroy,
      imagery: imagery.select,
      terrain: (enabled) => {
        terrainEnabled = enabled
        terrain.select(enabled)
      },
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
      satellites: (objects, selected, track, pending, orbit, showOrbit) => {
        if (!destroyed && !failed)
          satellites.update(objects, selected, track, pending, orbit, showOrbit)
      },
      focusSatellite: (object, reducedMotion) => {
        if (destroyed || failed) return
        if (follow.active())
          follow.stop('Follow stopped: locating a satellite.')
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
      aircraft: (objects, selected, now, smooth) => {
        if (!destroyed && !failed)
          aircraft.update(objects, selected, now, smooth)
      },
      locate: (location, reducedMotion) => {
        if (destroyed || failed || !validPoint(location)) return
        if (follow.active()) follow.stop('Follow stopped: location changed.')
        camera.cancelFlight()
        active.entities.removeById('atlas-selected-location')
        if (!location.focusOnly)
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
            location.viewAltitude && Number.isFinite(location.viewAltitude)
              ? Math.max(1500, Math.min(MAX_ALTITUDE, location.viewAltitude))
              : 30000,
          ),
          orientation: { heading: 0, pitch: -Math.PI / 2, roll: 0 },
          duration: reducedMotion ? 0 : 1.2,
        })
        scene.requestRender()
      },
      command: (command, reducedMotion) => {
        if (destroyed) return
        if (follow.active()) {
          if (command === 'zoom-in' || command === 'zoom-out') {
            follow.zoom(command === 'zoom-in')
            return
          }
          follow.stop('Follow stopped by camera command.')
        }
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
          minimumAltitude,
        )
        if (plan.kind === 'zoom')
          camera.flyTo({
            destination: Cartesian3.add(
              camera.positionWC,
              Cartesian3.multiplyByScalar(
                camera.directionWC,
                plan.distance,
                new Cartesian3(),
              ),
              new Cartesian3(),
            ),
            orientation: {
              heading: camera.heading,
              pitch: camera.pitch,
              roll: camera.roll,
            },
            duration: reducedMotion ? 0 : 0.28,
          })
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
