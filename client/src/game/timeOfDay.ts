import { Color, Vector3 } from 'three'

/**
 * Mutable clock shared with the renderer; read it inside useFrame, never subscribe React to it. The game runs on
 * Rosario's real time: `date` is now (plus a debug offset), `clock` its local hour, and `hour` the hour of the
 * reference summer day whose sky matches the real sun (`sun.ts` skyHourAt), which picks the colours below.
 */
export const timeOfDay = { hour: 19.8, clock: 19.8, date: new Date() }

/** Debug override for screenshots: `?hora=23.5` shows that local time today in Rosario. Returns ms to add to now. */
export function debugClockOffset(search: string, localHour: number): number {
  const raw = new URLSearchParams(search).get('hora')
  if (raw === null || raw === '') return 0
  const want = Number(raw)
  if (!Number.isFinite(want)) return 0
  return (normaliseHour(want) - localHour) * 3_600_000
}

export interface SkyState {
  readonly sunDir: Vector3
  readonly sunColor: Color
  readonly sunIntensity: number
  readonly hemiSky: Color
  readonly hemiGround: Color
  readonly hemiIntensity: number
  readonly fogColor: Color
  /** Multiplier on the base fog density: dusk is hazier. */
  readonly haze: number
  /** 0 by day, 1 at night: drives lit windows, street lamps and the sky. */
  readonly night: number
  readonly rayleigh: number
}

interface Key {
  readonly hour: number
  readonly elevation: number // degrees above the horizon
  readonly azimuth: number // degrees, 0 = north, clockwise
  readonly sun: string
  readonly sunI: number
  readonly sky: string
  readonly ground: string
  readonly hemiI: number
  readonly fog: string
  readonly haze: number
  readonly night: number
  readonly rayleigh: number
}

/**
 * Colours and light levels by local hour. The sun's direction comes from real astronomy for Rosario on a summer day
 * (`sun.ts`: sunrise ~05:45 in the south-east, sunset ~20:18 in the south-west); the elevation and azimuth
 * here only matter where that is not used (tests, fallbacks).
 */
const KEYS: readonly Key[] = [
  { hour: 0, elevation: -20, azimuth: 60, sun: '#6f84c8', sunI: 0.7, sky: '#3a4a8a', ground: '#262640', hemiI: 1.6, fog: '#1b2142', haze: 1.1, night: 1, rayleigh: 0.3 },
  { hour: 5.5, elevation: -4, azimuth: 80, sun: '#ff9a63', sunI: 0.6, sky: '#6b5a8a', ground: '#3a2c3a', hemiI: 1.0, fog: '#6e5b78', haze: 1.4, night: 0.7, rayleigh: 1.2 },
  { hour: 7, elevation: 12, azimuth: 90, sun: '#ffcf9a', sunI: 2.0, sky: '#ffe2c4', ground: '#a88a6c', hemiI: 1.5, fog: '#f0d2b0', haze: 1.2, night: 0.1, rayleigh: 2 },
  { hour: 13, elevation: 68, azimuth: 180, sun: '#fff1d8', sunI: 2.6, sky: '#dbe9ff', ground: '#b09a80', hemiI: 1.8, fog: '#d9dccd', haze: 0.8, night: 0, rayleigh: 2.2 },
  { hour: 17.5, elevation: 24, azimuth: 262, sun: '#ffc27a', sunI: 2.5, sky: '#ffdcb4', ground: '#b08a68', hemiI: 1.6, fog: '#f1d0a6', haze: 1.1, night: 0, rayleigh: 2.2 },
  { hour: 19, elevation: 6, azimuth: 278, sun: '#ff8a3c', sunI: 2.9, sky: '#ffdfd2', ground: '#a28699', hemiI: 1.63, fog: '#d89184', haze: 0.64, night: 0.25, rayleigh: 3 },
  { hour: 20.4, elevation: -3, azimuth: 285, sun: '#d9608a', sunI: 0.9, sky: '#7a5a9a', ground: '#3c2a4a', hemiI: 0.95, fog: '#6a4a82', haze: 1.5, night: 0.75, rayleigh: 1.4 },
  { hour: 22, elevation: -14, azimuth: 295, sun: '#6f84c8', sunI: 0.7, sky: '#3a4a8a', ground: '#262640', hemiI: 1.5, fog: '#1f2547', haze: 1.1, night: 1, rayleigh: 0.4 },
  { hour: 24, elevation: -20, azimuth: 60, sun: '#6f84c8', sunI: 0.7, sky: '#3a4a8a', ground: '#262640', hemiI: 1.6, fog: '#1b2142', haze: 1.1, night: 1, rayleigh: 0.3 },
]

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t

export function normaliseHour(h: number): number {
  return ((h % 24) + 24) % 24
}

/** Pure sky model: interpolates the keyframes for an hour of the day. Allocates; call it once per frame at most. */
export function skyAt(hourIn: number): SkyState {
  const hour = normaliseHour(hourIn)
  let i = KEYS.length - 2
  for (let k = 0; k < KEYS.length - 1; k++) if (hour < (KEYS[k + 1]?.hour ?? 24)) { i = k; break }
  const a = KEYS[i] ?? KEYS[0]!
  const b = KEYS[i + 1] ?? a
  const span = b.hour - a.hour || 1
  const t = (hour - a.hour) / span
  const e = (lerp(a.elevation, b.elevation, t) * Math.PI) / 180
  const az = (lerp(a.azimuth, b.azimuth, t) * Math.PI) / 180
  // north is -z, east is +x
  const sunDir = new Vector3(Math.sin(az) * Math.cos(e), Math.sin(e), -Math.cos(az) * Math.cos(e)).normalize()
  const mix = (ca: string, cb: string): Color => new Color(ca).lerp(new Color(cb), t)
  return {
    sunDir,
    sunColor: mix(a.sun, b.sun),
    sunIntensity: lerp(a.sunI, b.sunI, t),
    hemiSky: mix(a.sky, b.sky),
    hemiGround: mix(a.ground, b.ground),
    hemiIntensity: lerp(a.hemiI, b.hemiI, t),
    fogColor: mix(a.fog, b.fog),
    haze: lerp(a.haze, b.haze, t),
    night: lerp(a.night, b.night, t),
    rayleigh: lerp(a.rayleigh, b.rayleigh, t),
  }
}

/** Fog density for FogExp2 so that the horizon is ~98% fogged at `far` metres. */
export function fogDensity(far: number, haze: number): number {
  return (2 / Math.max(1, far)) * haze
}

/** Shared uniform: facade windows and lamps read it so no React state is involved. */
export const nightUniform = { value: 0 }

/** Shared uniform: direction towards the real sun, for the shadows drawn inside window reveals. */
export const sunUniform = { value: new Vector3(0, 1, 0) }

/** Seconds since start; animates water and other shaders without React state. */
export const timeUniform = { value: 0 }

/** Materials whose glow follows the night factor: value = base + night * gain, applied to `prop`. */
export interface NightGlow {
  readonly target: Record<string, unknown>
  readonly prop: string
  readonly base: number
  readonly gain: number
}
export const nightGlows: NightGlow[] = []

export function applyNight(night: number): void {
  for (const g of nightGlows) g.target[g.prop] = g.base + night * g.gain
}
