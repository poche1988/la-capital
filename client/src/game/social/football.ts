/** A kick-about in the park: two sides of a few people, no keeper, two piles of clothes for a goal. Pure. */
export const FIELD = { long: 11.5, wide: 7, goal: 1.5 } as const
const RUN = 5.2
const SHOT = 11.5
const PASS = 8
const TOUCH = 0.75
const CELEBRATE = 3

export interface Mate {
  x: number
  z: number
  yaw: number
  speed: number
  readonly side: 0 | 1
  readonly role: number
  /** Seconds since the last kick (drives the leg), and until the next one. */
  kick: number
  wait: number
  out: boolean
}
export interface Match {
  readonly players: Mate[]
  readonly ball: { x: number; y: number; z: number; vx: number; vy: number; vz: number; roll: number }
  readonly score: [number, number]
  /** Side that has just scored, and seconds left of the party. */
  joy: number
  winner: 0 | 1
  /** Something was kicked this step (for the sound): how hard, 0…1. */
  thud: number
}

/** Field frame: x along the length, side 0 attacks +x. */
export function newMatch(each: number): Match {
  const players: Mate[] = []
  for (const side of [0, 1] as const)
    for (let role = 0; role < each; role++) players.push({ ...home(side, role, each), yaw: 0, speed: 0, side, role, kick: 9, wait: 0, out: false })
  return { players, ball: { x: 0, y: 0.11, z: 0.4, vx: 0, vy: 0, vz: 0, roll: 0 }, score: [0, 0], joy: 0, winner: 0, thud: 0 }
}
function home(side: 0 | 1, role: number, each: number): { x: number; z: number } {
  const k = side ? 1 : -1
  return { x: k * (2.2 + role * 2.9), z: each > 1 ? ((role % 2 ? 1 : -1) * FIELD.wide * 0.42 * (role + 1)) / each : 0 }
}

function hit(m: Match, by: Mate | null, dx: number, dz: number, force: number, up: number): void {
  const l = Math.hypot(dx, dz) || 1
  Object.assign(m.ball, { vx: (dx / l) * force, vz: (dz / l) * force, vy: up })
  m.thud = Math.max(m.thud, force / SHOT)
  if (by) {
    by.kick = 0
    by.wait = 0.4
  }
}

/** Somebody from outside (the player) gives it a kick. */
export function kickBall(m: Match, dx: number, dz: number, force: number, up: number): void {
  hit(m, null, dx, dz, force, up)
}

export function stepMatch(m: Match, dt: number, roll: () => number = Math.random): void {
  const { ball: b, players } = m
  m.thud = 0
  // ---- Ball ----
  b.vy -= 9.8 * dt
  b.x += b.vx * dt
  b.y += b.vy * dt
  b.z += b.vz * dt
  if (b.y < 0.11) {
    b.y = 0.11
    b.vy = b.vy < -1.2 ? -b.vy * 0.52 : 0
  }
  const drag = Math.exp(-(b.y < 0.13 ? 0.75 : 0.12) * dt)
  b.vx *= drag
  b.vz *= drag
  b.roll += Math.hypot(b.vx, b.vz) * dt
  // Somebody always fetches it from beyond the line: it comes back rolling.
  if (Math.abs(b.z) > FIELD.wide + 1) b.vz -= Math.sign(b.z) * 9 * dt
  if (Math.abs(b.x) > FIELD.long && m.joy <= 0) {
    if (Math.abs(b.z) < FIELD.goal && b.y < 2 && Math.abs(b.x) < FIELD.long + 1.5) {
      m.winner = b.x > 0 ? 0 : 1
      m.score[m.winner]++
      m.joy = CELEBRATE
    } else if (Math.abs(b.x) > FIELD.long + 1.5) b.vx -= Math.sign(b.x) * 9 * dt
  }
  if (m.joy > 0) {
    m.joy -= dt
    if (m.joy <= 0) Object.assign(b, { x: 0, y: 0.6, z: 0, vx: 0, vy: 0, vz: 0 })
  }

  // ---- Players ----
  const active = players.filter((p) => !p.out)
  const chaser = [0, 1].map((side) => active.filter((p) => p.side === side).sort((p, q) => gap(p, b) - gap(q, b))[0])
  const each = players.length / 2
  for (const p of active) {
    p.kick += dt
    p.wait -= dt
    const way = p.side ? -1 : 1
    let [tx, tz, pace] = [0, 0, RUN * 0.75]
    if (m.joy > 0) {
      const h = home(p.side, p.role, each)
      ;[tx, tz] = p.side === m.winner ? [h.x * 0.4, h.z * 0.3] : [h.x, h.z]
      pace = p.side === m.winner ? 3.4 : 1.4
    } else if (p === chaser[p.side]) {
      ;[tx, tz, pace] = [b.x + b.vx * 0.25, b.z + b.vz * 0.25, RUN * (1 + 0.12 * (p.role % 2))]
      const own = b.x * way < 0 && gap(p, b) > 1 ? 0.5 : 0
      tx -= way * own
    } else {
      // Spread out around the play, behind or ahead of it.
      const h = home(p.side, p.role, each)
      tx = Math.max(-FIELD.long + 1, Math.min(FIELD.long - 1, b.x * 0.55 + h.x * 0.6 + way * 2.4))
      tz = h.z * 0.9 + b.z * 0.25
    }
    if (m.joy <= 0 && b.y < 0.7 && gap(p, b) < TOUCH && p.wait <= 0) {
      const goal = FIELD.long * way
      const pressed = active.some((q) => q.side !== p.side && gap(q, p) < 1.9)
      const near = Math.hypot(goal - b.x, b.z)
      const mate = active.filter((q) => q.side === p.side && q !== p && gap(q, p) > 2.5).sort((q, r) => open(r) - open(q))[0]
      if (near < 7.5 || (near < 11 && roll() < 0.25)) hit(m, p, goal - b.x, (roll() - 0.5) * FIELD.goal * 2.6 - b.z, SHOT * (0.75 + roll() * 0.3), roll() * 2.6)
      else if (mate && (pressed || roll() < 0.12)) hit(m, p, mate.x + mate.speed * 0.3 * way - b.x, mate.z - b.z, Math.min(PASS, 3 + gap(mate, p) * 0.8), roll() * 1.2)
      else {
        hit(m, p, goal - b.x + (roll() - 0.5) * 3, -b.z * 0.4 + (roll() - 0.5) * 4, 5.4, 0)
        p.wait = 0.22
      }
    }
    for (const q of active) {
      if (q === p) continue
      const d = gap(p, q)
      if (d < 0.8 && d > 0.01) {
        p.x += ((p.x - q.x) / d) * (0.8 - d) * 0.3
        p.z += ((p.z - q.z) / d) * (0.8 - d) * 0.3
      }
    }
    const [dx, dz] = [tx - p.x, tz - p.z]
    const far = Math.hypot(dx, dz)
    const want = far > 0.35 ? Math.min(pace, far * 2.6) : 0
    p.speed += (want - p.speed) * (1 - Math.exp(-7 * dt))
    const look = far > 0.6 ? Math.atan2(dx, dz) : Math.atan2(b.x - p.x, b.z - p.z)
    p.yaw += Math.atan2(Math.sin(look - p.yaw), Math.cos(look - p.yaw)) * (1 - Math.exp(-9 * dt))
    if (far > 0.05) {
      p.x += (dx / far) * Math.min(p.speed * dt, far)
      p.z += (dz / far) * Math.min(p.speed * dt, far)
    }
  }
  function open(p: Mate): number {
    return Math.min(...active.filter((q) => q.side !== p.side).map((q) => gap(q, p)), 9) + (p.side ? -p.x : p.x) * 0.25
  }
}
const gap = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z)
