/**
 * Stunts, with the thresholds of San Andreas: a jump counts from 41 m long, 4.9 m high or a full turn in the air, and
 * two or three of those at once make it a double or a triple. Motorbikes also score for riding on one wheel. Points are
 * only points: money is the server's business.
 */
export const LONG = 41
export const HIGH = 4.9
export const TURN = Math.PI * 2
/** On one wheel: seconds before it counts. */
export const WHEEL_TIME = 2

export interface Jump {
  x: number
  z: number
  /** Absolute height of the highest point so far. */
  top: number
  turned: number
}

export interface Bonus {
  readonly text: string
  readonly points: number
}

export function judgeJump(j: Jump, x: number, z: number, y: number): (Bonus & { readonly distance: number }) | null {
  const distance = Math.hypot(x - j.x, z - j.z)
  const height = j.top - y
  const turns = Math.abs(j.turned) / TURN
  const met = [distance >= LONG, height >= HIGH, turns >= 1].filter(Boolean).length
  if (met === 0) return null
  const name = met === 3 ? 'ACROBACIA TRIPLE' : met === 2 ? 'ACROBACIA DOBLE' : 'ACROBACIA'
  const points = Math.round((distance + height * 6 + turns * 60) * met)
  const spin = turns >= 1 ? ` · ${Math.floor(turns) * 360}°` : ''
  return { text: `${name}: ${distance.toFixed(0)} m de largo · ${height.toFixed(1)} m de alto${spin} · ${points} puntos`, points, distance }
}

export interface OneWheel {
  /** Angle of the bike (rad): + front wheel up, − rear wheel up. */
  angle: number
  rate: number
  t: number
  distance: number
}
export const newOneWheel = (): OneWheel => ({ angle: 0, rate: 0, t: 0, distance: 0 })
/** Balance point and the angle at which it goes over. */
export const BALANCE = 0.72
export const OVER = 1.2
const STOP_OVER = -0.95

/**
 * Leaning back while accelerating lifts the front wheel, leaning forward while braking the rear one. Before the
 * balance point the bike wants to come down, past it it wants to go over; skill makes it calmer.
 * Returns 'fall' when it is lost, a bonus when it ends well.
 */
export function wheelStep(w: OneWheel, lean: boolean, throttle: number, speed: number, skill: number, dt: number): 'fall' | Bonus | null {
  const up = lean && throttle > 0 && speed > 3.5
  const back = lean && throttle < 0 && speed > 4
  // How far to the balance point; an experienced rider eases off on the way there.
  const near = Math.abs(w.angle) / BALANCE
  const ease = Math.max(-0.5, 1 - near * (0.3 + 0.7 * skill))
  let pull = lean ? 0 : -Math.sign(w.angle) * 3 // sitting up straight brings it down
  if (w.angle >= 0 && up) pull = 5.8 * ease
  if (w.angle <= 0 && back) pull = -6.2 * ease
  // Weight: down before the balance point, over after it.
  const weight = w.angle === 0 ? 0 : Math.sign(w.angle) * (near - 1) * 4.6
  const before = w.angle
  w.rate = (w.rate + (pull + weight) * dt) * Math.exp(-2.1 * dt)
  w.angle += w.rate * dt
  if (w.angle > OVER || w.angle < STOP_OVER) {
    Object.assign(w, newOneWheel())
    return 'fall'
  }
  if (Math.abs(before) > 0.06) {
    w.t += dt
    w.distance += Math.abs(speed) * dt
  }
  // Both wheels down again.
  if ((before > 0 && w.angle <= 0) || (before < 0 && w.angle >= 0) || (!up && !back && Math.abs(w.angle) < 0.004)) {
    const { t, distance } = w
    Object.assign(w, newOneWheel())
    if (t > WHEEL_TIME) {
      const points = Math.round(distance + t * 10)
      return { text: `${before > 0 ? 'WILLY' : 'STOPPIE'}: ${distance.toFixed(0)} m · ${t.toFixed(1)} s · ${points} puntos`, points }
    }
  }
  return null
}
