/**
 * How a paramotor flies, reduced to what the pilot feels. Pure: PlayerController.tsx moves the body and tells what it
 * touched. The wing keeps its own speed; the engine only makes it climb. The brakes slow it, soften the landing, and
 * held too long make it stall. Yaw as everywhere: forward = (sin yaw, cos yaw), + turns left.
 */
export interface Glide {
  phase: 'ground' | 'air'
  /** Speed ahead and up (m/s). */
  v: number
  vy: number
  yaw: number
  /** + leans left. */
  bank: number
  /** Engine, brakes and speed bar, eased, 0…1. */
  power: number
  brake: number
  dive: number
  /** Wing: 0 lying behind the pilot … 1 flying over their head. */
  inflate: number
  /** Seconds with the brakes down to the hips; seconds the wing still needs to recover from a stall or a crash. */
  held: number
  folded: number
  /** The pilot swings under the wing (rad, + feet forward). */
  swing: number
}
export interface Hands {
  /** −1 brake … 1 full gas. */
  readonly gas: number
  /** + left. */
  readonly turn: number
  readonly dive: boolean
}

export const TRIM = 11.5
export const RUN = 6.8
/** Speed at which the wing carries the pilot. */
export const LIFT_OFF = 5.6
export const CLIMB = 4.4
export const SINK = 1.9
/** Height over the river plain where the thin patience of the engine ends (m). */
export const CEILING = 230
const STALL_AFTER = 3.2
const FOLDED = 1.8

export const newGlide = (yaw = 0): Glide => ({ phase: 'ground', v: 0, vy: 0, yaw, bank: 0, power: 0, brake: 0, dive: 0, inflate: 0, held: 0, folded: 0, swing: 0 })

const ease = (from: number, to: number, rate: number, dt: number): number => from + (to - from) * (1 - Math.exp(-rate * dt))

/** On foot with the engine on the back. True on the step the feet leave the ground. */
export function stepRun(g: Glide, h: Hands, dt: number): boolean {
  const gas = Math.max(0, h.gas)
  g.power = ease(g.power, gas, 2.6, dt)
  g.brake = ease(g.brake, Math.max(0, -h.gas), 5, dt)
  g.dive = 0
  g.bank = ease(g.bank, 0, 5, dt)
  g.swing = ease(g.swing, 0, 5, dt)
  // The pull of the propeller is what makes the run a run.
  g.v = ease(g.v, gas > 0.1 ? 2.2 + (RUN - 2.2) * g.power : 0, gas > 0.1 ? 1.9 : 3.4, dt)
  g.yaw += h.turn * 1.7 * dt
  g.inflate = Math.min(1, Math.max(0, g.inflate + (g.v > 2 ? 0.75 : -0.7) * dt))
  g.held = g.folded = 0
  g.vy = 0
  if (g.inflate < 1 || g.v < LIFT_OFF) return false
  g.phase = 'air'
  g.vy = 1.6
  return true
}

/** In the air; `height` over the river plain. */
export function stepFlight(g: Glide, h: Hands, height: number, dt: number): void {
  const thin = Math.min(1, Math.max(0, (CEILING - height) / 40))
  g.power = ease(g.power, Math.max(0, h.gas), 2.2, dt)
  g.brake = ease(g.brake, Math.max(0, -h.gas), 4.5, dt)
  g.dive = ease(g.dive, h.dive && h.gas <= 0.1 ? 1 : 0, 2, dt)
  g.held = g.brake > 0.9 ? g.held + dt : Math.max(0, g.held - 2 * dt)
  if (g.held > STALL_AFTER && g.folded <= 0) {
    g.folded = FOLDED
    g.held = 0
  }
  g.folded = Math.max(0, g.folded - dt)
  const whole = g.folded > 0 ? 0.35 : 1
  g.inflate = ease(g.inflate, whole, g.folded > 0 ? 5 : 1.6, dt)
  g.bank = ease(g.bank, h.turn * 0.66 * g.inflate, 2.1, dt)
  g.v = ease(g.v, (TRIM + 5.5 * g.dive - 4.4 * g.brake) * (0.5 + 0.5 * g.inflate), 1.2, dt)
  // Tight turns cost height; pulling the brakes trades speed for it, for a moment.
  const flare = g.brake * Math.max(0, g.v - 7.2) * 0.75
  const up = (CLIMB + SINK) * g.power * thin - SINK - 4.6 * g.dive - 3.2 * g.bank * g.bank + flare - 9 * (1 - g.inflate)
  g.vy = ease(g.vy, up, 1.7, dt)
  g.yaw += ((9.8 * Math.tan(g.bank)) / Math.max(6, g.v)) * 0.85 * dt
  g.swing = ease(g.swing, 0.2 * g.power + 0.26 * g.brake - 0.18 * g.dive, 2.4, dt)
}

/** Touches down at `sink` m/s: harm for the pilot; the wing stays up while they run it out. */
export function touchDown(g: Glide, sink: number): number {
  g.phase = 'ground'
  g.v = Math.min(g.v, RUN)
  g.vy = 0
  g.folded = g.held = 0
  return sink < 4.2 ? 0 : (sink - 3.6) * 7
}

/** Flies into something at `speed` m/s: the wing folds. Harm for the pilot. */
export function strikeWall(g: Glide, speed: number): number {
  g.v = 1.5
  if (speed < 3.5) return 0
  g.folded = FOLDED
  return (speed - 2.5) * 3
}
