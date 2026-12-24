import { Body, Equator, Horizon, Observer } from 'astronomy-engine'
import { Vector3 } from 'three'

/**
 * Real sun position over Rosario, so shadows fall the way they do in the actual city: in summer the sun rises in the
 * south-east over the Paraná, passes high in the NORTH at midday (southern hemisphere) and sets in the south-west.
 * World origin = Monumento a la Bandera; +x east, +y up, -z north.
 */
export const ROSARIO = { latitude: -32.9478, longitude: -60.6305, height: 25 }

/** Rosario keeps UTC−3 all year (Argentina has no daylight saving). */
export const UTC_OFFSET_HOURS = -3

/** The reference day the sky colours were tuned on: Christmas Eve 2026 (summer). */
const DAY_UTC = Date.UTC(2026, 11, 24)

const observer = new Observer(ROSARIO.latitude, ROSARIO.longitude, ROSARIO.height)
const RAD = Math.PI / 180

/** A local clock hour on the reference day. */
export function dateAt(hour: number): Date {
  return new Date(DAY_UTC + (hour - UTC_OFFSET_HOURS) * 3_600_000)
}

/** Local clock hour in Rosario (0…24) for an instant. */
export function rosarioHour(date: Date): number {
  const h = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600 + UTC_OFFSET_HOURS
  return ((h % 24) + 24) % 24
}

/** Altitude of the sun in degrees (with atmospheric refraction) and its azimuth, clockwise from north. */
function horizontal(date: Date): { alt: number; az: number } {
  const eq = Equator(Body.Sun, date, observer, true, true)
  const hor = Horizon(date, observer, eq.ra, eq.dec, 'normal')
  return { alt: hor.altitude, az: hor.azimuth }
}

/** Unit vector towards the sun in world space at an instant. */
export function sunDirectionAt(date: Date, result = new Vector3()): Vector3 {
  const { alt, az } = horizontal(date)
  const a = alt * RAD
  const z = az * RAD
  return result.set(Math.sin(z) * Math.cos(a), Math.sin(a), -Math.cos(z) * Math.cos(a)).normalize()
}

/** Unit vector towards the sun for a local clock hour on the reference day. */
export function sunDirectionWorld(hour: number, result = new Vector3()): Vector3 {
  return sunDirectionAt(dateAt(hour), result)
}

// --- Matching the sky palette to the real sun ------------------------------------------------------------------------

const STEP_MIN = 5
let table: number[] | null = null

/** Sun altitude on the reference day every five minutes, from 00:00 local. */
function referenceTable(): number[] {
  table ??= Array.from({ length: (24 * 60) / STEP_MIN }, (_, i) => horizontal(dateAt((i * STEP_MIN) / 60)).alt)
  return table
}

/**
 * The sky colours (`timeOfDay.ts`) are keyed by the hour of a summer day. In winter the sun sets near 18:00 and stays
 * lower, so the real clock would paint daylight at night. This returns the hour on the reference day when the sun stood
 * at the same altitude, on the same side of noon: dawn colours at the real dawn, dusk at the real dusk, all year round.
 */
export function skyHourAt(date: Date): number {
  const t = referenceTable()
  const n = t.length
  const { alt } = horizontal(date)
  const rising = horizontal(new Date(date.getTime() + 600_000)).alt > alt
  let iMin = 0
  let iMax = 0
  for (let i = 1; i < n; i++) {
    if (t[i]! < t[iMin]!) iMin = i
    if (t[i]! > t[iMax]!) iMax = i
  }
  const from = rising ? iMin : iMax
  const to = rising ? iMax : iMin
  const len = (to - from + n) % n
  const target = Math.min(t[iMax]!, Math.max(t[iMin]!, alt))
  for (let k = 0; k < len; k++) {
    const i = (from + k) % n
    const j = (i + 1) % n
    const a = t[i]!
    const b = t[j]!
    if ((target - a) * (target - b) <= 0) {
      const f = a === b ? 0 : (target - a) / (b - a)
      return (((i + f) * STEP_MIN) / 60) % 24
    }
  }
  return (to * STEP_MIN) / 60
}
