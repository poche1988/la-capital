/**
 * Writes survey.json: OpenStreetMap footprints and points for every landmark, in metres relative to its origin (x east, y north).
 * `street` lists the sides of each ring that face open ground; the others are party walls against the neighbours in the
 * generated city. `replaces` lists the generated buildings a landmark takes the place of.
 * node survey.mjs   (needs tools/worldgen/cache/landmarks/{named,trees}.json from Overpass and client/public/world)
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { latLonToWorld } from '../../../client/src/world/geoProjection.ts'
import { LANDMARKS } from './places.mjs'

const root = new URL('../../../', import.meta.url)
const read = (p) => JSON.parse(readFileSync(new URL(p, root)))
const elements = new Map(['named', 'trees', 'extra'].flatMap((f) => { try { return read(`tools/worldgen/cache/landmarks/${f}.json`).elements } catch { return [] } }).map((e) => [e.type[0] + e.id, e]))
const round = (v) => Math.round(v * 100) / 100
const area = (r) => r.reduce((s, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return s + x * v - u * y }, 0) / 2
const inside = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [d, e] = r[j]; if (b > y !== e > y && x < ((d - a) * (y - b)) / (e - b) + a) c = !c } return c }

export function clean(ring) {
  let r = ring.slice()
  if (Math.hypot(r[0][0] - r.at(-1)[0], r[0][1] - r.at(-1)[1]) < 0.05) r.pop()
  if (area(r) < 0) r.reverse()
  // Drop points that hardly bend the outline.
  for (let again = true; again; ) {
    again = false
    for (let i = 0; i < r.length && r.length > 4; i++) {
      const [a, b, c] = [r[(i + r.length - 1) % r.length], r[i], r[(i + 1) % r.length]]
      const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1
      if (Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / l < 0.12) { r.splice(i, 1); again = true; break }
    }
  }
  return r
}

const out = {}
for (const [name, { at, ids, own = [], keep = [] }] of Object.entries(LANDMARKS)) {
  const [ox, oz] = at
  const local = (g) => { const p = latLonToWorld(g.lat, g.lon); return [round(p.x - ox), round(oz - p.z)] }
  const chunks = []
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) try { chunks.push(read(`client/public/world/chunks/${Math.floor(ox / 250) + i}_${Math.floor(oz / 250) + j}.json`)) } catch {}
  const near = chunks.flatMap((c) => c.buildings).map((b) => ({ id: b.id, h: b.height, ring: Array.from({ length: b.footprint.length / 2 }, (_, i) => [b.footprint[2 * i] - ox, oz - b.footprint[2 * i + 1]]) }))
  const rings = {}, points = {}
  for (const id of ids) {
    const e = elements.get(id)
    if (!e) { console.log(name, 'missing', id); continue }
    if (e.type === 'node') points[id] = local(e)
    else if (e.type === 'way') rings[id] = { ring: clean(e.geometry.map(local)) }
    else for (const [k, m] of e.members.filter((m) => m.geometry).entries()) rings[`${id}.${k}`] = { ring: clean(m.geometry.map(local)), role: m.role }
  }
  const mine = Object.entries(rings).filter(([id]) => !keep.includes(id.split('.')[0])).filter(([, r]) => r.role !== 'inner').map(([, r]) => r.ring)
  const replaces = new Set(own)
  for (const b of near) {
    // Share of the generated footprint covered by the landmark, by sampling.
    const xs = b.ring.map((p) => p[0]), ys = b.ring.map((p) => p[1])
    let [n, hit] = [0, 0]
    for (let i = 0.5; i < 12; i++) for (let j = 0.5; j < 12; j++) {
      const x = Math.min(...xs) + ((Math.max(...xs) - Math.min(...xs)) * i) / 12, y = Math.min(...ys) + ((Math.max(...ys) - Math.min(...ys)) * j) / 12
      if (inside(b.ring, x, y)) { n++; if (mine.some((r) => inside(r, x, y))) hit++ }
    }
    if (n && hit / n > 0.45) replaces.add(b.id)
  }
  const others = near.filter((b) => !replaces.has(b.id))
  for (const r of Object.values(rings)) {
    r.street = r.ring.flatMap(([x, y], i) => {
      const [u, v] = r.ring[(i + 1) % r.ring.length]
      const l = Math.hypot(u - x, v - y) || 1
      const free = [0.25, 0.5, 0.75].filter((t) => ![0.6, 2.2].some((d) => others.some((b) => inside(b.ring, x + (u - x) * t + ((v - y) / l) * d, y + (v - y) * t - ((u - x) / l) * d)))).length
      return free >= 2 ? [i] : []
    })
  }
  out[name] = { at, rings, points, replaces: [...replaces] }
  if (process.argv.includes(name) || process.argv.includes('all'))
    for (const [id, r] of Object.entries(rings)) console.log(name, id, r.role ?? '', 'street', r.street.join(','), '|', r.ring.map(([x, y], i) => `${x},${y}(${Math.round(Math.hypot(r.ring[(i + 1) % r.ring.length][0] - x, r.ring[(i + 1) % r.ring.length][1] - y) * 10) / 10})`).join(' ')), 0
  console.log(name, 'replaces', [...replaces].map((id) => id + ':h' + (near.find((b) => b.id === id)?.h ?? '?')).join(' '), Object.entries(points).map(([k, p]) => k + ':' + p).join(' '))
}

// Lawns and paths of the squares, and the walks that are cut at every crossing (Bv. Oroño, Peatonal Córdoba and San Martín).
const chunkAt = new Map()
const chunk = (i, j) => { const k = `${i}_${j}`; if (!chunkAt.has(k)) { try { chunkAt.set(k, read(`client/public/world/chunks/${k}.json`)) } catch { chunkAt.set(k, null) } } return chunkAt.get(k) }
for (const name of ['plaza25', 'pringles', 'plazasanmartin']) {
  const [ox, oz] = LANDMARKS[name].at, beds = new Map(), paths = new Map()
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const c = chunk(Math.floor(ox / 250) + i, Math.floor(oz / 250) + j)
    const near = (p) => p.some((v, k) => k % 2 === 0 && Math.hypot(v - ox, p[k + 1] - oz) < 105)
    const rel = (p) => Array.from({ length: p.length / 2 }, (_, k) => [round(p[2 * k] - ox), round(oz - p[2 * k + 1])])
    for (const a of c?.areas ?? []) if (near(a.ring)) beds.set(a.id, { kind: a.kind, ring: rel(a.ring) })
    for (const r of c?.roads ?? []) if (r.kind === 'footway' && near(r.points)) paths.set(r.id, rel(r.points))
  }
  out[name].beds = [...beds.values()]
  out[name].paths = [...paths.values()]
}
const WALKS = {
  orono: { name: 'Bulevar Oroño', from: 620, to: -1475, piece: 230 },
  cordoba: { name: 'Peatonal Córdoba', piece: 220 },
  sanmartinpeatonal: { name: 'Peatonal San Martín', piece: 200 },
}
const streets = read('client/public/world/streets.json')
const lines = {
  orono: null,
  cordoba: streets.find((s) => s.n === 'Peatonal Córdoba').l,
  sanmartinpeatonal: streets.find((s) => s.n === 'Peatonal San Martín').l,
}
const flat = (l) => Array.from({ length: l.length / 2 }, (_, i) => [l[2 * i], l[2 * i + 1]])
const walks = {}
for (const [name, w] of Object.entries(WALKS)) {
  let polys
  if (name === 'orono') {
    // Middle line between the two carriageways.
    const seg = streets.find((s) => s.n === 'Bulevar Nicasio Oroño').l.flatMap((l) => flat(l).slice(1).map((q, i) => [flat(l)[i], q]))
    const mid = []
    for (let z = w.from; z >= w.to; z -= 5) {
      const xs = seg.filter(([a, b]) => (a[1] - z) * (b[1] - z) <= 0 && a[1] !== b[1]).map(([a, b]) => a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1])).filter((x) => x > -2420 && x < -1880)
      if (xs.length > 1 && Math.max(...xs) - Math.min(...xs) > 14 && Math.max(...xs) - Math.min(...xs) < 32) mid.push([(Math.min(...xs) + Math.max(...xs)) / 2, z])
    }
    polys = [mid]
    // The two carriageways are 10 m wide; the map only knows their class.
    const ids = new Set()
    for (let i = -10; i <= -8; i++) for (let j = -6; j <= 2; j++)
      for (const r of chunk(i, j)?.roads ?? []) {
        if (r.kind !== 'primary') continue
        const far = Array.from({ length: r.points.length / 2 }, (_, k) => Math.min(...mid.map((m) => Math.hypot(m[0] - r.points[2 * k], m[1] - r.points[2 * k + 1]))))
        if (Math.max(...far) < 17 && Math.min(...far) > 5) ids.add(r.id)
      }
    walks.narrow = [...ids].sort()
  } else polys = lines[name].map(flat)
  let n = 0
  for (const poly of polys) {
    const pts = []
    for (let i = 1; i < poly.length; i++) {
      const [a, b] = [poly[i - 1], poly[i]], m = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1])))
      for (let k = i === 1 ? 0 : 1; k <= m; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / m, a[1] + ((b[1] - a[1]) * k) / m, Math.atan2(b[1] - a[1], b[0] - a[0])])
    }
    const open = pts.map(([x, z, dir]) => {
      const c = chunk(Math.floor(x / 250), Math.floor(z / 250))
      return !(c?.roads ?? []).some((r) => {
        if (r.kind === 'footway' || r.kind === 'service') return false
        for (let i = 2; i < r.points.length; i += 2) {
          const [a, b, u, v] = r.points.slice(i - 2, i + 2), t = Math.atan2(v - b, u - a), l = Math.hypot(u - a, v - b)
          if (l < 1 || Math.abs(Math.sin(t - dir)) < 0.5) continue
          const k = Math.max(0, Math.min(1, ((x - a) * (u - a) + (z - b) * (v - b)) / l ** 2))
          if (Math.hypot(x - a - k * (u - a), z - b - k * (v - b)) < r.width / 2 + 1.5) return true
        }
        return false
      })
    })
    for (let i = 0; i < pts.length; i += w.piece) {
      const part = pts.slice(i, i + w.piece + 1), ok = open.slice(i, i + w.piece + 1)
      if (part.length < 20) continue
      const m = part[part.length >> 1], at = [Math.round(m[0]), Math.round(m[1])], strips = [[]]
      part.forEach((p, k) => (ok[k] ? strips.at(-1).push([round(p[0] - at[0]), round(at[1] - p[1])]) : strips.push([])))
      walks[`${name}${n}`] = { name: w.name, at }
      out[`${name}${n++}`] = { at, rings: {}, points: {}, replaces: [], strips: strips.filter((q) => q.length > 6).map((q) => q.filter((_, k) => k % 4 === 0 || k === q.length - 1)) }
    }
  }
  console.log(name, n, 'pieces')
}
writeFileSync(new URL('walks.json', import.meta.url), JSON.stringify(walks) + '\n')
writeFileSync(new URL('survey.json', import.meta.url), JSON.stringify(out) + '\n')
