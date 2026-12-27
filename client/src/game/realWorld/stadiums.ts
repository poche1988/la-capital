import type { Faction } from '../npc/population'
import type { Box, Vec3 } from '../world/types'
import { COLOSO_ID } from './coloso'
import { GIGANTE_ID } from './gigante'
import { pitchMarks, stadiumFrame } from './stadiumKit'
import type { StadiumInfo } from './types'

/** Which fictional club plays at which real stadium (by OSM way id). Names/colours are fictional; no crests. */
export const STADIUM_CLUB: Readonly<Record<string, Exclude<Faction, 'neutral'>>> = {
  w462624889: 'fiebre', // Marcelo Bielsa ground
  w73878564: 'guerreros', // Gigante de Arroyito ground
}

/** In-game names (the ground's popular nickname where one exists). */
const DISPLAY_NAMES: Readonly<Record<string, string>> = { w462624889: 'El Coloso' }
export const displayName = (s: Pick<StadiumInfo, 'id' | 'name'>): string => DISPLAY_NAMES[s.id] ?? s.name

const CLUB_COLORS = {
  fiebre: { main: '#b3262c', dark: '#181818', roofMain: '#a52a2f' },
  guerreros: { main: '#2f56b0', dark: '#e0b72a', roofMain: '#27489a' },
} as const
const NEUTRAL = { main: '#8d8a84', dark: '#3a3a3a', roofMain: '#77746e' }

export interface Collider {
  readonly position: Vec3
  readonly halfExtents: Vec3
  readonly yaw: number
}

/** A painted lettering plane (canvas texture, transparent background) laid on a stand. Plane faces +z before yaw/tilt. */
export interface Sign {
  readonly position: Vec3
  readonly yaw: number
  /** Backwards lean about the plane's horizontal axis, radians (positive = plane leans back, facing up). */
  readonly tilt: number
  readonly width: number
  readonly height: number
  readonly text: string
  /** True: characters are spread evenly across the width (e.g. 1974); false: text is stretched to fit. */
  readonly spread: boolean
  readonly color: string
}

export interface StadiumModel {
  readonly solids: Box[]
  readonly flats: Box[]
  /** Mown pitch surface (base + stripes): rendered with a real grass texture. */
  readonly turf: Box[]
  readonly colliders: Collider[]
}

interface Frame {
  readonly cx: number
  readonly cz: number
  readonly length: number
  readonly width: number
  /** Rotation about y taking local +x (the pitch's long axis) to world. */
  readonly yaw: number
}

/** Centre, size and orientation of the pitch: from the mapped pitch rectangle if known, else a default 105 x 68. */
export function pitchFrame(s: StadiumInfo): Frame {
  const r = s.pitch
  if (r && r.length >= 8) {
    const [x0, z0, x1, z1, x2, z2] = r as [number, number, number, number, number, number]
    const [e1x, e1z, e2x, e2z] = [x1 - x0, z1 - z0, x2 - x1, z2 - z1]
    const l1 = Math.hypot(e1x, e1z)
    const l2 = Math.hypot(e2x, e2z)
    const [dx, dz, length, width] = l1 >= l2 ? [e1x, e1z, l1, l2] : [e2x, e2z, l2, l1]
    let [cx, cz, n] = [0, 0, 0]
    for (let i = 0; i + 1 < r.length; i += 2) [cx, cz, n] = [cx + (r[i] ?? 0), cz + (r[i + 1] ?? 0), n + 1]
    return { cx: cx / n, cz: cz / n, length, width, yaw: Math.atan2(-dz, dx) }
  }
  return { cx: s.x, cz: s.z, length: 105, width: 68, yaw: 0 }
}

/**
 * Maquette of a football ground in the style of a classic Argentine stadium: striped pitch, one tall open end,
 * one covered side stand with a ribbed roof, raked ends, corner floodlights. Built in a pitch-local frame
 * (x along the pitch, z across) and rotated into place.
 */
export function stadiumModel(info: StadiumInfo): StadiumModel {
  const f = pitchFrame(info)
  const club = STADIUM_CLUB[info.id]
  const c = club ? CLUB_COLORS[club] : NEUTRAL
  const cos = Math.cos(f.yaw)
  const sin = Math.sin(f.yaw)
  const toWorld = (x: number, y: number, z: number): Vec3 => [f.cx + x * cos + z * sin, y, f.cz - x * sin + z * cos]
  const solids: Box[] = []
  const flats: Box[] = []
  const turf: Box[] = []
  const colliders: Collider[] = []

  const add = (list: Box[], x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: string): void => {
    list.push({ position: toWorld((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), scale: [x1 - x0, y1 - y0, z1 - z0], color, rot: [0, f.yaw, 0] })
  }
  const collide = (x0: number, x1: number, y1: number, z0: number, z1: number): void => {
    colliders.push({ position: toWorld((x0 + x1) / 2, y1 / 2, (z0 + z1) / 2), halfExtents: [(x1 - x0) / 2, y1 / 2, (z1 - z0) / 2], yaw: f.yaw })
  }

  const modelled = info.id === GIGANTE_ID || info.id === COLOSO_ID
  const hl = f.length / 2
  const hw = f.width / 2
  // Concourse paving and pitch with mowing stripes and markings.
  // The Coloso uses the surveyed polygon in Park, clipped to the adjacent avenues (colosoGrounds.ts).
  if (info.id === GIGANTE_ID) {
    // Paving up to the kerbs of Cordiviola and Génova, and out to the river building.
    const { toWorld: local, heading } = stadiumFrame(info)
    const paving = (e0: number, e1: number, n0: number, n1: number, color = '#a9aaa8', y = 0.035): void => {
      flats.push({ position: local((e0 + e1) / 2, y, (n0 + n1) / 2), scale: [e1 - e0, 0.03, n1 - n0], color, rot: [0, heading(0, -1), 0] })
    }
    // Around the pitch, not under it: from the top of the stands a few centimetres are not enough to tell them apart.
    paving(-69, -hw - 3.9, -93.5, 76)
    paving(hw + 3.9, 104, -93.5, 76)
    paving(-hw - 3.9, hw + 3.9, -93.5, -hl - 3.9)
    paving(-hw - 3.9, hw + 3.9, hl + 3.9, 76)
    paving(-56, 57, 76, 86)
    // Car park between the new building and the gate on the river avenue.
    paving(104, 139, -28, 70, '#4b4e51')
    for (let n = -24; n <= 68; n += 2.6) if (Math.abs(n - 1.6) > 6) for (const e of [109, 129]) paving(e, e + 5, n - 0.06, n + 0.06, '#e8e8e4', 0.045)
  } else if (info.id !== COLOSO_ID) add(flats, -hl - 45, hl + 45, 0.02, 0.05, -hw - 45, hw + 45, '#a9aaa8')
  const bands = 14
  if (modelled) {
    // Same reason: the darker stripes lie beside the lighter ones, not below them.
    const step = f.length / bands
    for (let i = 1; i < bands; i += 2) add(turf, -hl + step * i, -hl + step * (i + 1), 0.05, 0.1, -hw, hw, '#5fae3c')
    // On the Coloso the grass runs up to the walls around the pitch.
    const [past, beside] = info.id === COLOSO_ID ? [3, 7.7] : [4, 4]
    for (const s of [-1, 1]) {
      add(turf, Math.min(s * hl, s * (hl + past)), Math.max(s * hl, s * (hl + past)), 0.05, 0.1, -hw - beside, hw + beside, '#5fae3c')
      add(turf, -hl, hl, 0.05, 0.1, Math.min(s * hw, s * (hw + beside)), Math.max(s * hw, s * (hw + beside)), '#5fae3c')
    }
  } else add(turf, -hl - 4, hl + 4, 0.05, 0.08, -hw - 4, hw + 4, '#5fae3c')
  for (let i = 0; i < bands; i += 2) add(turf, -hl + (f.length / bands) * i, -hl + (f.length / bands) * (i + 1), 0.08, 0.1, -hw, hw, '#78c64a')
  const line = '#e9eee2'
  const lw = 0.14
  if (modelled) {
    const { toWorld: local, heading } = stadiumFrame(info)
    for (const [e0, n0, e1, n1] of pitchMarks(f.length, f.width))
      flats.push({ position: local((e0 + e1) / 2, 0.105, (n0 + n1) / 2), scale: [lw, 0.01, Math.hypot(e1 - e0, n1 - n0) + 0.04], color: line, rot: [0, heading(e1 - e0, n1 - n0), 0] })
  }
  add(flats, -hl, hl, 0.1, 0.11, -hw, -hw + lw, line)
  add(flats, -hl, hl, 0.1, 0.11, hw - lw, hw, line)
  add(flats, -hl, -hl + lw, 0.1, 0.11, -hw, hw, line)
  add(flats, hl - lw, hl, 0.1, 0.11, -hw, hw, line)
  add(flats, -lw / 2, lw / 2, 0.1, 0.11, -hw, hw, line)
  for (const side of [-1, 1] as const) {
    const [x0, x1] = side < 0 ? [-hl, -hl + 16.5] : [hl - 16.5, hl]
    const zb = 20.2
    add(flats, x0, x1, 0.1, 0.11, -zb, -zb + lw, line)
    add(flats, x0, x1, 0.1, 0.11, zb - lw, zb, line)
    add(flats, side < 0 ? -hl + 16.5 - lw : hl - 16.5, side < 0 ? -hl + 16.5 : hl - 16.5 + lw, 0.1, 0.11, -zb, zb, line)
    // Goal frame.
    const gx = side * hl
    for (const gz of [-3.66, 3.66]) add(solids, gx - 0.06, gx + 0.06, 0, 2.44, gz - 0.06, gz + 0.06, '#f2f2f2')
    add(solids, gx - 0.06, gx + 0.06, 2.38, 2.5, -3.72, 3.72, '#f2f2f2')
  }

  // Everything but the pitch is one mesh of its own (GiganteStadium.tsx, ColosoStadium.tsx).
  if (modelled) return { solids, flats, turf, colliders }

  const margin = 7

  /** Raked terrace: `steps` stairs rising away from the pitch; colour chosen per step and position along the stand. */
  const terrace = (axis: 'x' | 'z', sign: 1 | -1, run: number, steps: number, rise: number, span: [number, number], colorAt: (step: number, t: number) => string): number => {
    const sections = 10
    const edge = (axis === 'z' ? hw : hl) + margin
    for (let s = 0; s < steps; s++) {
      for (let k = 0; k < sections; k++) {
        const a = span[0] + ((span[1] - span[0]) * k) / sections
        const b = span[0] + ((span[1] - span[0]) * (k + 1)) / sections
        const near = edge + s * run
        const [n0, n1] = sign > 0 ? [near, edge + steps * run] : [-(edge + steps * run), -near]
        const color = colorAt(s, (k + 0.5) / sections)
        if (axis === 'z') add(solids, a, b, 0, (s + 1) * rise, n0, n1, color)
        else add(solids, n0, n1, 0, (s + 1) * rise, a, b, color)
      }
    }
    const [n0, n1] = sign > 0 ? [edge, edge + steps * run] : [-(edge + steps * run), -edge]
    if (axis === 'z') collide(span[0], span[1], steps * rise, n0, n1)
    else collide(n0, n1, steps * rise, span[0], span[1])
    return steps * rise
  }

  const seat = (step: number, t: number, split: number): string => {
    if (step % 6 === 5) return '#2a2a2a' // aisle
    return t < split ? c.main : c.dark
  }

  // North side: the big open stand, red with a dark wedge at one end.
  const northH = terrace('z', 1, 1.05, 20, 0.7, [-hl - 6, hl + 6], (s, t) => seat(s, t, 0.62))
  add(solids, -hl - 6, hl + 6, northH, northH + 1.4, hw + margin + 20 * 1.05, hw + margin + 20 * 1.05 + 0.8, c.dark)

  // South side: lower covered stand with a long ribbed roof on posts.
  const southH = terrace('z', -1, 1.1, 10, 0.62, [-hl - 4, hl + 4], (s, t) => seat(s, t, 0.5))
  const roofZ0 = -(hw + margin + 10 * 1.1) - 2
  const roofZ1 = -(hw + margin) + 3
  add(solids, -hl - 4, hl + 4, southH + 4.5, southH + 5, roofZ0, roofZ1, '#d8d6cf')
  for (let x = -hl - 4; x < hl + 4; x += 3.2) add(solids, x, x + 0.5, southH + 5, southH + 5.35, roofZ0, roofZ1, '#a9a7a0')
  for (let x = -hl - 2; x <= hl + 4; x += 14) add(solids, x - 0.25, x + 0.25, 0, southH + 4.5, roofZ0 + 0.8, roofZ0 + 1.3, '#6a6d73')

  // Ends: steep raked stands behind each goal, roofed in the club colours.
  const endLeft = terrace('x', -1, 0.95, 13, 0.75, [-hw - 2, hw + 2], (s, t) => (s % 5 === 4 ? '#2a2a2a' : t > 0.5 ? c.main : c.dark))
  const endRight = terrace('x', 1, 0.95, 13, 0.75, [-hw - 2, hw + 2], (s, t) => (s % 5 === 4 ? '#2a2a2a' : t > 0.5 ? c.dark : c.main))
  for (const [side, h, color] of [[-1, endLeft, c.roofMain], [1, endRight, c.dark]] as const) {
    const near = hl + margin
    add(solids, side < 0 ? -(near + 13 * 0.95) - 1 : near + 2, side < 0 ? -near - 2 : near + 13 * 0.95 + 1, h + 4, h + 4.6, -hw - 2, hw + 2, color)
  }

  // Floodlight masts in the four corners.
  for (const sx of [-1, 1] as const)
    for (const sz of [-1, 1] as const) {
      const [mx, mz] = [sx * (hl + margin + 22), sz * (hw + margin + 24)]
      add(solids, mx - 0.5, mx + 0.5, 0, 36, mz - 0.5, mz + 0.5, '#6f737a')
      add(solids, mx - 3.5, mx + 3.5, 36, 38.5, mz - 1, mz + 1, '#f4efd9')
      collide(mx - 0.5, mx + 0.5, 36, mz - 0.5, mz + 0.5)
    }
  return { solids, flats, turf, colliders }
}

/** Circles around hand-modelled stadiums: OSM buildings whose centre falls inside (stand shells, works, sheds) are dropped. */
export function stadiumExclusions(stadiums: readonly StadiumInfo[]): { cx: number; cz: number; r: number }[] {
  return stadiums.flatMap((s) => {
    if (s.id === COLOSO_ID) return [{ cx: pitchFrame(s).cx, cz: pitchFrame(s).cz, r: 110 }]
    if (s.id !== GIGANTE_ID) return []
    // The old ticket offices on Génova, pulled down in 2025, stood where the screen's pylons are.
    const [cx, , cz] = stadiumFrame(s).toWorld(-12.6, 0, -90.5)
    return [{ cx, cz, r: 14 }]
  })
}
