/**
 * Car dynamics. A car is a mass on two axles: each tyre pushes sideways as its slip angle grows, up to a peak, and less
 * once it slides; braking and power use up part of that grip; weight moves to the front under braking and to the back
 * under power. Oversteer, understeer, drifts on the handbrake, wheelspin and spins all come out of that. The model is
 * the usual one from the vehicle dynamics literature (docs/DRIVING.md), with generous grip and some help for a keyboard.
 *
 * Pure: the physics engine only resolves collisions. Two wheels use a simpler model that leans (stepBike).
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
  /** Most sideways acceleration the tyres hold on dry asphalt (m/s²; a real car holds about 9). */
  readonly lateralGrip: number
  /** Share of the power that goes to the rear wheels: 0 front-wheel drive … 1 rear-wheel drive. */
  readonly rear?: number
  /** Height of the centre of mass over the wheelbase: how much weight moves when braking or turning. */
  readonly tall?: number
  /** Suspension: oscillations per second and how soon they die out (1 = none). */
  readonly spring?: number
  readonly damper?: number
  /** Two wheels: leans into the turn instead of rolling out of it. */
  readonly leans?: boolean
}

export const COMPACT_CAR: CarConfig = { wheelBase: 2.5, maxSpeed: 32, maxReverse: 8, accel: 8, brake: 14, rolling: 0.5, drag: 0.05, maxSteer: 0.62, steerRate: 7, wheelRadius: 0.32, lateralGrip: 14.5, rear: 0, tall: 0.2, spring: 1.55, damper: 0.34 }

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
  /** Signed speed along the direction of travel, which is the heading plus `slip` (m/s). */
  speed: number
  /** Front wheel angle (rad). */
  steer: number
  wheelSpin: number
  /** Visual body motion (suspension): positive pitch = nose down, positive roll = left side up. */
  pitch: number
  roll: number
  /** How fast the suspension is moving, and how far the body has sunk or risen (m). */
  pitchRate: number
  rollRate: number
  heave: number
  heaveRate: number
  yawRate: number
  /** Angle between the direction of travel and the heading (rad); 0 when the tyres hold. */
  slip: number
  /** 0…1: how hard the tyres are sliding or locked this step (skid marks, smoke, squeal). */
  skid: number
  /** Engine: gear (0 neutral, -1 reverse), revolutions 0 idle … 1 red line, load 0…1, and seconds left of a gear change. */
  gear: number
  revs: number
  load: number
  shifting: number
  braking: boolean
}

export function createCar(yaw = 0): CarState {
  return { yaw, speed: 0, steer: 0, wheelSpin: 0, pitch: 0, roll: 0, pitchRate: 0, rollRate: 0, heave: 0, heaveRate: 0, yawRate: 0, slip: 0, skid: 0, gear: 1, revs: 0, load: 0, shifting: 0, braking: false }
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
const smooth = (t: number): number => t * t * (3 - 2 * t)

/** Top of each gear as a share of the top speed. */
export const GEARS = [0.2, 0.36, 0.56, 0.79, 1.06] as const
const SHIFT = 0.2
/** Share of the top speed up to which the engine can use all the grip it was given; beyond, power is what limits it. */
const POWER_FROM = 0.3

/** Gearbox: picks the gear, and how fast the engine turns. `spin`: 0…1, driven wheels turning faster than the road. */
export function gearbox(s: CarState, throttle: number, cfg: CarConfig, spin: number, dt: number): void {
  s.shifting = Math.max(0, s.shifting - dt)
  const v = Math.abs(s.speed) / cfg.maxSpeed
  if (s.speed < -0.3) s.gear = -1
  else if (s.gear < 1) s.gear = 1
  if (s.gear > 0 && s.shifting === 0) {
    const top = GEARS[s.gear - 1]!
    // Gears are held longer the harder it is driven.
    const up = top * (0.62 + 0.34 * Math.max(0, throttle))
    const down = s.gear > 1 ? GEARS[s.gear - 2]! * (0.42 + 0.4 * Math.max(0, throttle)) : -1
    if (v > up && s.gear < GEARS.length) {
      s.gear++
      s.shifting = SHIFT
    } else if (v < down) {
      s.gear--
      s.shifting = SHIFT * 0.6
    }
  }
  const top = s.gear < 0 ? cfg.maxReverse / cfg.maxSpeed : GEARS[s.gear - 1]!
  const wheels = v / top
  // Moving off, the clutch slips: the engine turns faster than the wheels ask for.
  const clutch = Math.max(0, throttle) * 0.34 * Math.max(0, 1 - wheels * 2.4)
  const want = clamp(Math.max(wheels, clutch) + spin * 0.45, 0, 1.02)
  s.revs += (want - s.revs) * (1 - Math.exp(-(want > s.revs ? 9 : 6.5) * dt))
  const load = s.shifting > 0 ? 0 : clamp(Math.abs(throttle), 0, 1)
  s.load += (load - s.load) * (1 - Math.exp(-14 * dt))
}

/** Sideways push of a tyre (−1…1 of its grip) at a slip angle: a peak near 8°, and about four fifths of it when sliding. */
export const tyre = (slip: number): number => Math.sin(1.42 * Math.atan(9.5 * slip))

const STEP = 1 / 120

/** Advances speed, steering, heading and body motion. Position is integrated by the caller from the collision-resolved movement. */
export function stepCar(s: CarState, c: CarControls, cfg: CarConfig, dt: number): void {
  if (dt <= 0) return
  if (cfg.leans) {
    stepBike(s, c, cfg, dt)
    return
  }
  const grip = clamp(c.grip ?? 1, 0.2, 1.2)
  const throttle = clamp(c.throttle, -1, 1)
  const wanted = clamp(c.steer, -1, 1)
  const [L, tall, rear] = [cfg.wheelBase, cfg.tall ?? 0.2, cfg.rear ?? 0]
  const half = L / 2
  const mu = cfg.lateralGrip * grip
  let [u, v] = [s.speed * Math.cos(s.slip), s.speed * Math.sin(s.slip)]
  const before = { u, v }
  const n = Math.max(1, Math.ceil(dt / STEP))
  const h = dt / n
  let [slide, spin, ax] = [0, 0, 0]
  s.braking = (throttle < 0 && u > 0.5) || (throttle > 0 && u < -0.5)
  for (let i = 0; i < n; i++) {
    const pace = Math.abs(u)
    // ---- Steering: at speed, no more lock than the front tyres can use, plus what it takes to catch a slide ----
    const useful = Math.atan((L * mu) / Math.max(1, pace * pace)) + 0.1
    // How far the tail is out: what the driver sees, and what a good one answers without thinking.
    const drift = u > 3 ? clamp(Math.atan2(v - half * s.yawRate, u), -0.5, 0.5) : 0
    const target = clamp(wanted * Math.min(cfg.maxSteer, useful) + drift * (Math.abs(drift) > 0.06 ? 0.62 : 0), -cfg.maxSteer, cfg.maxSteer)
    const back = target * s.steer < 0 || Math.abs(target) < Math.abs(s.steer)
    s.steer += clamp((target - s.steer) * (1 - Math.exp(-cfg.steerRate * (back ? 1.5 : 1) * h)), -4 * h, 4 * h)

    // ---- Weight on each axle, as a share of the car ----
    const shift = clamp((ax / 9.8) * tall, -0.22, 0.22)
    const [front, tail] = [0.52 - shift, 0.48 + shift]
    const [holdF, holdR] = [mu * front, mu * tail * 1.06]

    // ---- What the engine and the brakes ask of the tyres ----
    let [fxF, fxR] = [0, 0]
    if (throttle > 0 ? u < -0.5 : throttle < 0 && u > 0.5) {
      const force = cfg.brake * (0.45 + 0.55 * grip) * Math.abs(throttle) * -Math.sign(u)
      fxF += force * 0.66
      fxR += force * 0.34
    } else if (throttle !== 0) {
      const top = throttle > 0 ? cfg.maxSpeed : cfg.maxReverse
      const x = Math.max(0, throttle > 0 ? u : -u) / top
      const pull = (throttle > 0 ? cfg.accel : cfg.accel * 0.6) * Math.min(1, POWER_FROM / Math.max(x, 1e-3)) * Math.max(0, 1 - x ** 4) * (s.shifting > 0 ? 0.25 : 1)
      fxF += pull * throttle * (1 - rear)
      fxR += pull * throttle * rear
    } else {
      const resist = Math.min(pace / h, cfg.rolling + cfg.drag * pace + (s.gear > 0 ? 0.9 * s.revs : 0))
      fxF -= Math.sign(u) * resist * 0.6
      fxR -= Math.sign(u) * resist * 0.4
    }
    if (c.handbrake) fxR = -Math.sign(u) * Math.min(pace / h, holdR * 0.72)

    // ---- Tyres: what is spent lengthwise is not there sideways ----
    const spend = (fx: number, hold: number): [number, number] => {
      const use = Math.abs(fx) / hold
      return use > 1 ? [Math.sign(fx) * hold * 0.92, 0.6] : [fx, Math.sqrt(1 - use * use * 0.64)]
    }
    const [px, sideF] = spend(fxF, holdF)
    let [qx, sideR] = spend(fxR, holdR)
    if (throttle > 0 && u >= -0.5) spin = Math.max(spin, clamp(Math.max(Math.abs(fxF) / holdF, c.handbrake ? 0 : Math.abs(fxR) / holdR) - 0.9, 0, 1))
    if (c.handbrake) {
      qx = fxR
      sideR = 0.42
    }
    const run = Math.max(pace, 1.5)
    const way = u < 0 ? -1 : 1
    const aF = Math.atan2(v + half * s.yawRate, run) - s.steer * way
    const aR = Math.atan2(v - half * s.yawRate, run)
    const firm = Math.min(1, Math.hypot(u, v) / 1.5)
    const [fyF, fyR] = [-tyre(aF) * holdF * sideF * firm, -tyre(aR * 1.15) * holdR * sideR * firm]
    slide = Math.max(slide, Math.abs(aF) - 0.13, (Math.abs(aR) - 0.11) * 1.2)

    // ---- Motion ----
    const [cos, sin] = [Math.cos(s.steer), Math.sin(s.steer)]
    const along = px * cos - fyF * sin + qx
    const across = px * sin + fyF * cos + fyR
    // The inertia of the car about itself is about that of its mass at 0.52 of the wheelbase.
    const twist = ((px * sin + fyF * cos) * half - fyR * half) / (0.27 * L * L)
    const free = { u: u + (along + v * s.yawRate) * h, v: v + (across - u * s.yawRate) * h, r: (s.yawRate + twist * h) * Math.exp(-0.5 * h) }
    // Walking pace: the tyres do not slide, the car simply goes where the front wheels point.
    const rolling = u + along * h
    const r = (rolling / L) * Math.tan(s.steer)
    const k = smooth(clamp((Math.hypot(u, v) - 2) / 3.5, 0, 1))
    u = free.u * k + rolling * (1 - k)
    v = free.v * k + r * half * 0.5 * (1 - k)
    s.yawRate = free.r * k + r * (1 - k)
    ax += (along - ax) * (1 - Math.exp(-12 * h))
    s.yaw += s.yawRate * h
    const total = Math.hypot(u, v)
    // Below this nothing is rolling any more.
    if (throttle === 0 && total < 0.06) u = v = s.yawRate = 0
    s.speed = u < 0 ? -total : total
    s.slip = total < 0.05 ? 0 : clamp(Math.atan2(u < 0 ? -v : v, Math.abs(u)), -1.57, 1.57)
  }
  s.wheelSpin += ((c.handbrake ? 0.15 : 1) * u * dt) / cfg.wheelRadius
  const locked = s.braking && Math.abs(throttle) > 0.8 && cfg.brake > mu * 0.9 ? 0.45 : 0
  s.skid = Math.abs(s.speed) < 1.5 && spin < 0.05 ? 0 : clamp(Math.max(slide * 4.5, c.handbrake ? 0.75 : 0, locked, spin * 1.6), 0, 1)
  gearbox(s, u < 0 && throttle < 0 ? -throttle : throttle, cfg, spin, dt)
  sway(s, (u - before.u) / dt, u * s.yawRate, cfg, dt)
}

/** The body on its springs: it dives, squats and rolls, goes a little too far, and settles. */
export function sway(s: CarState, lon: number, lat: number, cfg: CarConfig, dt: number): void {
  const w = (cfg.spring ?? 1.55) * Math.PI * 2
  const drag = 2 * w * (cfg.damper ?? 0.34)
  const tall = (cfg.tall ?? 0.2) / 0.2
  const pitch = clamp(-lon * 0.0052 * tall, -0.075, 0.075)
  const roll = clamp(lat * 0.0062 * tall, -0.1, 0.1)
  const n = Math.max(1, Math.ceil(dt / 0.012))
  const h = dt / n
  for (let i = 0; i < n; i++) {
    s.pitchRate += ((pitch - s.pitch) * w * w - s.pitchRate * drag) * h
    s.pitch += s.pitchRate * h
    s.rollRate += ((roll - s.roll) * w * w - s.rollRate * drag) * h
    s.roll += s.rollRate * h
    s.heaveRate += (-s.heave * w * w - s.heaveRate * drag) * h
    s.heave = clamp(s.heave + s.heaveRate * h, -0.09, 0.09)
  }
}

/** Motorbikes and bicycles: a kinematic model plus a slip angle, that leans into the turn. */
function stepBike(s: CarState, c: CarControls, cfg: CarConfig, dt: number): void {
  const throttle = clamp(c.throttle, -1, 1)
  const grip = clamp(c.grip ?? 1, 0.2, 1.2)
  const brake = cfg.brake * (0.45 + 0.55 * grip)
  s.braking = throttle < 0 && s.speed > 0.5
  if (throttle > 0) {
    s.speed += (s.speed < 0 ? brake : cfg.accel * Math.max(0, 1 - s.speed / cfg.maxSpeed) * (s.shifting > 0 ? 0.4 : 1)) * throttle * dt
  } else if (throttle < 0) {
    s.speed -= (s.speed > 0.5 ? brake : cfg.accel * 0.6 * Math.max(0, 1 + s.speed / cfg.maxReverse)) * -throttle * dt
  } else {
    const resist = (cfg.rolling + cfg.drag * Math.abs(s.speed)) * dt
    s.speed -= Math.sign(s.speed) * Math.min(Math.abs(s.speed), resist)
  }
  if (c.handbrake) s.speed -= Math.sign(s.speed) * Math.min(Math.abs(s.speed), cfg.brake * 0.45 * grip * dt)
  s.speed = clamp(s.speed, -cfg.maxReverse, cfg.maxSpeed)
  const lock = cfg.maxSteer / (1 + Math.abs(s.speed) / 12)
  s.steer += (clamp(c.steer, -1, 1) * lock - s.steer) * (1 - Math.exp(-cfg.steerRate * dt))
  s.yawRate = (s.speed / cfg.wheelBase) * Math.tan(s.steer)
  if (c.handbrake && Math.abs(s.speed) > 3) s.yawRate *= 1.7
  s.yaw += s.yawRate * dt
  // The velocity turns towards the heading at most lateralGrip / speed rad/s; the rest is slide.
  const hold = (cfg.lateralGrip * grip * (c.handbrake ? 0.35 : 1)) / Math.max(1, Math.abs(s.speed))
  const slipBefore = s.slip - s.yawRate * dt
  s.slip = clamp(slipBefore - Math.sign(slipBefore) * Math.min(Math.abs(slipBefore), hold * dt), -1.2, 1.2)
  s.speed -= s.speed * Math.min(1, Math.abs(Math.sin(s.slip)) * 1.6 * dt)
  const locked = throttle < -0.5 && s.speed > 8 ? 0.6 : 0
  s.skid = Math.abs(s.speed) < 2 ? 0 : clamp(Math.max(Math.abs(s.slip) * 4 - 0.25, c.handbrake ? 0.8 : 0, locked), 0, 1)
  s.wheelSpin += (s.speed * dt) / cfg.wheelRadius
  gearbox(s, throttle, cfg, 0, dt)
  const lat = s.speed * s.yawRate
  const follow = 1 - Math.exp(-8 * dt)
  s.pitch += ((s.braking ? 0.05 : -0.02 * Math.max(0, throttle)) - s.pitch) * follow
  s.roll += (leanFor(lat) - s.roll) * follow
}

export const forward = (yaw: number): [number, number] => [Math.sin(yaw), Math.cos(yaw)]

/** Direction the car actually moves: the heading plus the slip angle. */
export const travelYaw = (s: Pick<CarState, 'yaw' | 'slip'>): number => s.yaw + s.slip
