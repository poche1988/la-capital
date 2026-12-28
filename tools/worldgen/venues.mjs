/**
 * Restaurants, bars, cafés, ice-cream parlours and takeaways on their real walls: OpenStreetMap (ODbL), plus the city's
 * catalogue of "Bares y Bodegones Notables" by address.
 *   cache/city/poi.json: Overpass, nwr["amenity"~"restaurant|bar|pub|cafe|ice_cream|biergarten|nightclub|fast_food|fuel"] with `out tags center`
 *   node tools/worldgen/venues.mjs   → client/src/game/world/venues.json
 * Each: [name, kind, [x, z, yaw, width, …] of its fronts]; yaw looks at the street.
 */
import fs from 'node:fs'
import { findPlaces } from '../../client/src/world/streets.ts'
const CHUNKS = new URL('../../client/public/world/chunks/', import.meta.url)
const OUT = new URL('../../client/src/game/world/venues.json', import.meta.url)
const read = (u) => JSON.parse(fs.readFileSync(new URL(u, import.meta.url), 'utf8'))
const streets = read('../../client/public/world/streets.json')
const gone = new Set([...read('../../client/src/game/realWorld/landmarks.json').landmarks, ...read('../../client/src/game/world/fuel.json')].flatMap((l) => l.hide))
const KIND = { restaurant: 'r', bar: 'b', pub: 'b', biergarten: 'b', nightclub: 'b', cafe: 'c', ice_cream: 'i', fast_food: 'f' }
/** Catalogue of the Concejo Municipal, 2024 (puntobiz.com.ar), and the oldest bars (lacapital.com.ar). */
const NOTABLE = [
  ['El Riel', 'b', 'Rivadavia 2501'], ['El Resorte', 'b', 'Jujuy 2498'], ['Comedor Balcarce', 'r', 'Brown 2093'], ['Gorostarzu', 'r', 'Italia 299'], ['La Bella Nápoli', 'r', 'Tucumán 3598'],
  ['Il Piccolo Navío', 'r', 'San Luis 709'], ['El León', 'b', 'Alem 2291'], ['Bar Junior', 'b', 'Mitre 849'], ['El Cairo', 'b', 'Santa Fe 1102'], ['La Buena Medida', 'b', 'Buenos Aires 901'],
  ['Pasaporte', 'b', 'Maipú 509'], ['Augustus', 'c', 'Corrientes 902'], ['La Sede', 'b', 'Entre Ríos 599'], ['El Ancla', 'b', 'Maipú 1101'], ['La Marina', 'r', '1 de Mayo 890'], ['Bar Blanco', 'b', 'Alem 1701'],
  ['Sunderland', 'b', 'Belgrano 2010'], ['Wembley', 'r', 'Belgrano 2012'], ['Bar Las Heras', 'b', 'San Martín 5398'], ['Bar Lido', 'b', 'San Martín 3142'], ['Santa María', 'r', 'Garay 970'], ['La Cautiva', 'b', 'San Nicolás 2256'],
  ['El Rosarino', 'b', 'San Nicolás 206'], ['Bar Antártida', 'b', 'Eva Perón 7902'], ['Rugantino', 'r', 'Avellaneda 898'], ['Vía Appia', 'r', 'Pellegrini 961'], ['Viejo Munich', 'b', 'Ituzaingó 709'],
]
const chunks = new Map()
const chunk = (id) => {
  if (!chunks.has(id)) {
    const f = new URL(id + '.json', CHUNKS)
    chunks.set(id, fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null)
  }
  return chunks.get(id)
}
const plain = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\b(bar|restaurante?|comedor|parrilla|el|la|restobar|resto)\b/g, '').replace(/[^a-z0-9]/g, '')
const inRing = (r, x, z) => {
  let o = false
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) o = !o
  return o
}
const list = []
for (const [name, kind, address] of NOTABLE) {
  const p = findPlaces(streets, address)[0]
  if (p) list.push({ name, kind, x: p.x, z: p.z, known: true })
  else console.log('no address', name, address)
}
const osm = read('./cache/city/poi.json').elements.filter((e) => e.tags?.name && KIND[e.tags.amenity])
for (const e of osm) {
  const c = e.center ?? e
  const [x, z] = [(c.lon + 60.630465) * 93491, -(c.lat + 32.947713) * 110908]
  const twin = list.find((l) => plain(l.name) === plain(e.tags.name) && Math.hypot(l.x - x, l.z - z) < (l.known ? 160 : 25))
  // The surveyed point is better than an address worked out from its neighbours.
  if (twin) Object.assign(twin, twin.known ? { x, z } : {})
  else list.push({ name: e.tags.name.replace(/\s+/g, ' ').trim(), kind: KIND[e.tags.amenity], x, z })
}
/** Stretches of wall already given, by wall. */
const given = new Map()
const lost = { outside: 0, nowall: 0, full: 0 }
const out = []
const HALLS = /rock ?& ?feller|mcdonald|burger king|cairo|estancia/i
for (const v of list) {
  const here = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => chunk(`${Math.floor((v.x + i * 45) / 250)}_${Math.floor((v.z + j * 45) / 250)}`))).filter((c, i, a) => c && a.indexOf(c) === i)
  if (!here.length) {
    lost.outside++
    continue
  }
  const near = (r) => r.some((q, i) => i % 2 === 0 && Math.abs(q - v.x) < 70 && Math.abs(r[i + 1] - v.z) < 70)
  const walls = here.flatMap((c) => c.buildings).filter((b) => !gone.has(b.id) && near(b.footprint) && b.kind !== 'roof')
  const roads = here.flatMap((c) => c.roads).filter((r) => !r.heights && r.kind !== 'service').flatMap((r) => Array.from({ length: r.points.length / 2 - 1 }, (_, i) => ({ s: r.points.slice(i * 2, i * 2 + 4), foot: r.kind === 'footway', half: r.width / 2 })))
  const toRoad = (x, z) => {
    let best = { d: Infinity, x: 0, z: 0, half: 0 }
    for (const { s: [ax, az, bx, bz], foot, half } of roads) {
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)))
      const [qx, qz] = [ax + (bx - ax) * t, az + (bz - az) * t]
      const d = Math.hypot(qx - x, qz - z) - half + (foot ? 5 : 0)
      if (d < best.d) best = { d, x: qx, z: qz, half }
    }
    return best
  }
  const edges = []
  for (const b of walls) {
    const f = b.footprint
    let turn = 0
    for (let i = 0; i < f.length; i += 2) turn += f[i] * f[(i + 3) % f.length] - f[(i + 2) % f.length] * f[i + 1]
    for (let i = 0; i < f.length; i += 2) {
      const [ax, az, bx, bz] = [f[i], f[i + 1], f[(i + 2) % f.length], f[(i + 3) % f.length]]
      const l = Math.hypot(bx - ax, bz - az)
      if (l < 3) continue
      const [ux, uz] = [(bx - ax) / l, (bz - az) / l]
      const [nx, nz] = turn > 0 ? [uz, -ux] : [-uz, ux]
      const t = Math.max(0, Math.min(l, (v.x - ax) * ux + (v.z - az) * uz))
      const [px, pz] = [ax + ux * t, az + uz * t]
      const d = Math.hypot(px - v.x, pz - v.z)
      if (d > 24) continue
      const inner = Math.max(1.5, Math.min(l - 1.5, t))
      const [mx, mz] = [ax + ux * inner, az + uz * inner]
      const s = toRoad(mx, mz)
      // It has to look at a street, with nothing in between.
      if (s.d > 13 || (s.x - mx) * nx + (s.z - mz) * nz < 0.55 * Math.hypot(s.x - mx, s.z - mz)) continue
      if ([0.6, 1.6, 3].some((k) => walls.some((o) => o !== b && inRing(o.footprint, mx + nx * k, mz + nz * k)))) continue
      edges.push({ key: `${b.id}:${i}`, b, d: d + s.d * 0.3, l, t, ax, az, ux, uz, nx, nz, h: b.height })
    }
  }
  edges.sort((a, b) => a.d - b.d)
  if (!edges.length) {
    lost.nowall++
    continue
  }
  const want = HALLS.test(v.name) ? 16 : v.known ? 10 : { r: 9, b: 8, c: 7, i: 5.5, f: 5.5 }[v.kind]
  const fronts = []
  const take = (e, wide) => {
    const taken = given.get(e.key) ?? []
    // The free stretch closest to its door.
    let best = null
    for (const w of [wide, wide * 0.7, wide * 0.5, 3]) {
      if (best || w > wide) break
      const size = Math.min(w, e.l - 0.3)
      if (size < 2.8) break
      for (let c = size / 2; c <= e.l - size / 2 + 1e-6; c += 0.5) if (taken.every(([a, b]) => c + size / 2 <= a || c - size / 2 >= b) && (!best || Math.abs(c - e.t) < Math.abs(best.c - e.t))) best = { c, size }
    }
    if (!best) return false
    given.set(e.key, [...taken, [best.c - best.size / 2 - 0.2, best.c + best.size / 2 + 0.2]])
    const [x, z] = [e.ax + e.ux * best.c, e.az + e.uz * best.c]
    // Metres of pavement in front of it, for the tables.
    fronts.push([Math.round(x * 100) / 100, Math.round(z * 100) / 100, Math.round(Math.atan2(e.nx, e.nz) * 1000) / 1000, Math.round(best.size * 10) / 10, Math.round(Math.max(0, toRoad(x, z).d) * 10) / 10, Math.round(Math.min(9, e.h) * 10) / 10])
    return true
  }
  const first = edges.slice(0, 3).find((e) => e.d < edges[0].d + 6 && take(e, want))
  if (!first) {
    lost.full++
    continue
  }
  // Round the corner.
  const round = edges.find((e) => e.b === first.b && e !== first && Math.abs(e.nx * first.nx + e.nz * first.nz) < 0.5 && e.d < first.d + 7)
  if (round && v.kind !== 'i') take(round, want * 0.8)
  out.push([v.name, v.kind, ...fronts])
}
fs.writeFileSync(OUT, '[\n' + out.map((o) => JSON.stringify(o)).join(',\n') + '\n]\n')
console.log(list.length, 'places,', out.length, 'fronts', lost, 'corners', out.filter((o) => o.length > 3).length)
console.log(NOTABLE.filter(([n]) => !out.some((o) => o[0] === n)).map((n) => n[0]).join(', ') || 'every notable bar has its wall')
console.log(out.filter((o) => /rock|cairo|blanco$|rosarino|chinch|chicharra|bon sc/i.test(o[0])).map((o) => JSON.stringify(o)).join('\n'))
