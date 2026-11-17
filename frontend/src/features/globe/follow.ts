import {
  BoundingSphere,
  Cartesian3,
  HeadingPitchRange,
  JulianDate,
  Matrix4,
  type Viewer,
} from 'cesium'
import type { FollowTarget } from './TrackingContext'
export function createFollow(
  viewer: Viewer,
  report: (message: string) => void,
) {
  let target: FollowTarget | null = null,
    frame: number | undefined,
    last = 0,
    locked = false,
    range = 20000
  const scratch = new Cartesian3()
  const position = () =>
    target
      ? viewer.entities
          .getById(
            target.kind === 'aircraft'
              ? `atlas-aircraft:${target.key}`
              : `atlas-satellite:${target.key}`,
          )
          ?.position?.getValue(JulianDate.now(), scratch)
      : undefined
  const offset = () => {
    const entity =
      target?.kind === 'aircraft'
        ? viewer.entities.getById(`atlas-aircraft:${target.key}`)
        : null
    const angle = entity?.billboard?.rotation?.getValue(JulianDate.now()) ?? 0
    return new HeadingPitchRange(
      target?.perspective === 'behind'
        ? target.kind === 'aircraft'
          ? -angle
          : 0
        : 0,
      target?.perspective === 'behind' ? -0.4 : -1.4,
      range,
    )
  }
  function stop(reason?: string) {
    target = null
    locked = false
    if (frame !== undefined) cancelAnimationFrame(frame)
    frame = undefined
    viewer.camera.cancelFlight()
    viewer.camera.lookAtTransform(Matrix4.IDENTITY)
    viewer.scene.requestRender()
    if (reason) report(reason)
  }
  function tick(now: number) {
    if (!target) return
    if (now - last >= 32) {
      last = now
      const p = position()
      if (!p) {
        stop('Follow stopped: object unavailable.')
        return
      }
      if (locked) viewer.camera.lookAt(p, offset())
      viewer.scene.requestRender()
    }
    frame = requestAnimationFrame(tick)
  }
  function start(value: FollowTarget, reduced: boolean) {
    stop()
    target = value
    range = value.kind === 'satellite' ? 1800000 : 20000
    const p = position()
    if (!p) {
      stop('Follow stopped: position unavailable.')
      return
    }
    viewer.camera.flyToBoundingSphere(
      new BoundingSphere(Cartesian3.clone(p), 0),
      {
        offset: offset(),
        duration: reduced ? 0 : 0.8,
        complete: () => {
          locked = true
        },
      },
    )
    frame = requestAnimationFrame(tick)
  }
  const drag = () => {
    if (target) stop('Follow paused by manual camera movement.')
  }
  const wheel = (event: WheelEvent) => {
    if (!target) return
    event.preventDefault()
    event.stopImmediatePropagation()
    range = Math.min(
      20000000,
      Math.max(
        target.kind === 'aircraft' ? 2000 : 100000,
        range * Math.exp(Math.sign(event.deltaY) * 0.15),
      ),
    )
    viewer.scene.requestRender()
  }
  viewer.scene.canvas.addEventListener('pointerdown', drag, true)
  viewer.scene.canvas.addEventListener('wheel', wheel, {
    passive: false,
    capture: true,
  })
  return {
    start,
    stop,
    active: () => target !== null,
    zoom: (inward: boolean) => {
      range = Math.min(
        20000000,
        Math.max(
          target?.kind === 'aircraft' ? 2000 : 100000,
          range * (inward ? 0.7 : 1.4),
        ),
      )
    },
    destroy: () => {
      stop()
      viewer.scene.canvas.removeEventListener('pointerdown', drag, true)
      viewer.scene.canvas.removeEventListener('wheel', wheel, true)
    },
  }
}
