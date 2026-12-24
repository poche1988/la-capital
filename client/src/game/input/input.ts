/** Mutable input/camera state read every frame. Deliberately outside React state to avoid re-renders. */
export const input = {
  keys: new Set<string>(),
  jumpQueued: false,
  interactQueued: false,
  punchQueued: false,
  /** Analog movement from the on-screen joystick; x +1 = right, z +1 = forward. */
  stick: { x: 0, z: 0 },
}

/** Phones and tablets get on-screen controls. `?touch=1` forces them on a desktop for testing. */
export const isTouchDevice: boolean =
  typeof window !== 'undefined' &&
  (new URLSearchParams(window.location.search).get('touch') === '1' || window.matchMedia?.('(pointer: coarse)').matches === true)

export const cameraRig = {
  yaw: 0,
  pitch: 0.35,
  distance: 6,
  /** performance.now() of the last manual camera input; the chase camera only recentres after a pause. */
  lastLook: 0,
}

const MIN_PITCH = -0.15
const MAX_PITCH = 1.2
const MIN_DISTANCE = 3
const MAX_DISTANCE = 12
const MOUSE_SENSITIVITY = 0.0025
const TOUCH_SENSITIVITY = 0.006

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export interface MoveAxes {
  /** +1 = right. */
  readonly x: number
  /** +1 = forward. */
  readonly z: number
}

/** Stick deflection (0..1) past which walking turns into running, so one thumb controls both. */
export const STICK_RUN = 0.9

export function readAxes(keys: ReadonlySet<string>, stick: MoveAxes = input.stick): MoveAxes {
  const x = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0) + stick.x
  const z = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0) + stick.z
  return { x: clamp(x, -1, 1), z: clamp(z, -1, 1) }
}

export function isSprinting(keys: ReadonlySet<string>, stick: MoveAxes = input.stick): boolean {
  return keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Space') || Math.hypot(stick.x, stick.z) >= STICK_RUN
}

/** Maps a touch offset from the joystick centre (screen pixels, +y down) to clamped stick axes with a small dead zone. */
export function stickFromOffset(dx: number, dy: number, radius: number): MoveAxes {
  const length = Math.hypot(dx, dy)
  if (length < radius * 0.12) return { x: 0, z: 0 }
  const scale = Math.min(1, length / radius) / length
  return { x: dx * scale, z: -dy * scale }
}

/** Taps a key for listeners that only know the keyboard (map, time of day). */
export function tapKey(code: string): void {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code }))
}

export function consumeInteract(): boolean {
  const queued = input.interactQueued
  input.interactQueued = false
  return queued
}

export function consumePunch(): boolean {
  const queued = input.punchQueued
  input.punchQueued = false
  return queued
}

export function consumeJump(): boolean {
  const queued = input.jumpQueued
  input.jumpQueued = false
  return queued
}

const GAME_KEYS = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])

function isTextTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement
}

/** Registers keyboard, mouse-look (pointer lock) and zoom handlers. Returns a cleanup function. */
export function attachInput(canvas: HTMLElement): () => void {
  const onKeyDown = (e: KeyboardEvent): void => {
    if (isTextTarget(e.target)) return
    if (GAME_KEYS.has(e.code)) e.preventDefault()
    if (e.code === 'Space' && !e.repeat) input.jumpQueued = true
    if (e.code === 'KeyE' && !e.repeat) input.interactQueued = true
    if (e.code === 'KeyF' && !e.repeat) input.punchQueued = true
    input.keys.add(e.code)
  }
  const onKeyUp = (e: KeyboardEvent): void => {
    input.keys.delete(e.code)
  }
  const onBlur = (): void => {
    input.keys.clear()
    input.stick.x = input.stick.z = 0
  }
  let dragged = false
  const onMouseDown = (e: MouseEvent): void => {
    dragged = false
    // With the mouse captured, the left button throws a punch.
    if (e.button === 0 && document.pointerLockElement === canvas) input.punchQueued = true
  }
  const onClick = async (): Promise<void> => {
    if (dragged || isTouchDevice || document.pointerLockElement === canvas) return
    try {
      await canvas.requestPointerLock?.()
    } catch {
      // Embedded browsers can reject pointer lock. Dragging and arrow keys still work.
    }
  }
  const onMouseMove = (e: MouseEvent): void => {
    if (document.pointerLockElement !== canvas) {
      if (e.target !== canvas || !(e.buttons & 1)) return
      dragged = true
    }
    cameraRig.yaw -= e.movementX * MOUSE_SENSITIVITY
    cameraRig.pitch = clamp(cameraRig.pitch + e.movementY * MOUSE_SENSITIVITY, MIN_PITCH, MAX_PITCH)
    cameraRig.lastLook = performance.now()
  }
  // Touch: one finger on the scene orbits the camera, two fingers pinch to zoom.
  const touches = new Map<number, { x: number; y: number }>()
  let pinch = 0
  const pinchSpan = (): number => {
    const [a, b] = [...touches.values()]
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  const onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch') return
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    canvas.setPointerCapture?.(e.pointerId)
    pinch = pinchSpan()
  }
  const onPointerMove = (e: PointerEvent): void => {
    const last = touches.get(e.pointerId)
    if (!last) return
    const dx = e.clientX - last.x
    const dy = e.clientY - last.y
    last.x = e.clientX
    last.y = e.clientY
    if (touches.size === 1) {
      cameraRig.yaw -= dx * TOUCH_SENSITIVITY
      cameraRig.pitch = clamp(cameraRig.pitch + dy * TOUCH_SENSITIVITY, MIN_PITCH, MAX_PITCH)
      cameraRig.lastLook = performance.now()
    } else if (touches.size === 2) {
      const span = pinchSpan()
      if (pinch > 0) cameraRig.distance = clamp(cameraRig.distance * (pinch / span), MIN_DISTANCE, MAX_DISTANCE)
      pinch = span
    }
  }
  const onPointerUp = (e: PointerEvent): void => {
    touches.delete(e.pointerId)
    pinch = pinchSpan()
  }
  const onWheel = (e: WheelEvent): void => {
    cameraRig.distance = clamp(cameraRig.distance + Math.sign(e.deltaY) * 0.6, MIN_DISTANCE, MAX_DISTANCE)
  }

  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onBlur)
  document.addEventListener('mousemove', onMouseMove)
  canvas.addEventListener('mousedown', onMouseDown)
  canvas.addEventListener('click', onClick)
  canvas.addEventListener('wheel', onWheel, { passive: true })
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerUp)
  return () => {
    canvas.removeEventListener('pointerdown', onPointerDown)
    canvas.removeEventListener('pointermove', onPointerMove)
    canvas.removeEventListener('pointerup', onPointerUp)
    canvas.removeEventListener('pointercancel', onPointerUp)
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('blur', onBlur)
    document.removeEventListener('mousemove', onMouseMove)
    canvas.removeEventListener('mousedown', onMouseDown)
    canvas.removeEventListener('click', onClick)
    canvas.removeEventListener('wheel', onWheel)
  }
}
