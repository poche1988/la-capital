import { create } from 'zustand'
import { clamp, input } from './input'

/** Steering by leaning the phone, like a wheel. */
export type SteerMode = 'stick' | 'tilt'
export const SENSES = { soft: 32, normal: 23, quick: 15 } as const
export type Sense = keyof typeof SENSES

const MODE = 'la-capital.volante'
const SENSE = 'la-capital.volante.sensibilidad'
const DEG = Math.PI / 180
/** Degrees around the centre that do nothing, so the car runs straight in a hand that is never quite still. */
const DEAD = 1.6
/** A phone with the sensor reports many times a second; one without it never does. */
const PATIENCE = 1500

const read = (key: string): string | null => {
  try {
    return globalThis.localStorage?.getItem(key) ?? null
  } catch {
    return null
  }
}
const write = (key: string, value: string): void => {
  try {
    globalThis.localStorage?.setItem(key, value)
  } catch {
    // Private mode: the choice just is not remembered.
  }
}

/**
 * Degrees that the right-hand side of the screen hangs below the left one, from the angles of `deviceorientation`.
 * It is the height of the screen's own horizontal axis, so it holds for a phone upright, lying back or on its side.
 */
export function leanOf(beta: number, gamma: number, screenAngle: number): number {
  // "Up", seen from the phone: x to its right, y to its top.
  const x = -Math.cos(beta * DEG) * Math.sin(gamma * DEG)
  const y = Math.sin(beta * DEG)
  const right = x * Math.cos(screenAngle * DEG) - y * Math.sin(screenAngle * DEG)
  return Math.asin(clamp(-right, -1, 1)) / DEG
}

/** Turn of the wheel, −1 (left) … 1, for a lean in degrees; gentle near the centre. */
export function wheelFrom(lean: number, full: number): number {
  const past = Math.max(0, Math.abs(lean) - DEAD) / (full - DEAD)
  return Math.sign(lean) * Math.min(1, past) ** 1.3
}

const storedMode = read(MODE)
const storedSense = read(SENSE)
export const useTilt = create<{
  /** Null until the player has been asked. */
  readonly mode: SteerMode | null
  readonly sense: Sense
  /** The sensor is answering: only then do the pedals replace the joystick. */
  readonly live: boolean
  readonly problem: string | null
}>(() => ({
  mode: storedMode === 'tilt' || storedMode === 'stick' ? storedMode : null,
  sense: storedSense !== null && storedSense in SENSES ? (storedSense as Sense) : 'normal',
  live: false,
  problem: null,
}))

let last = 0
let neutral = 0
let listening = false

const screenAngle = (): number => globalThis.screen?.orientation?.angle ?? (globalThis as { orientation?: number }).orientation ?? 0

function onTilt(e: DeviceOrientationEvent): void {
  if (e.beta === null || e.gamma === null) return
  last = leanOf(e.beta, e.gamma, screenAngle())
  const { live, sense } = useTilt.getState()
  if (!live) useTilt.setState({ live: true, problem: null })
  // The car turns its wheels at its own pace, which is smoothing enough.
  input.wheel = wheelFrom(last - neutral, SENSES[sense])
}

function listen(on: boolean): void {
  if (on === listening) return
  listening = on
  if (on) window.addEventListener('deviceorientation', onTilt)
  else window.removeEventListener('deviceorientation', onTilt)
}

type Asking = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> }
const api = (): Asking | undefined => (globalThis as { DeviceOrientationEvent?: Asking }).DeviceOrientationEvent
export const canTilt = (): boolean => api() !== undefined

export function steerWithStick(problem: string | null = null, remember = true): void {
  listen(false)
  input.wheel = 0
  if (remember) write(MODE, 'stick')
  useTilt.setState({ mode: 'stick', live: false, problem })
}

/** Call from a finished touch: iPhones ask for permission, and only then. Returns whether the sensor answers. */
export async function steerWithTilt(): Promise<boolean> {
  try {
    if ((await api()?.requestPermission?.()) === 'denied') {
      steerWithStick('El celu no dio permiso para usar el movimiento. Cerrá la pestaña, abrí el juego de nuevo y tocá «Permitir».', false)
      return false
    }
  } catch {
    steerWithStick('El navegador no dejó usar el movimiento del celu. Probá de nuevo desde el menú.', false)
    return false
  }
  write(MODE, 'tilt')
  useTilt.setState({ mode: 'tilt', problem: null })
  listen(true)
  await new Promise((done) => setTimeout(done, PATIENCE))
  const { live, mode } = useTilt.getState()
  if (!live && mode === 'tilt') steerWithStick('Este dispositivo no informa su inclinación, así que seguís con el joystick.')
  return live
}

/** The way the phone is held now becomes straight ahead. */
export function centreWheel(): void {
  neutral = clamp(last, -35, 35)
  input.wheel = 0
}

export function setSense(sense: Sense): void {
  write(SENSE, sense)
  useTilt.setState({ sense })
}

/** Chosen in an earlier visit: Android answers at once, iPhones need a touch first. */
export function resumeTilt(): () => void {
  if (useTilt.getState().mode !== 'tilt' || listening || !canTilt()) return () => undefined
  if (!api()?.requestPermission) {
    listen(true)
    return () => listen(false)
  }
  const once = (): void => void steerWithTilt()
  window.addEventListener('click', once, { once: true })
  return () => window.removeEventListener('click', once)
}
