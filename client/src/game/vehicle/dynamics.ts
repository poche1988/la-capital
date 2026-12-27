/**
 * Arcade car dynamics: a kinematic bicycle model plus a slip angle. Pure: the physics engine only resolves collisions;
 * speed, steering and body motion are decided here so the model is testable and swappable per vehicle type.
 * The direction of travel follows the heading only as fast as the tyres' grip allows (lateral acceleration / speed),
 * so a hard turn at speed, the handbrake or a wet street make the car slide sideways: drifts, spins and skids.
 * Heading convention: forward = (sin yaw, cos yaw); positive steer / yaw rate = turning left.
 */

export interface CarConfig {
  readonly wheelBase: number
  readonly maxSpeed: number
  readonly maxReverse: number
  readonly accel: number
  readonly brake: number
  /** Rolling resistance (m/s^2) and air drag (1/s). */
  readonly rolling: number
  readonly drag: number
  readonly maxSteer: number
  /** How fast the steering wheel follows input (1/s). */
  readonly steerRate: number
  readonly wheelRadius: number
  /** Most sideways acceleration the tyres hold on dry asphalt (m/s², arcade-generous). */
  readonly lateralGrip: number
  /** Two wheels: leans into the turn instead of rolling out of it. */
  readonly leans?: boolean
}

export const COMPACT_CAR: CarConfig = { wheelBase: 2.5, maxSpeed: 26, maxReverse: 7, accel: 8, brake: 16, rolling: 1.4, drag: 0.04, maxSteer: 0.6, steerRate: 6, wheelRadius: 0.32, lateralGrip: 30 }

/** Motorbike lean (roll, rad) that balances a turn at `lateral` m/s². Turning left leans left: negative roll. */
export const leanFor = (lateral: number): number => -Math.min(0.72, Math.max(-0.72, Math.atan(lateral / 16)))

export interface CarControls {
  /** +1 accelerate, -1 brake / reverse. */
  readonly throttle: number
  /** +1 left, -1 right. */
  readonly steer: number
  /** Handbrake: locks the rear wheels, so the tail steps out. */
  readonly handbrake?: boolean
  /** Road grip, 1 dry … ~0.6 soaked. */
  readonly grip?: number
}

export interface CarState {
  yaw: number
  /** Signed speed along the heading (m/s). */
  speed: number
  /** Front wheel angle (rad). */
  steer: number
  wheelSpin: number
  /** Visual body motion (suspension): positive pitch = nose down, positive roll = left side up. */
  pitch: number
  roll: number
  yawRate: number
  /** Angle between the direction of travel and the heading (rad); 0 when the tyres hold. */
  slip: number
  /** 0…1: how hard the tyres are sliding or locked this step (skid marks, smoke, squeal). */
  skid: number
}

export function createCar(yaw = 0): CarState {
  return { yaw, speed: 0, steer: 0, wheelSpin: 0, pitch: 0, roll: 0, yawRate: 0, slip: 0, skid: 0 }
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

/** Advances speed, steering, heading and body motion. Position is integrated by the caller from the collision-resolved movement. */
export function stepCar(s: CarState, c: CarControls, cfg: CarConfig, dt: number): void {
  const before = s.speed
  const throttle = clamp(c.throttle, -1, 1)
  const grip = clamp(c.grip ?? 1, 0.2, 1.2)
  const brake = cfg.brake * (0.45 + 0.55 * grip) // wet roads stop longer
  if (throttle > 0) {
    s.speed += (s.speed < 0 ? brake : cfg.accel * Math.max(0, 1 - s.speed / cfg.maxSpeed)) * throttle * dt
  } else if (throttle < 0) {
    s.speed -= (s.speed > 0.5 ? brake : cfg.accel * 0.6 * Math.max(0, 1 + s.speed / cfg.maxReverse)) * -throttle * dt
  } else {
    const resist = (cfg.rolling + cfg.drag * Math.abs(s.speed)) * dt
    s.speed -= Math.sign(s.speed) * Math.min(Math.abs(s.speed), resist)
  }
  if (c.handbrake) s.speed -= Math.sign(s.speed) * Math.min(Math.abs(s.speed), cfg.brake * 0.45 * grip * dt)
  s.speed = clamp(s.speed, -cfg.maxReverse, cfg.maxSpeed)

  // Less steering lock at speed, like a real rack and like every arcade driving game.
  const lock = cfg.maxSteer / (1 + Math.abs(s.speed) / 12)
  s.steer += (clamp(c.steer, -1, 1) * lock - s.steer) * (1 - Math.exp(-cfg.steerRate * dt))
  s.yawRate = (s.speed / cfg.wheelBase) * Math.tan(s.steer)
  // Handbrake: the locked rear swings round faster than the front wheels point.
  if (c.handbrake && Math.abs(s.speed) > 3) s.yawRate *= 1.7
  s.yaw += s.yawRate * dt

  // The velocity turns towards the heading at most lateralGrip / speed rad/s; the rest is slide.
  const hold = (cfg.lateralGrip * grip * (c.handbrake ? 0.35 : 1)) / Math.max(1, Math.abs(s.speed))
  const slipBefore = s.slip - s.yawRate * dt
  const recover = Math.min(Math.abs(slipBefore), hold * dt)
  s.slip = clamp(slipBefore - Math.sign(slipBefore) * recover, -1.2, 1.2)
  // Sliding sideways scrubs speed.
  s.speed -= s.speed * Math.min(1, Math.abs(Math.sin(s.slip)) * 1.6 * dt)
  const locked = throttle < -0.5 && s.speed > 8 ? 0.6 : 0
  const burnout = throttle > 0.8 && s.speed > 0 && s.speed < 5 && grip > 0.8 ? 0.4 : 0
  s.skid = Math.abs(s.speed) < 2 ? 0 : clamp(Math.max(Math.abs(s.slip) * 4 - 0.25, c.handbrake ? 0.8 : 0, locked, burnout), 0, 1)
  s.wheelSpin += (s.speed * dt) / cfg.wheelRadius

  const lon = dt > 0 ? (s.speed - before) / dt : 0
  const lat = s.speed * s.yawRate
  const follow = 1 - Math.exp(-8 * dt)
  s.pitch += (clamp(-lon * 0.0045, -0.07, 0.07) - s.pitch) * follow
  s.roll += ((cfg.leans ? leanFor(lat) : clamp(lat * 0.01, -0.09, 0.09)) - s.roll) * follow
}

export const forward = (yaw: number): [number, number] => [Math.sin(yaw), Math.cos(yaw)]

/** Direction the car actually moves: the heading plus the slip angle. */
export const travelYaw = (s: Pick<CarState, 'yaw' | 'slip'>): number => s.yaw + s.slip
