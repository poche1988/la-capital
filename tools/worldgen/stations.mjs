/**
 * The docks of Rosario's public bicycles, where they really are (OpenStreetMap, amenity=bicycle_rental):
 *   curl --data-urlencode 'data=[out:json];node["amenity"="bicycle_rental"](-33.05,-60.80,-32.82,-60.58);out;' https://overpass-api.de/api/interpreter -o tools/worldgen/cache/bikes.json
 *   node tools/worldgen/stations.mjs   → client/src/game/world/stations.json  ([x, z, yaw], metres from the Monumento)
 * Each one is moved to the kerb of the nearest street: onto the pavement if there is room, else into the parking lane.
 */
import fs from 'node:fs'

const CHUNKS = new URL('../../client/public/world/chunks/', import.meta.url)
const OUT = new URL('../../client/src/game/world/stations.json', import.meta.url)
const { elements } = JSON.parse(fs.readFileSync(new URL('./cache/bikes.json', import.meta.url), 'utf8'))
const chunks = new Map()
const chunk = (id) => {
  if (!chunks.has(id)) {
    const f = new URL(id + '.json', CHUNKS)
    chunks.set(id, fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null)
  }
  return chunks.get(id)
}
const near = (x, z) => {
  const [cx, cz] = [Math.floor(x / 250), Math.floor(z / 250)]
  return [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => chunk(`${cx + i}_${cz + j}`))).filter(Boolean)
}
const inRing = (r, x, z) => {
  let o = false
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) o = !o
  return o
}
const STREETS = new Set(['primary', 'secondary', 'residential'])
/** Half the length of a dock, and how far its middle is from the kerb. */
const [HALF, IN] = [4, 1.35]
const out = []
let outside = 0
for (const e of elements) {
  const [lon, lat] = [e.lon ?? e.center.lon, e.lat ?? e.center.lat]
  const [x, z] = [(lon + 60.630465) * 93491, -(lat + 32.947713) * 110908]
  const here = near(x, z)
  let best = null
  for (const r of here.flatMap((c) => c.roads)) {
    if (!STREETS.has(r.kind) || r.heights) continue
    for (let i = 0; i + 3 < r.points.length; i += 2) {
      const [ax, az, bx, bz] = r.points.slice(i, i + 4)
      const l = Math.hypot(bx - ax, bz - az)
      if (l < 4) continue
      // Clear of the corner.
      const room = Math.min(l / 2, HALF + 5)
      const t = Math.max(room, Math.min(l - room, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l))
      const [px, pz] = [ax + ((bx - ax) * t) / l, az + ((bz - az) * t) / l]
      const d = Math.hypot(px - x, pz - z)
      if (!best || d < best.d) best = { d, px, pz, ux: (bx - ax) / l, uz: (bz - az) / l, half: r.width / 2 }
    }
  }
  if (!best || best.d > 60) {
    outside++
    continue
  }
  // On the side of the street the station is on.
  const side = Math.sign((x - best.px) * best.uz - (z - best.pz) * best.ux) || 1
  const [nx, nz] = [best.uz * side, -best.ux * side]
  const walls = here.flatMap((c) => c.buildings)
  const place = (off) => ({ x: best.px + nx * off, z: best.pz + nz * off })
  const free = ({ x: cx, z: cz }) => [-HALF, -HALF / 2, 0, HALF / 2, HALF].every((k) => [-0.9, 0.9].every((w) => !walls.some((b) => inRing(b.ring ?? b.points ?? b.footprint, cx + best.ux * k + nx * w, cz + best.uz * k + nz * w))))
  const pavement = place(best.half + IN)
  const at = free(pavement) ? pavement : place(best.half - 1)
  // yaw: +z of the dock (the rear wheels) towards the street.
  out.push([Math.round(at.x * 10) / 10, Math.round(at.z * 10) / 10, Math.round(Math.atan2(-nx, -nz) * 1000) / 1000])
}
fs.writeFileSync(OUT, JSON.stringify(out) + '\n')
console.log(`${out.length} docks, ${outside} outside the map`)
