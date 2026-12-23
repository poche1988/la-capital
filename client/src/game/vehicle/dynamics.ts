/**
 * Arcade car dynamics (kinematic bicycle model). Pure: the physics engine only resolves collisions;
 * speed, steering and body motion are decided here so the model is testable and swappable per vehicle type.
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
}

export const COMPACT_CAR: CarConfig = { wheelBase: 2.5, maxSpeed: 26, maxReverse: 7, accel: 8, brake: 16, rolling: 1.4, drag: 0.04, maxSteer: 0.6, steerRate: 6, wheelRadius: 0.32 }

export interface CarControls {
  /** +1 accelerate, -1 brake / reverse. */
  readonly throttle: number
  /** +1 left, -1 right. */
  readonly steer: number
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
}

export function createCar(yaw = 0): CarState {
  return { yaw, speed: 0, steer: 0, wheelSpin: 0, pitch: 0, roll: 0, yawRate: 0 }
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

/** Advances speed, steering, heading and body motion. Position is integrated by the caller from the collision-resolved movement. */
export function stepCar(s: CarState, c: CarControls, cfg: CarConfig, dt: number): void {
  const before = s.speed
  const throttle = clamp(c.throttle, -1, 1)
  if (throttle > 0) {
    s.speed += (s.speed < 0 ? cfg.brake : cfg.accel * Math.max(0, 1 - s.speed / cfg.maxSpeed)) * throttle * dt
  } else if (throttle < 0) {
    s.speed -= (s.speed > 0.5 ? cfg.brake : cfg.accel * 0.6 * Math.max(0, 1 + s.speed / cfg.maxReverse)) * -throttle * dt
  } else {
    const resist = (cfg.rolling + cfg.drag * Math.abs(s.speed)) * dt
    s.speed -= Math.sign(s.speed) * Math.min(Math.abs(s.speed), resist)
  }
  s.speed = clamp(s.speed, -cfg.maxReverse, cfg.maxSpeed)

  // Less steering lock at speed, like a real rack and like every arcade driving game.
  const lock = cfg.maxSteer / (1 + Math.abs(s.speed) / 12)
  s.steer += (clamp(c.steer, -1, 1) * lock - s.steer) * (1 - Math.exp(-cfg.steerRate * dt))
  s.yawRate = (s.speed / cfg.wheelBase) * Math.tan(s.steer)
  s.yaw += s.yawRate * dt
  s.wheelSpin += (s.speed * dt) / cfg.wheelRadius

  const lon = dt > 0 ? (s.speed - before) / dt : 0
  const lat = s.speed * s.yawRate
  const follow = 1 - Math.exp(-8 * dt)
  s.pitch += (clamp(-lon * 0.0045, -0.07, 0.07) - s.pitch) * follow
  s.roll += (clamp(lat * 0.01, -0.09, 0.09) - s.roll) * follow
}

export const forward = (yaw: number): [number, number] => [Math.sin(yaw), Math.cos(yaw)]
