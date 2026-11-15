// Picking renders an offscreen pass and can synchronously read GPU pixels.
// Coalesce motion; never pick during a drag, wheel gesture or camera flight.
export function createHover(pick: (x: number, y: number) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let dragging = false
  const cancel = () => clearTimeout(timer)
  return {
    move(x: number, y: number, cameraMoving: boolean) {
      cancel()
      if (!dragging && !cameraMoving) timer = setTimeout(() => pick(x, y), 100)
    },
    down() {
      dragging = true
      cancel()
    },
    up() {
      dragging = false
    },
    cancel,
    destroy: cancel,
  }
}
