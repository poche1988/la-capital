import { Body, Equator, Horizon, Observer } from 'astronomy-engine'
import { Vector3 } from 'three'

/**
 * Real sun position over Rosario, so shadows fall the way they do in the actual city: on a summer day the sun rises
 * in the south-east over the Paraná (~05:45), passes high in the NORTH at midday (southern hemisphere) and sets in the
 * south-west (~20:18). World origin = Monumento a la Bandera; +x east, +y up, -z north.
 */
export const ROSARIO = { latitude: -32.9478, longitude: -60.6305, height: 25 }

/** The game is set on Christmas Eve 2026 (summer), local time UTC−3. */
const DAY_UTC = Date.UTC(2026, 11, 24)
const UTC_OFFSET_HOURS = -3

const observer = new Observer(ROSARIO.latitude, ROSARIO.longitude, ROSARIO.height)
const RAD = Math.PI / 180

export function dateAt(hour: number): Date {
  return new Date(DAY_UTC + (hour - UTC_OFFSET_HOURS) * 3_600_000)
}

let cachedHour = Number.NaN
const cached = new Vector3()

/** Unit vector towards the sun in world space for a local clock hour (with atmospheric refraction). */
export function sunDirectionWorld(hour: number, result = new Vector3()): Vector3 {
  if (hour !== cachedHour) {
    const date = dateAt(hour)
    const eq = Equator(Body.Sun, date, observer, true, true)
    const hor = Horizon(date, observer, eq.ra, eq.dec, 'normal')
    const alt = hor.altitude * RAD
    const az = hor.azimuth * RAD // clockwise from north
    cached.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)).normalize()
    cachedHour = hour
  }
  return result.copy(cached)
}
