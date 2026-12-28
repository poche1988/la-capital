// Metres per cycle from stance-foot travel sampled in Blender on the shared UAL skeleton.
// Phase zero is the left foot reaching forward in the walk.
const cycles = {
  Walk_Loop: { stride: 1.4, duration: 4/3, lead: 0 },
  Jog_Fwd_Loop: { stride: 5.36, duration: 14/15, lead: .97 },
  Sprint_Loop: { stride: 5.8, duration: 2/3, lead: .87 },
} as const

function cycle(name: string) {
  const clip = name.endsWith('|lo') ? name.slice(0,-3) : name
  return Object.hasOwn(cycles, clip) ? cycles[clip as keyof typeof cycles] : undefined
}

export function gaitRate(name: string, speed: number, scale: number) {
  const gait = cycle(name)
  if (!gait) return 1
  return Math.min(1.85, Math.max(.35, Math.abs(speed) * gait.duration / (gait.stride * scale)))
}

export function gaitPhase(previous: string, fraction: number, next: string) {
  const a = cycle(previous), b = cycle(next)
  return a && b ? (fraction + b.lead - a.lead + 1) % 1 : 0
}

export function walkingPhase(metres: number, scale: number) {
  return (metres / (cycles.Walk_Loop.stride * scale)) % 1
}

/** How far somebody has walked who stops now and then: every `leg` metres they stand for `rest` seconds. */
export function stroll(time: number, speed: number, leg: number, rest: number): { metres: number; still: number } {
  // They slow down and set off again over EASE seconds, in which they cover half of what they would at full pace.
  const walk = leg / speed + EASE
  const cycle = walk + rest
  const n = Math.floor(time / cycle)
  const t = time - n * cycle
  const base = n * leg
  if (t >= walk) return { metres: base + leg, still: 1 }
  if (t < EASE) return { metres: base + (speed * t * t) / (2 * EASE), still: 1 - t / EASE }
  if (t > walk - EASE) {
    const left = walk - t
    return { metres: base + leg - (speed * left * left) / (2 * EASE), still: 1 - left / EASE }
  }
  return { metres: base + speed * (t - EASE / 2), still: 0 }
}
const EASE = 0.7

// Rapier may shorten a step or nudge a stationary capsule out of contact.
export function resolvedPace(intended: number, dx: number, dz: number, dt: number) {
  return dt > 0 ? Math.min(intended, Math.hypot(dx,dz)/dt) : 0
}

// Sidewalk routes are straight segments. Ease the final half-step and turn over
// both sides of the endpoint, keeping distance and foot phase continuous.
export function sidewalkPose(points: readonly number[], metres: number) {
  const x = points[0]!, z = points[1]!
  const dx = points[2]! - x, dz = points[3]! - z
  const length = Math.hypot(dx,dz)
  const leg = Math.floor(metres / length)
  const u = metres - leg * length
  const end = u > length / 2
  const distance = end ? length-u : u
  const radius = .55
  const t = Math.min(1, distance / radius)
  const eased = distance * t * (2-t)
  const along = end ? length - eased : eased
  const fraction = (leg % 2 ? length-along : along)/length
  const turn = .5 * (1-t*t*(3-2*t)) * (end ? 1 : -1)
  return { x:x+dx*fraction, z:z+dz*fraction, heading: Math.atan2(dx,dz) + Math.PI*(leg%2+turn), travel: leg*length+along }
}
