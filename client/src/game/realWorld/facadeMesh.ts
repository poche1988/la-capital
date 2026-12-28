import { fillLifts, levelOf, raiseRows, slackAt } from './buildingLevel'
import { Color, ShapeUtils, Vector2 } from 'three'
import { Bay, BAY_WIDTH, Era, facadeEra, facadeFinish, Finish, packCode, STOREY_HEIGHT, type BayType, type FinishType } from './facadeAtlas'
import { FACADES, HOUSES, hashString, pitchedRoof, RIDGE_HEIGHT, ridgeAcross } from './mesh'
import { BOLD, floorsOf, isHouse, PAINTS } from './houses'
import { barrioAt } from './barrios'
import { Surroundings } from './surroundings'
import { behindFront } from '../world/venues'
import { clubZone, dangerAt } from './barrios'
import { CREST_ASPECT, CRESTS, designFor, MURAL_ASPECT } from './murals'
import type { ChunkBuilding, ChunkRoad } from './types'

export interface FacadeMesh {
  readonly positions: Float32Array
  readonly normals: Float32Array
  readonly colors: Float32Array
  /** Metres on the panel: x to the right seen from the street, y up. */
  readonly uvs: Float32Array
  /** Per vertex: panel id (which rooms are lit, blinds…), packed bay/finish/style code, panel width, panel height. */
  readonly bays: Float32Array
  readonly index: Uint32Array
  /** Height each vertex is drawn at (buildingLevel.ts). */
  readonly lifts: Float32Array
}

/** Instanced modules near the player, as rows of [x, y, z, yaw, scale x, scale y]. */
export interface Modules {
  readonly balconies: number[]
  readonly shops: number[]
  readonly condensers: number[]
  readonly tanks: number[]
  /** Painted walls, as rows of [x, y, z, yaw, width, height, design, lift] (murals.ts). */
  readonly murals?: number[]
}

type Pt = readonly [number, number]

/** Wall colour kept at the ground: cheap ambient occlusion. */
const BASE_SHADE = 0.8
const MAX_STOREYS = 16
const MIN_MODULE = 2
const PARAPET_THICK = 0.2
const BALCONY_DEPTH = 1.15
/** Sheds and plants: blind walls and a roller gate. */
const PLANT = new Set(['industrial', 'warehouse', 'carport', 'shed', 'storage_tank', 'tank', 'garages', 'garage', 'roof', 'container', 'stable', 'service', 'transportation', 'hangar'])
/** Hollow brick left bare, block, lime wash and the odd coat of paint of the settlements; then sheet metal. */
const BARE = ['#ffb489', '#f7a77c', '#ffbf97', '#ee9f78', '#fab38c', '#c9c2b8', '#d9cfbd', '#8fb0b8', '#d0a56a'] as const
const SHEET = ['#a9adae', '#8d8f8e', '#8a5a43', '#9c7560', '#b9bcbb'] as const
const ESTATE = ['#d9cdb4', '#cfc0a2', '#c9a98a', '#d5d1c6', '#c4b7a0'] as const
const TRADE = new Set(['retail', 'commercial', 'supermarket', 'wholesale', 'hotel', 'cinema'])

function signedArea(pts: readonly Pt[]): number {
  let a = 0
  pts.forEach(([x0, z0], i) => {
    const [x1, z1] = pts[(i + 1) % pts.length]!
    a += x0 * z1 - x1 * z0
  })
  return a / 2
}

/** Whether a circle on the roof stays clear of the edges. */
export function fits(pts: readonly Pt[], x: number, z: number, clear: number): boolean {
  let inside = false
  for (let i = 0; i < pts.length; i++) {
    const [a, b] = pts[i]!
    const [u, v] = pts[(i + 1) % pts.length]!
    const [dx, dz] = [u - a, v - b]
    const t = Math.min(1, Math.max(0, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)))
    if (Math.hypot(x - a - t * dx, z - b - t * dz) < clear) return false
    if (b > z !== v > z && x < a + (dx * (z - b)) / dz) inside = !inside
  }
  return inside
}

class Panels {
  readonly positions: number[] = []
  readonly normals: number[] = []
  readonly colors: number[] = []
  readonly uvs: number[] = []
  readonly bays: number[] = []
  readonly index: number[] = []
  readonly lifts: number[] = []
  readonly tint = new Color()

  /** Corners counter-clockwise seen from the side the normal points at, starting at the lower left. */
  quad(a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[], n: readonly number[], id: number, code: number, width: number, height: number, lo = 1, hi = 1): void {
    const first = this.positions.length / 3
    const { r, g, b: blue } = this.tint
    const corner = (p: readonly number[], u: number, v: number, shade: number) => {
      this.positions.push(p[0]!, p[1]!, p[2]!)
      this.normals.push(n[0]!, n[1]!, n[2]!)
      this.colors.push(r * shade, g * shade, blue * shade)
      this.uvs.push(u, v)
      this.bays.push(id, code, width, height)
    }
    corner(a, 0, 0, lo)
    corner(b, width, 0, lo)
    corner(c, width, height, hi)
    corner(d, 0, height, hi)
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }

  /** Upright panel from (ax, az) to (bx, bz), left to right seen from outside. */
  wall([ax, az]: Pt, [bx, bz]: Pt, y0: number, y1: number, id: number, code: number, lo = 1, hi = 1): void {
    const w = Math.hypot(bx - ax, bz - az)
    if (w < 0.01 || y1 - y0 < 0.01) return
    this.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], [(az - bz) / w, 0, (bx - ax) / w], id, code, w, y1 - y0, lo, hi)
  }

  /** Level strip between a wall line and the same line pushed out by `d` (negative: inwards). */
  shelf([ax, az]: Pt, [bx, bz]: Pt, [nx, nz]: Pt, d0: number, d1: number, y: number, up: boolean, id: number, code: number, shade = 1): void {
    const w = Math.hypot(bx - ax, bz - az)
    const at = (x: number, z: number, d: number) => [x + nx * d, y, z + nz * d]
    const [near, far] = up ? [d1, d0] : [d0, d1]
    this.quad(at(ax, az, near), at(bx, bz, near), at(bx, bz, far), at(ax, az, far), [0, up ? 1 : -1, 0], id, code, w, d1 - d0, shade, shade)
  }

  /** A moulding or slab standing out of the wall by `out`. */
  band(a: Pt, b: Pt, n: Pt, y0: number, y1: number, out: number, id: number, code: number): void {
    const push = ([x, z]: Pt): Pt => [x + n[0] * out, z + n[1] * out]
    const [pa, pb] = [push(a), push(b)]
    this.wall(pa, pb, y0, y1, id, code)
    this.wall(a, pa, y0, y1, id, code)
    this.wall(pb, b, y0, y1, id, code)
    this.shelf(a, b, n, 0, out, y1, true, id, code)
    this.shelf(a, b, n, 0, out, y0, false, id, code, 0.6)
  }

  done(): FacadeMesh {
    return {
      positions: new Float32Array(this.positions),
      normals: new Float32Array(this.normals),
      colors: new Float32Array(this.colors),
      uvs: new Float32Array(this.uvs),
      bays: new Float32Array(this.bays),
      index: new Uint32Array(this.index),
      lifts: new Float32Array(this.lifts),
    }
  }
}

/**
 * Walls cut into bays (about 3.5 m wide) and storeys (about 3.2 m high). Each building gets one era, finish and rhythm:
 * openings line up in columns, balconies stack, the ground floor has shops, a lobby, a door or a garage, walls towards a
 * neighbour are blind, and flat roofs carry a parapet, a stair head and water tanks. Deterministic per building id.
 */
export function buildFacades(buildings: readonly ChunkBuilding[], roads?: readonly ChunkRoad[], modules?: Modules): FacadeMesh {
  const out = new Panels()
  const around = new Surroundings(buildings, roads ?? [])
  const base = new Color()
  let serial = 0
  /** Ids stay small: the shader hashes them in single precision. */
  const nextId = () => (serial = (serial + 1) % 4096)

  const raise = (b: ChunkBuilding, from: readonly number[]): void => {
    fillLifts(out.lifts, out.positions.length / 3, b)
    if (modules) [modules.balconies, modules.shops, modules.condensers, modules.tanks].forEach((rows, k) => raiseRows(rows, from[k]!, b))
  }
  const build = (b: ChunkBuilding, owner: number): void => {
    let pts: Pt[] = []
    for (let i = 0; i + 1 < b.footprint.length; i += 2) pts.push([b.footprint[i]!, b.footprint[i + 1]!])
    if (pts.length < 3) return
    // One winding for everybody: walking along an edge keeps the building on the left-hand side of its outward normal.
    if (signedArea(pts) > 0) pts = pts.reverse()
    const seed = hashString(b.id)
    const house = isHouse(b.kind) ? b.kind : null
    const [italian, english, chalet, plain, petit, selfBuilt] = [house === 'chorizo', house === 'ingles', house === 'chalet', house === 'racional', house === 'petit', house === 'obra']
    const storeys = house ? floorsOf(house, b.height) : Math.max(1, Math.min(MAX_STOREYS, Math.round(b.height / STOREY_HEIGHT)))
    const villa = b.kind === 'villa'
    const paints = house ? (italian && barrioAt(pts[0]![0], pts[0]![1]) === 'Pichincha' ? BOLD : PAINTS[house]) : villa ? BARE : b.kind === 'fonavi' ? ESTATE : storeys <= 3 ? HOUSES : FACADES
    base.set(paints[(seed >>> 4) % paints.length]!)
    out.tint.copy(base)
    const storeyH = b.height / storeys
    const tower = storeys >= 5
    const plant = PLANT.has(b.kind)
    const era = italian || petit ? Era.Old : english ? Era.Old : chalet || selfBuilt ? ((seed >>> 17) % 3 ? Era.Modern : Era.Rational) : plain ? Era.Rational : villa || b.kind === 'fonavi' ? Era.Rational : facadeEra(seed, storeys)
    const style = era + 4 * ((seed >>> 21) % 2)
    // What was never rendered: hollow brick, or the grey of the first coat.
    const raw = selfBuilt ? (seed >>> 12) % 10 : 9
    const finish: FinishType = english ? Finish.Brick : selfBuilt ? (raw < 3 ? Finish.Brick : raw < 5 ? Finish.Concrete : Finish.Plaster) : house ? Finish.Plaster : villa ? ((seed >>> 4) % paints.length < 5 ? Finish.Brick : (seed >>> 4) % paints.length < 6 ? Finish.Concrete : Finish.Plaster) : era === Era.Old ? Finish.Plaster : facadeFinish(seed, storeys)
    const code = (bay: BayType, f: FinishType = finish) => packCode(bay, f, style)
    const flat = !pitchedRoof(b)
    const rhythm = (seed >>> 9) % 4
    const parapet = villa ? 0 : selfBuilt ? 0.3 : petit ? 0.3 : plain ? 1 : flat ? (era === Era.Old && !tower ? 1.05 : 0.85) : 0

    const { drop, lift } = levelOf(b)
    const slack = slackAt(pts[0]![0], pts[0]![1])
    const edges = pts.map((a, i) => {
      const c = pts[(i + 1) % pts.length]!
      const length = Math.hypot(c[0] - a[0], c[1] - a[1])
      const n: Pt = length ? [(a[1] - c[1]) / length, (c[0] - a[0]) / length] : [0, 1]
      const [mx, mz] = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]
      // Without a street network (tests, isolated models) every open wall is a front.
      const { kind: front, gap } = length < 1.6 ? { kind: 0, gap: 0 } : roads ? around.facing(owner, mx, mz, n[0], n[1]) : { kind: 1, gap: Infinity }
      return { a, c, n, length, front, room: gap > BALCONY_DEPTH + 0.6 }
    })
    let door = -1
    edges.forEach((e, i) => {
      if (e.front && (door < 0 || e.length > edges[door]!.length)) door = i
    })
    if (door < 0) door = edges.reduce((best, e, i) => (e.length > edges[best]!.length ? i : best), 0)

    edges.forEach(({ a, c, n, length, front, room }, e) => {
      let blind = true
      if (length < 0.05) return
      if (drop > 0.04) out.wall(a, c, -drop, 0, nextId(), code(Bay.Blank), 0.7, 0.8)
      const count = Math.max(1, Math.round(length / (italian || petit || english ? 2.45 : BAY_WIDTH)))
      const width = length / count
      const at = (t: number): Pt => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]
      const yaw = Math.atan2(n[0], n[1])
      // The passage of the old houses runs along one side of the lot.
      const entrance = e !== door ? -1 : italian && count < 6 ? ((seed >>> 19) % 2 ? count - 1 : 0) : Math.floor(count / 2)
      const trade = front > 0 && !plant && (TRADE.has(b.kind) || (seed >>> 5) % 100 < (villa ? 3 : front === 3 ? 94 : front === 2 ? 46 : tower ? 22 : 7))
      const balcony = (k: number): boolean => {
        if (!front || !room || plant || villa || width < 2.6 || storeys < 2 || (seed >>> 7) % 5 === 0) return false
        if (rhythm === 0) return true
        if (rhythm === 1) return k % 2 === 0
        if (rhythm === 2) return k < count / 2
        return Math.abs(k - (count - 1) / 2) < count / 4
      }
      // Low houses of the quieter streets have a stretch of wall somebody painted.
      const written = (seed >>> 3) ^ Math.imul(e + 1, 40503)
      const paintable = modules?.murals !== undefined && !italian && !petit && front < 2 && storeys <= 8 && length > 5
      const rough = paintable && storeys <= 3 ? dangerAt(a[0], a[1]) : 0
      // In the streets of a club, one low wall in two, and the ground floor of some blocks of flats.
      const own = paintable ? clubZone(a[0], a[1]).strength : 0
      const paredon = front === 1 && !trade && !plant && written % 100 < Math.max(rough * 34, own * (storeys <= 3 ? 50 : 24))
      let run = 0
      let best = [0, 0]
      let party = false
      const paintOn = (from: number, to: number, y: number, tall: number): void => {
        const w = (to - from) * width - 0.5
        if (w < 3 || tall < 0.7) return
        const [x, z] = at((from + to) / 2 / count)
        const turf = clubZone(x, z)
        // On one wall in six of their own streets, nothing but the shield.
        if (turf.strength > 0.3 && tall > 1.3 && (written >>> 4) % 6 === 0) {
          const high = Math.min(tall * 0.92, 2.3, w / CREST_ASPECT)
          modules!.murals!.push(x + n[0] * 0.03, y + (tall - high) * 0.4, z + n[1] * 0.03, yaw, high * CREST_ASPECT, high, CRESTS[turf.club], lift)
          return
        }
        const h = Math.min(tall, w / MURAL_ASPECT * 1.35)
        modules!.murals!.push(x + n[0] * 0.03, y + Math.max(0, tall - h) * 0.3, z + n[1] * 0.03, yaw, Math.min(w, h * MURAL_ASPECT * 1.1), h, designFor(turf.club, written >>> 2, turf.strength), lift)
      }
      for (let k = 0; k < count; k++) {
        const [p, q] = [at(k / count), at((k + 1) / count)]
        const [mx, mz] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
        // Neighbour right against the wall: skip what it hides. Close by: blind party wall.
        const probe = (t: number, d: number) => {
          const [x, z] = at((k + t) / count)
          return around.heightAt(owner, x + n[0] * d, z + n[1] * d)
        }
        const hidden = Math.min(probe(0.1, 0.3), probe(0.5, 0.3), probe(0.9, 0.3))
        const from = hidden >= b.height + slack ? b.height : hidden > slack ? Math.min(hidden, b.height) - slack : 0
        party = !front && (hidden > 0 || probe(0.5, 3) > 0 || probe(0.5, 1.2) > 0)
        const id = nextId()
        if (from >= b.height - 0.05) continue
        if (party || width < 1.5 || (plant && k !== entrance)) {
          if (!party) blind = false
          // Blind and open to view: next to an empty lot, or the side of a shed.
          if (from) run = k + 1
          else if (k + 1 - run > best[1]! - best[0]!) best = [run, k + 1]
          out.wall(p, q, from, b.height, id, code(party ? Bay.Party : Bay.Blank), from ? 1 : BASE_SHADE)
          continue
        }
        const quiet = !front
        blind = false
        const column = (seed ^ Math.imul(k + 1 + e * 31, 2654435761)) >>> 0
        for (let s = 0; s < storeys; s++) {
          if ((s + 1) * storeyH <= from + 0.05) continue
          const [y0, y1] = [s * storeyH, (s + 1) * storeyH]
          let bay: BayType = Bay.Window
          if (s === 0) {
            if (plant) bay = Bay.Garage
            else if (k === entrance) bay = tower ? Bay.Lobby : Bay.Door
            else if (trade && width >= 2.4) bay = Bay.Shop
            else if (front && !italian && !english && width >= 2.9 && k === entrance - 1 && (seed >>> 11) % 100 < (tower ? 70 : 45)) bay = Bay.Garage
            else if ((tower && front && column % 3) || (villa && column % 5 < 2)) bay = Bay.Blank
            if (paredon && k !== entrance) bay = Bay.Blank
            // A bar or a restaurant brings its own front (BarsAndFood.tsx).
            const rented = front > 0 && behindFront(mx, mz, n[0], n[1])
            if (rented) bay = Bay.Blank
            if (rented || bay !== Bay.Blank) run = k + 1
            else if (paredon && k + 1 - run > best[1]! - best[0]!) best = [run, k + 1]
          } else if (villa && column % 3 === 0) bay = Bay.Blank
          else if (balcony(k)) bay = Bay.Balcony
          if (front && s === 0 && bay === Bay.Window && (selfBuilt ? column % 8 < 7 : house && !petit ? column % 5 < 3 : villa && column % 2)) bay = Bay.Barred
          // Sides and backs: mostly blank wall with columns of small bathroom and kitchen windows.
          if (quiet && bay === Bay.Window) bay = column % 5 < 2 ? Bay.Blank : column % 5 === 2 ? Bay.Vent : Bay.Window
          const stone = s === 0 && storeys >= 4 && front > 0
          const pid = id + s * 0.137 * 97
          // The floor added later is still waiting for its render.
          const later = selfBuilt && s > 0 && finish === Finish.Plaster && (seed >>> 14) % 5 < 3
          if (later) out.tint.set(BARE[(seed >>> 4) % 5]!)
          out.wall(p, q, y0, y1, pid, code(bay, later ? Finish.Brick : (stone || (petit && s === 0)) ? Finish.Stone : finish), s ? 1 : BASE_SHADE)
          if (later) out.tint.copy(base)
          if (bay === Bay.Balcony) {
            const joined = (j: number) => j >= 0 && j < count && balcony(j)
            if (era === Era.Old) modules?.balconies.push(mx, y0, mz, yaw, width, storeyH / STOREY_HEIGHT)
            else balconyAt(p, q, n, y0, joined(k - 1), joined(k + 1), pid)
          }
          if (!modules || width < MIN_MODULE) continue
          if (bay === Bay.Shop && (seed + k) % 3) modules.shops.push(mx, 0, mz, yaw, width, storeyH / STOREY_HEIGHT)
          if (bay === Bay.Window && s && width >= 2.9 && (column >>> 5) % 7 < 2 && (s * 7 + column) % 3) {
            modules.condensers.push(mx + n[1] * width * 0.36, y0 + 0.62, mz - n[0] * width * 0.36, yaw, 1, 1)
          }
        }
      }
      if (best[1]! > best[0]! && (paredon || (paintable && written % 100 < Math.max(rough && 12 + rough * 30, own * 60)))) paintOn(best[0]!, best[1]!, 0.3, Math.min(b.height, 3.4) - 0.6)
      if (length < 0.5) return
      if (villa) {
        // Sheet metal laid over the walls, held down with bricks.
        out.tint.set(SHEET[(seed >>> 8) % SHEET.length]!)
        out.band(a, c, n, b.height, b.height + 0.09, 0.28, nextId(), packCode(Bay.Blank, Finish.Concrete, style))
        out.tint.copy(base)
        return
      }
      const id = nextId()
      if (parapet) {
        const inner = (p: Pt): Pt => [p[0] - n[0] * PARAPET_THICK, p[1] - n[1] * PARAPET_THICK]
        const top = b.height + parapet
        // Balusters between piers over the old fronts, or a blind parapet.
        const open = italian && front > 0 && (seed >>> 23) % 3 > 0
        if (open) for (let k = 0; k < count; k++) out.wall(at(k / count), at((k + 1) / count), b.height, top, id, code(count > 2 && (k === 0 || k === count - 1) && (seed >>> 25) % 2 ? Bay.Blank : Bay.Balusters))
        else out.wall(a, c, b.height, top, id, code(blind && !front ? Bay.Party : Bay.Blank))
        out.wall(inner(c), inner(a), b.height, top, id, code(Bay.Party), 0.7, 0.95)
        out.shelf(a, c, n, -PARAPET_THICK, 0, top, true, id, code(Bay.Blank))
      }
      if (!front || plant || length < 2) return
      out.tint.copy(base).lerp(WHITE, 0.35)
      const trim = packCode(Bay.Blank, finish === Finish.Concrete ? Finish.Concrete : Finish.Plaster, style)
      if (flat && era === Era.Old) {
        out.band(a, c, n, b.height - 0.12, b.height + 0.12, 0.3, id, trim)
        out.band(a, c, n, b.height - 0.3, b.height - 0.12, 0.14, id, trim)
        out.band(a, c, n, b.height + parapet - 0.02, b.height + parapet + 0.1, 0.09, id, trim)
        if (italian || petit) {
          // Pilasters, and the crest in the middle of the parapet.
          const post = (t: number, w: number, y0: number, y1: number, proud: number): void => {
            const h = w / 2 / length
            const u = Math.min(1 - h, Math.max(h, t))
            out.band(at(u - h), at(u + h), n, y0, y1, proud, id, trim)
          }
          for (let k = 0; k <= count; k++) if (italian ? length < 14 || k % 2 === 0 : k === 0 || k === count) {
            post(k / count, 0.32, 0, b.height - 0.3, 0.07)
            post(k / count, 0.42, b.height - 0.52, b.height - 0.3, 0.12)
          }
          if (italian && length > 5 && (seed >>> 27) % 2) {
            post(0.5, 1.9, b.height + parapet + 0.08, b.height + parapet + 0.5, 0.05)
            post(0.5, 1.1, b.height + parapet + 0.5, b.height + parapet + 0.8, 0.05)
          }
        }
        if (petit) {
          // Slate over the cornice.
          out.tint.set('#4b5058')
          const back = ([x, z]: Pt): Pt => [x - n[0] * 0.75, z - n[1] * 0.75]
          const [y0, y1] = [b.height + parapet, b.height + parapet + 1.9]
          const [ia, ic] = [back(a), back(c)]
          const slope = Math.hypot(0.75, 1.9)
          out.quad([a[0], y0, a[1]], [c[0], y0, c[1]], [ic[0], y1, ic[1]], [ia[0], y1, ia[1]], [(n[0] * 1.9) / slope, 0.75 / slope, (n[1] * 1.9) / slope], id, packCode(Bay.Blank, Finish.Plaster, style), length, slope)
          out.quad([ic[0], y0, ic[1]], [ia[0], y0, ia[1]], [ia[0], y1, ia[1]], [ic[0], y1, ic[1]], [-n[0], 0, -n[1]], id, packCode(Bay.Party, Finish.Plaster, style), length, 1.9)
          out.tint.copy(base).lerp(WHITE, 0.35)
        }
      } else if (flat && !tower) out.band(a, c, n, b.height + parapet - 0.16, b.height + parapet + 0.02, 0.08, id, trim)
      if (plain) {
        // One long slab over all the windows of a floor.
        for (let s = 0; s < storeys; s++) out.band(at(0.02), at(0.98), n, s * storeyH + 2.42, s * storeyH + 2.52, 0.42, id, trim)
      }
      if (english) for (let s = 0; s < storeys; s++) out.band(a, c, n, (s + 1) * storeyH - 0.32, (s + 1) * storeyH - 0.14, 0.04, id, packCode(Bay.Blank, Finish.Plaster, style))
      if (chalet) {
        // Stone at the foot, but for the door and the garage; boards under the eaves, and a skirt of tiles where there is no gable.
        out.tint.set('#b3a893')
        for (let k = 0; k < count; k++) if (e !== door || (k !== entrance && k !== entrance - 1)) out.band(at(k / count), at((k + 1) / count), n, 0, 0.75, 0.05, id, packCode(Bay.Blank, Finish.Stone, style))
        if (flat) {
          out.tint.set('#a3482b')
          const push = ([x, z]: Pt): Pt => [x + n[0] * 0.75, z + n[1] * 0.75]
          const [pa, pc] = [push(a), push(c)]
          const slope = Math.hypot(0.75, 0.42)
          const y = b.height - 0.12
          out.quad([pa[0], y - 0.42, pa[1]], [pc[0], y - 0.42, pc[1]], [c[0], y, c[1]], [a[0], y, a[1]], [(n[0] * 0.42) / slope, 0.75 / slope, (n[1] * 0.42) / slope], id, trim, length, slope)
          out.shelf(a, c, n, 0, 0.75, y - 0.42, false, id, trim, 0.55)
        }
      }
      if (storeys >= 4) out.band(a, c, n, storeyH, storeyH + 0.22, 0.14, id, trim)
      out.tint.copy(base)
    })

    /** Four sides and a lid. */
    function stack(x: number, z: number, r: number, y0: number, y1: number, c: number): void {
      const ring: Pt[] = [[x - r, z + r], [x + r, z + r], [x + r, z - r], [x - r, z - r]]
      const id = nextId()
      ring.forEach((p, i) => out.wall(p, ring[(i + 1) % 4]!, y0, y1, id, c))
      const lid = (p: Pt) => [p[0], y1, p[1]]
      if (r > 0.1) out.quad(lid(ring[0]!), lid(ring[1]!), lid(ring[2]!), lid(ring[3]!), [0, 1, 0], id, c, r * 2, r * 2)
    }

    function balconyAt(p: Pt, q: Pt, n: Pt, y: number, left: boolean, right: boolean, id: number): void {
      const w = Math.hypot(q[0] - p[0], q[1] - p[1])
      const [tx, tz] = [(q[0] - p[0]) / w, (q[1] - p[1]) / w]
      const gap = 0.22
      const a: Pt = left ? p : [p[0] + tx * gap, p[1] + tz * gap]
      const c: Pt = right ? q : [q[0] - tx * gap, q[1] - tz * gap]
      const far = ([x, z]: Pt, d = BALCONY_DEPTH): Pt => [x + n[0] * d, z + n[1] * d]
      const slab = packCode(Bay.Blank, finish === Finish.Brick ? Finish.Concrete : finish, style)
      const glazed = era === Era.Tower || (seed >>> 15) % 3 === 0
      const rail = glazed ? packCode(Bay.Rail, Finish.Plaster, style) : slab
      const [y0, y1, y2] = [y - 0.14, y + 0.06, y + 1.02]
      out.wall(far(a), far(c), glazed ? y0 : y0 - 0.02, y1, id, slab)
      out.shelf(a, c, n, 0, BALCONY_DEPTH, y1, true, id, slab, 0.8)
      out.shelf(a, c, n, 0, BALCONY_DEPTH, y0, false, id, slab, 0.62)
      out.wall(far(a), far(c), y1, y2, id, rail)
      out.wall(far(c, BALCONY_DEPTH - 0.08), far(a, BALCONY_DEPTH - 0.08), y1, y2, id, rail, 0.7, 0.9)
      if (!glazed) out.shelf(a, c, n, BALCONY_DEPTH - 0.08, BALCONY_DEPTH, y2, true, id, slab)
      if (!left) {
        out.wall(a, far(a), y0, y1, id, slab)
        out.wall(a, far(a), y1, y2, id, rail)
        out.wall(far(a), a, y1, y2, id, rail, 0.7, 0.9)
      }
      if (!right) {
        out.wall(far(c), c, y0, y1, id, slab)
        out.wall(far(c), c, y1, y2, id, rail)
        out.wall(c, far(c), y1, y2, id, rail, 0.7, 0.9)
      }
    }

    const area = -signedArea(pts)
    const cx = pts.reduce((sum, p) => sum + p[0], 0) / pts.length
    const cz = pts.reduce((sum, p) => sum + p[1], 0) / pts.length
    if (!flat) {
      gable(out, pts, b.height, nextId(), code(Bay.Blank))
      if (house) {
        // Boards under the eaves all round, and a chimney.
        out.tint.set(english ? '#d9d3c4' : '#5a3b26')
        const id = nextId()
        for (const { a, c, n, length } of edges) if (length > 2) out.band(a, c, n, b.height - 0.14, b.height + 0.02, 0.26, id, packCode(Bay.Blank, Finish.Plaster, style))
        if ((seed >>> 22) % 3) {
          out.tint.set('#b9866a')
          stack(cx + (pts[1]![0] - cx) * 0.4, cz + (pts[1]![1] - cz) * 0.4, 0.32, b.height, b.height + 2.7, packCode(Bay.Blank, Finish.Brick, style))
        }
        out.tint.copy(base)
      }
      return
    }
    if (plant) return
    if (selfBuilt && storeys < 3 && (seed >>> 16) % 5 < 3) {
      // Irons left standing on the corners for the floor to come.
      out.tint.set('#6b4030')
      for (const [x, z] of pts.slice(0, 4)) {
        const [u, v] = [x + (cx - x) * 0.05, z + (cz - z) * 0.05]
        for (const [i, j] of [[0, 0], [0.16, 0.02], [0.03, 0.17]] as const) stack(u + i, v + j, 0.018, b.height, b.height + 0.95 + ((seed >>> 5) % 5) * 0.08 + i, packCode(Bay.Blank, Finish.Plaster, style))
      }
      out.tint.copy(base)
    }
    // Stair and lift head, with the tank on top of it; low houses keep the tank on the roof slab.
    const main = edges[door]!
    const [tx, tz] = [main.n[1], -main.n[0]]
    const head = storeys >= 4 && area > 90 && fits(pts, cx, cz, 3)
    if (head) {
      const [hw, hd, hh] = [2.4, 1.7, 2.7]
      const at = (u: number, v: number): Pt => [cx + tx * u * hw + main.n[0] * v * hd, cz + tz * u * hw + main.n[1] * v * hd]
      const ring: Pt[] = [at(-1, 1), at(1, 1), at(1, -1), at(-1, -1)]
      const id = nextId()
      ring.forEach((p, i) => out.wall(p, ring[(i + 1) % 4]!, b.height, b.height + hh, id, code(i ? Bay.Party : Bay.Blank)))
      const lid = (p: Pt) => [p[0], b.height + hh, p[1]]
      out.quad(lid(ring[0]!), lid(ring[1]!), lid(ring[2]!), lid(ring[3]!), [0, 1, 0], id, packCode(Bay.Blank, Finish.Concrete, style), hw * 2, hd * 2)
    }
    if (modules && (head || ((seed % 3 || selfBuilt) && fits(pts, cx, cz, 1.1)))) {
      modules.tanks.push(cx, b.height + (head ? 2.86 : 0.16), cz, 0, 1, 1)
      if (head && storeys >= 8) modules.tanks.push(cx + tx * 1.45, b.height + 2.86, cz + tz * 1.45, 0, 1, 1)
    }
  }
  buildings.forEach((b, owner) => {
    const from = modules ? [modules.balconies.length, modules.shops.length, modules.condensers.length, modules.tanks.length] : []
    build(b, owner)
    raise(b, from)
  })
  return out.done()
}

const WHITE = new Color('#ffffff')

/** Triangular ends of a pitched roof, matching the ridge of `mesh.ts`. */
function gable(out: Panels, pts: readonly Pt[], h: number, id: number, code: number): void {
  const [p0, p1, p2, p3] = pts as readonly [Pt, Pt, Pt, Pt]
  for (const [a, c] of ridgeAcross(pts) ? [[p0, p1], [p2, p3]] as const : [[p1, p2], [p3, p0]] as const) {
    const w = Math.hypot(c[0] - a[0], c[1] - a[1])
    const ridge = [(a[0] + c[0]) / 2, h + RIDGE_HEIGHT, (a[1] + c[1]) / 2]
    out.quad([a[0], h, a[1]], [c[0], h, c[1]], ridge, ridge, [(a[1] - c[1]) / w, 0, (c[0] - a[0]) / w], id, code, w, RIDGE_HEIGHT)
  }
}

/** Flat roof slabs, facing up. */
export function buildDecks(buildings: readonly ChunkBuilding[]): { positions: Float32Array; colors: Float32Array; lifts: Float32Array } {
  const lifts: number[] = []
  const positions: number[] = []
  const colors: number[] = []
  const tint = new Color()
  for (const b of buildings) {
    if (b.footprint.length < 6 || pitchedRoof(b)) continue
    const seed = hashString(b.id)
    tint.set(b.kind === 'villa' ? SHEET[(seed >>> 8) % SHEET.length]! : DECKS[(PLANT.has(b.kind) ? 0 : seed >>> 8) % DECKS.length]!)
    const contour: Vector2[] = []
    for (let i = 0; i + 1 < b.footprint.length; i += 2) contour.push(new Vector2(b.footprint[i], b.footprint[i + 1]))
    for (const [i = 0, j = 0, k = 0] of ShapeUtils.triangulateShape(contour, [])) {
      const [u, v, w] = [contour[i]!, contour[j]!, contour[k]!]
      const up = (v.y - u.y) * (w.x - u.x) - (v.x - u.x) * (w.y - u.y) > 0
      for (const p of up ? [u, v, w] : [u, w, v]) {
        positions.push(p.x, b.height, p.y)
        colors.push(tint.r, tint.g, tint.b)
      }
    }
    fillLifts(lifts, positions.length / 3, b)
  }
  return { positions: new Float32Array(positions), colors: new Float32Array(colors), lifts: new Float32Array(lifts) }
}

/** Aluminised membrane, bare screed, old red paving tiles, tar. */
const DECKS = ['#c3c5c4', '#a8a39a', '#a8694f', '#77757a', '#b5b0a6'] as const
