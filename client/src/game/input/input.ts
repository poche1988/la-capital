/** Mutable input/camera state read every frame. Deliberately outside React state to avoid re-renders. */
export const input = {
  keys: new Set<string>(),
  jumpQueued: false,
  interactQueued: false,
}

export const cameraRig = {
  yaw: 0,
  pitch: 0.35,
  distance: 6,
}

const MIN_PITCH = -0.15
const MAX_PITCH = 1.2
const MIN_DISTANCE = 3
const MAX_DISTANCE = 12
const MOUSE_SENSITIVITY = 0.0025

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export interface MoveAxes {
  /** +1 = right. */
  readonly x: number
  /** +1 = forward. */
  readonly z: number
}

export function readAxes(keys: ReadonlySet<string>): MoveAxes {
  const x = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0)
  const z = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0)
  return { x, z }
}

export function isSprinting(keys: ReadonlySet<string>): boolean {
  return keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Space')
}

export function consumeInteract(): boolean {
  const queued = input.interactQueued
  input.interactQueued = false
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
    input.keys.add(e.code)
  }
  const onKeyUp = (e: KeyboardEvent): void => {
    input.keys.delete(e.code)
  }
  const onBlur = (): void => {
    input.keys.clear()
  }
  let dragged = false
  const onMouseDown = (): void => {
    dragged = false
  }
  const onClick = async (): Promise<void> => {
    if (dragged || document.pointerLockElement === canvas) return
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
  return () => {
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('blur', onBlur)
    document.removeEventListener('mousemove', onMouseMove)
    canvas.removeEventListener('mousedown', onMouseDown)
    canvas.removeEventListener('click', onClick)
    canvas.removeEventListener('wheel', onWheel)
  }
}
