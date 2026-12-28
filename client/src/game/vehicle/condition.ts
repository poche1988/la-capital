/**
 * Condition of a vehicle on the scale of San Andreas: 1000 new; under 650 it smokes white, under 550 grey, under 390
 * black, and under 250 it burns and blows up a few seconds later. Burst tyres pull to their side and hold less.
 */
export const NEW = 1000
export const FIRE = 250
/** Seconds between the first flames and the explosion. */
export const FUSE = 5.5
export type Smoke = 'none' | 'white' | 'grey' | 'black' | 'fire'

export interface Condition {
  health: number
  /** Seconds left once it burns; Infinity otherwise. */
  fuse: number
  /** Blown up: a charred wreck nobody can drive. */
  burnt: boolean
  /** The player set it off. */
  byPlayer: boolean
  /** Front left, front right, rear left, rear right. */
  readonly flat: [boolean, boolean, boolean, boolean]
  /** Nothing in it burns (bicycles). */
  readonly dry: boolean
}
/** What a bicycle keeps however hard it is hit: scratched, never smoking. */
const SCRATCHED = 660
export const newCondition = (dry = false): Condition => ({ dry, health: NEW, fuse: Infinity, burnt: false, byPlayer: false, flat: [false, false, false, false] })

export function smokeOf(c: Pick<Condition, 'health'>): Smoke {
  return c.health < FIRE ? 'fire' : c.health < 390 ? 'black' : c.health < 550 ? 'grey' : c.health < 650 ? 'white' : 'none'
}

/** Health a crash at `closing` m/s costs: nothing when parking, a third of the car at ~60 km/h against a wall. */
export const crashCost = (closing: number): number => (closing < 3 ? 0 : 6.2 * (closing - 2.4) ** 1.5)

export function harm(c: Condition, amount: number, byPlayer = false): void {
  if (c.burnt || amount <= 0) return
  c.health = Math.max(c.dry ? SCRATCHED : 0, c.health - amount)
  if (byPlayer) c.byPlayer = true
  if (c.health < FIRE && c.fuse === Infinity) c.fuse = FUSE
}

/** Burns down the fuse; true on the step it explodes. Water puts the fire out. */
export function burn(c: Condition, wet: boolean, dt: number): boolean {
  if (c.burnt || c.fuse === Infinity) return false
  if (wet) {
    c.fuse = Infinity
    c.health = Math.max(c.health, FIRE)
    return false
  }
  c.fuse -= dt
  if (c.fuse > 0) return false
  c.burnt = true
  c.health = 0
  c.fuse = Infinity
  return true
}

/** Grip, top speed and pull (rad of steering, + left) with the tyres it has left. */
export function tyres(flat: Condition['flat']): { grip: number; speed: number; pull: number } {
  let [grip, speed, pull] = [1, 1, 0]
  flat.forEach((f, i) => {
    if (!f) return
    grip -= 0.14
    speed -= 0.1
    pull += (i % 2 === 0 ? 1 : -1) * (i < 2 ? 0.045 : 0.02)
  })
  return { grip, speed, pull }
}

/** What a bullet does where it lands (car frame). The petrol cap is small, on the rear left flank. */
export function bulletHit(spec: { readonly wheelRadius: number; readonly axleFront: number; readonly axleRear: number; readonly collider: { readonly halfExtents: readonly [number, number, number] } }, x: number, y: number, z: number): { tyre: number } | 'cap' | 'body' {
  const [w] = spec.collider.halfExtents
  const flank = Math.abs(x) > w * 0.8
  if (flank && x > 0 && Math.hypot(z - (spec.axleRear - 0.1), y - (spec.wheelRadius * 2 + 0.22)) < 0.15) return 'cap'
  for (const [i, axle] of [spec.axleFront, spec.axleRear].entries())
    if (Math.hypot(z - axle, y - spec.wheelRadius) < spec.wheelRadius * 1.05 && (flank || w < 0.5)) return { tyre: i * 2 + (x > 0 ? 0 : 1) }
  return 'body'
}
export const BULLET = 46
