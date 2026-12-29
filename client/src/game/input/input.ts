import { isTouchDevice } from './device'
import { gun } from '../combat/gun'
import { isSpray, TOOLS, tools, type Tool } from '../combat/tools'
import { changeStation } from '../audio/radio'
import { useCast } from '../player/cast'
import { openMenu, paused } from '../menu'
import { drive } from '../vehicle/vehicleStore'

/** Mutable input/camera state read every frame. Deliberately outside React state to avoid re-renders. */
export const input = {
  keys: new Set<string>(),
  jumpQueued: false,
  interactQueued: false,
  punchQueued: false,
  /** Dive while swimming: the left mouse button or the punch button of a phone, held (or F). */
  diveHeld: false,
  /** Fists up, from the button of a phone (X or the right mouse button otherwise). */
  guardHeld: false,
  /** Something else to hold ('next': the following one), and reload the revolver. */
  toolQueued: null as Tool | 'next' | null,
  /** The can is being pressed. */
  sprayHeld: false,
  reloadQueued: false,
  /** 'aimed' goes where the camera looks; 'auto' (a tap on a phone) picks the person in front. */
  fireQueued: null as 'aimed' | 'auto' | null,
  /** Right mouse button, or the fire button held on a phone. */
  aimHeld: false,
  aimAssist: false,
  /** Analog movement from the on-screen joystick; x +1 = right, z +1 = forward. */
  stick: { x: 0, z: 0 },
  /** The phone held like a steering wheel (tilt.ts), +1 = right. Only vehicles read it. */
  wheel: 0,
}

export { isTouchDevice }

export const cameraRig = {
  yaw: 0,
  pitch: 0.35,
  distance: 6,
  /** Seen from high above while driving, like the old top-down games. */
  aerial: false,
  /** performance.now() of the last manual camera input; the chase camera only recentres after a pause. */
  lastLook: 0,
}

const MIN_PITCH = -0.15
/** Aiming may look higher than walking around does. */
const AIM_MIN_PITCH = -0.5
const MAX_PITCH = 1.2
const MIN_DISTANCE = 3
const MAX_DISTANCE = 12
const MOUSE_SENSITIVITY = 0.0025
const TOUCH_SENSITIVITY = 0.006

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Turns the camera by a drag in pixels. */
export function lookBy(dx: number, dy: number, sensitivity: number): void {
  cameraRig.yaw -= dx * sensitivity
  cameraRig.pitch = clamp(cameraRig.pitch + dy * sensitivity, gun.aiming ? AIM_MIN_PITCH : MIN_PITCH, MAX_PITCH)
  cameraRig.lastLook = performance.now()
}

/** Street view or bird's-eye view while driving; remembered for the next car. */
export function toggleAerial(): void {
  if (drive.driving) cameraRig.aerial = !cameraRig.aerial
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

/** What the player asks of a vehicle: the same, plus the tilt of the phone. */
export function driveAxes(keys: ReadonlySet<string>): MoveAxes {
  const { x, z } = readAxes(keys)
  return { x: clamp(x + input.wheel, -1, 1), z }
}

export function isSprinting(keys: ReadonlySet<string>, stick: MoveAxes = input.stick): boolean {
  return keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(stick.x, stick.z) >= STICK_RUN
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

export function consumeTool(): Tool | 'next' | null {
  const queued = input.toolQueued
  input.toolQueued = null
  return queued
}

export function consumeReload(): boolean {
  const queued = input.reloadQueued
  input.reloadQueued = false
  return queued
}

export function consumeFire(): 'aimed' | 'auto' | null {
  const queued = input.fireQueued
  input.fireQueued = null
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
    // The menu or the character selector is open: their buttons use the keyboard.
    if (!useCast.getState().chosen || paused()) return
    if (GAME_KEYS.has(e.code)) e.preventDefault()
    if (e.code === 'Space' && !e.repeat) input.jumpQueued = true
    if (e.code === 'KeyE' && !e.repeat) input.interactQueued = true
    if (e.code === 'KeyF' && !e.repeat) input.punchQueued = true
    if (e.code === 'KeyV' && !e.repeat) toggleAerial()
    if (e.code === 'KeyQ' && !e.repeat) input.toolQueued = 'next'
    if (/^Digit[1-5]$/.test(e.code) && !e.repeat) input.toolQueued = TOOLS[Number(e.code[5]) - 1]!
    if (e.code === 'KeyR' && !e.repeat) {
      if (drive.driving) changeStation(1)
      else input.reloadQueued = true
    }
    if (e.code === 'KeyT' && !e.repeat && drive.driving) changeStation(-1)
    if (e.code === 'Tab') {
      e.preventDefault()
      if (!e.repeat) openMenu('player')
    }
    if (e.code === 'KeyC' && !e.repeat) useCast.getState().toggleShirt()
    input.keys.add(e.code)
  }
  const onKeyUp = (e: KeyboardEvent): void => {
    input.keys.delete(e.code)
  }
  const onBlur = (): void => {
    input.keys.clear()
    input.stick.x = input.stick.z = 0
    input.aimHeld = input.diveHeld = input.guardHeld = input.sprayHeld = false
  }
  let dragged = false
  const onMouseDown = (e: MouseEvent): void => {
    dragged = false
    if (document.pointerLockElement !== canvas) return
    // With the mouse captured, the left button uses whatever is in the hand.
    if (e.button === 0) {
      input.diveHeld = true
      if (isSpray(tools.held)) input.sprayHeld = true
      else if (gun.drawn) input.fireQueued = 'aimed'
      else input.punchQueued = true
    }
    if (e.button === 2) {
      input.aimHeld = true
      input.aimAssist = false
    }
  }
  const onMouseUp = (e: MouseEvent): void => {
    if (e.button === 2) input.aimHeld = false
    if (e.button === 0) input.diveHeld = input.sprayHeld = false
  }
  const onContextMenu = (e: Event): void => e.preventDefault()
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
    lookBy(e.movementX, e.movementY, MOUSE_SENSITIVITY * (gun.aiming ? 0.6 : 1))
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
      lookBy(dx, dy, TOUCH_SENSITIVITY)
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
  window.addEventListener('mouseup', onMouseUp)
  canvas.addEventListener('contextmenu', onContextMenu)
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
    window.removeEventListener('mouseup', onMouseUp)
    canvas.removeEventListener('contextmenu', onContextMenu)
    canvas.removeEventListener('click', onClick)
    canvas.removeEventListener('wheel', onWheel)
  }
}
