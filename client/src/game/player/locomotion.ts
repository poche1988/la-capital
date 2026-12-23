/**
 * Procedural locomotion: a small blended state machine (idle / walk / run / air / landing) that outputs joint angles.
 * Pure and framework-free so it can be tested; `avatarParts.ts` applies the pose to the meshes.
 * Sign convention (character faces +z): negative x-rotation swings a limb forward, knees flex positive, elbows flex negative.
 */

export interface LocomotionInput {
  /** Horizontal speed (m/s). */
  readonly speed: number
  readonly grounded: boolean
  /** Vertical velocity (m/s), positive up. */
  readonly vy: number
}

export interface LocomotionState {
  /** Stride phase (rad); advances with distance, not time, so feet do not slide. */
  phase: number
  /** Smoothed horizontal speed. */
  speed: number
  /** 0 on the ground, 1 fully airborne (smoothed). */
  air: number
  /** Landing squash, 1 right after touching down, decays to 0. */
  landing: number
  time: number
  wasGrounded: boolean
  lastVy: number
}

export interface Pose {
  readonly leftThigh: number
  readonly rightThigh: number
  readonly leftKnee: number
  readonly rightKnee: number
  readonly leftShoulder: number
  readonly rightShoulder: number
  readonly leftElbow: number
  readonly rightElbow: number
  /** Forward lean of the whole body (rad). */
  readonly lean: number
  /** Torso twist about y (rad); the head counter-rotates. */
  readonly twist: number
  /** Hip height offset from rest (m, negative = crouched). */
  readonly hipY: number
  /** Sideways hip sway (m). */
  readonly hipX: number
  /** Chest breathing scale offset. */
  readonly breath: number
}

interface Gait {
  readonly speed: number
  readonly thigh: number
  readonly kneeBase: number
  readonly kneeSwing: number
  readonly arm: number
  readonly elbow: number
  readonly lean: number
  readonly twist: number
  readonly sway: number
}

/** Key poses by speed (m/s): standing, walking, jogging, sprinting. Parameters are interpolated between neighbours. */
const GAITS: readonly Gait[] = [
  { speed: 0, thigh: 0, kneeBase: 0.02, kneeSwing: 0, arm: 0, elbow: 0.1, lean: 0, twist: 0, sway: 0 },
  { speed: 4.5, thigh: 0.5, kneeBase: 0.12, kneeSwing: 0.55, arm: 0.45, elbow: 0.25, lean: 0.05, twist: 0.1, sway: 0.025 },
  { speed: 6.5, thigh: 0.85, kneeBase: 0.3, kneeSwing: 1.15, arm: 0.8, elbow: 1.2, lean: 0.17, twist: 0.16, sway: 0.03 },
  { speed: 8.5, thigh: 1.05, kneeBase: 0.4, kneeSwing: 1.45, arm: 1.05, elbow: 1.5, lean: 0.27, twist: 0.2, sway: 0.03 },
]
const REST_LEG = 0.86
const THIGH = 0.52
const SHIN = 0.34

export function createLocomotion(): LocomotionState {
  return { phase: 0, speed: 0, air: 0, landing: 0, time: 0, wasGrounded: true, lastVy: 0 }
}

function blendGait(speed: number): Gait {
  const last = GAITS[GAITS.length - 1] as Gait
  if (speed >= last.speed) return last
  for (let i = 1; i < GAITS.length; i++) {
    const [a, b] = [GAITS[i - 1] as Gait, GAITS[i] as Gait]
    if (speed > b.speed) continue
    const t = (speed - a.speed) / (b.speed - a.speed)
    const mix = (k: keyof Gait): number => a[k] + (b[k] - a[k]) * t
    return { speed, thigh: mix('thigh'), kneeBase: mix('kneeBase'), kneeSwing: mix('kneeSwing'), arm: mix('arm'), elbow: mix('elbow'), lean: mix('lean'), twist: mix('twist'), sway: mix('sway') }
  }
  return last
}

/** Advances the state machine by `dt` seconds. */
export function updateLocomotion(s: LocomotionState, input: LocomotionInput, dt: number): void {
  const k = (rate: number): number => 1 - Math.exp(-rate * dt)
  s.time += dt
  s.speed += (input.speed - s.speed) * k(10)
  s.air += ((input.grounded ? 0 : 1) - s.air) * k(input.grounded ? 14 : 20)
  if (!s.wasGrounded && input.grounded) s.landing = Math.min(1, Math.max(0.35, -s.lastVy / 12))
  s.landing = Math.max(0, s.landing - dt * 4)
  s.wasGrounded = input.grounded
  s.lastVy = input.vy
  if (input.grounded) {
    // Stride length grows slowly with speed, as in real gaits.
    s.phase += s.speed * dt * (2.2 - Math.min(s.speed, 8) * 0.04)
  }
}

/** Joint angles for the current state. */
export function computePose(s: LocomotionState): Pose {
  const g = blendGait(s.speed)
  const ground = 1 - s.air
  const moving = Math.min(1, s.speed / 1.2)
  const side = (phase: number) => {
    const swingForward = Math.max(0, Math.cos(phase))
    const thigh = -Math.sin(phase) * g.thigh * moving
    const knee = g.kneeBase + g.kneeSwing * swingForward * moving
    return { thigh, knee }
  }
  const l = side(s.phase)
  const r = side(s.phase + Math.PI)
  const breath = Math.sin(s.time * 1.7) * 0.012 * (1 - moving)

  // Airborne pose: one knee driven forward, the other trailing, arms raised for balance.
  const [airLT, airRT, airLK, airRK] = [-0.65, 0.25, 1.1, 0.8]
  const blend = (gnd: number, air: number): number => gnd * ground + air * s.air
  const leftThigh = blend(l.thigh, airLT)
  const rightThigh = blend(r.thigh, airRT)
  const leftKnee = blend(l.knee, airLK) + s.landing * 0.7
  const rightKnee = blend(r.knee, airRK) + s.landing * 0.7

  // Hips follow the lowest-reaching foot so the stance leg stays planted when the legs flex.
  const reach = (thigh: number, knee: number): number => THIGH * Math.cos(thigh) + SHIN * Math.cos(thigh + knee)
  const stance = Math.max(reach(l.thigh, l.knee), reach(r.thigh, r.knee))
  const hipY = (stance - REST_LEG) * ground - s.landing * 0.16 + Math.sin(s.time * 1.7) * 0.004 * (1 - moving)

  const armSwing = (phase: number): number => Math.sin(phase) * g.arm * moving
  return {
    leftThigh,
    rightThigh,
    leftKnee,
    rightKnee,
    leftShoulder: blend(armSwing(s.phase), -0.9) + s.landing * 0.3,
    rightShoulder: blend(-armSwing(s.phase), -0.9) + s.landing * 0.3,
    leftElbow: -(g.elbow * moving + 0.08) * ground - 0.5 * s.air,
    rightElbow: -(g.elbow * moving + 0.08) * ground - 0.5 * s.air,
    lean: (g.lean * moving) * ground + 0.12 * s.air + s.landing * 0.12,
    twist: Math.sin(s.phase) * g.twist * moving * ground,
    hipY,
    hipX: Math.sin(s.phase) * g.sway * moving * ground,
    breath,
  }
}
