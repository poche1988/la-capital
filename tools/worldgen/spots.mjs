/**
 * Places for the workshops and the stunt ramps (docs/GAMEPLAY.md), picked from the generated sectors:
 *   node tools/worldgen/spots.mjs   → client/src/game/world/spots.json
 * Workshops go on a quiet street near each wanted corner of the city. Ramps need a straight, flat and empty strip.
 */
import fs from 'node:fs'

const CHUNKS = new URL('../../client/public/world/chunks/', import.meta.url)
const RELIEF = new URL('../../client/public/relief/relief.bin', import.meta.url)
const OUT = new URL('../../client/src/game/world/spots.json', import.meta.url)
const chunks = new Map(fs.readdirSync(CHUNKS).map((f) => [f.replace('.json', ''), JSON.parse(fs.readFileSync(new URL(f, CHUNKS), 'utf8'))]))
const near = (x, z, r = 1) => {
  const [cx, cz] = [Math.floor(x / 250), Math.floor(z / 250)]
  const out = []
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const c = chunks.get(`${cx + i}_${cz + j}`); if (c) out.push(c) }
  return out
}
// The coarse grid of the relief is enough to tell flat ground.
const b = fs.readFileSync(RELIEF)
const [rx, rz, nx, nz] = [4, 8, 12, 16].map((o) => b.readInt32LE(o))
const height = (x, z) => {
  const [i, j] = [Math.max(0, Math.min(nx * 10, Math.round(x / 25 - rx * 10))), Math.max(0, Math.min(nz * 10, Math.round(z / 25 - rz * 10)))]
  return b.readInt16LE(32 + 2 * (j * (nx * 10 + 1) + i)) / 100
}
const inRing = (r, x, z) => {
  let o = false
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) o = !o
  return o
}
const segment = (px, pz, ax, az, bx, bz) => {
  const [dx, dz] = [bx - ax, bz - az]
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(ax + dx * t - px, az + dz * t - pz)
}

const { index } = { index: JSON.parse(fs.readFileSync(new URL('../index.json', CHUNKS), 'utf8')) }
const home = index.stadiums.find((s) => s.id === 'w462624889') ?? index.stadiums[0]
const corners = [['Parque', home.x + 60, home.z + 260], ['Arroyito', ...(() => { const s = index.stadiums.find((q) => /Gigante|Rosario Central/.test(q.name)) ?? home; return [s.x - 250, s.z + 150] })()], ['Centro', -150, 700], ['Echesortu', -3900, -300], ['Fisherton', -8200, -2600], ['Tablada', 300, 3900], ['Saladillo', 900, 6500], ['Alberdi', -1800, -6200], ['Las Delicias', -2200, 6200]]
const workshops = []
for (const [name, x, z] of corners) {
  let best = null
  for (const c of near(x, z, 4))
    for (const r of c.roads) {
      if (!['residential', 'tertiary', 'unclassified', 'living_street'].includes(r.kind)) continue
      for (let i = 0; i + 3 < r.points.length; i += 2) {
        const [ax, az, bx, bz] = r.points.slice(i, i + 4)
        const l = Math.hypot(bx - ax, bz - az)
        if (l < 60) continue
        const [mx, mz] = [(ax + bx) / 2, (az + bz) / 2]
        const d = Math.hypot(mx - x, mz - z)
        if (!best || d < best.d) best = { d, x: mx, z: mz, yaw: Math.atan2(bx - ax, bz - az), width: r.width }
      }
    }
  if (best) {
    const k = best.width / 2 - 1.6
    workshops.push({ name, x: +(best.x - Math.cos(best.yaw) * k).toFixed(1), z: +(best.z + Math.sin(best.yaw) * k).toFixed(1), yaw: +best.yaw.toFixed(3) })
  }
}

const [RUN, FLY, WIDE] = [75, 75, 5]
const found = []
for (const c of chunks.values())
  for (const a of c.areas) {
    if (a.kind !== 'grass') continue
    const xs = a.ring.filter((_, i) => i % 2 === 0), zs = a.ring.filter((_, i) => i % 2)
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
    if (Math.max(x1 - x0, z1 - z0) < 60) continue
    for (let x = x0 + 10; x < x1; x += 30)
      for (let z = z0 + 10; z < z1; z += 30) {
        if (!inRing(a.ring, x, z)) continue
        const around = near(x, z)
        const trees = around.flatMap((k) => k.trees).filter((t) => Math.hypot(t.x - x, t.z - z) < 90)
        const walls = around.flatMap((k) => k.buildings).filter((q) => Math.abs(q.footprint[0] - x) < 170 && Math.abs(q.footprint[1] - z) < 170)
        const wet = around.flatMap((k) => k.areas).filter((q) => q.kind !== 'grass')
        // No kerbs, street trees or traffic on the way: every street stays clear of the strip.
        const streets = []
        for (const k of around)
          for (const q of k.roads) {
            if (q.kind === 'footway') continue
            for (let i = 0; i + 3 < q.points.length; i += 2) if (segment(x, z, ...q.points.slice(i, i + 4)) < 100) streets.push([...q.points.slice(i, i + 4), q.width / 2 + 6])
          }
        for (let h = 0; h < 16; h++) {
          const yaw = (h * Math.PI) / 8
          const [s, k] = [Math.sin(yaw), Math.cos(yaw)]
          const [ax, az, bx, bz] = [x - s * RUN, z - k * RUN, x + s * FLY, z + k * FLY]
          if (trees.some((t) => segment(t.x, t.z, ax, az, bx, bz) < WIDE)) continue
          let ok = true
          const base = height(x, z)
          for (let d = -RUN; ok && d <= FLY; d += 5)
            for (const w of [-WIDE, 0, WIDE]) {
              const [px, pz] = [x + s * d + k * w, z + k * d - s * w]
              if (Math.abs(height(px, pz) - base) > 1.2 || streets.some((q) => segment(px, pz, q[0], q[1], q[2], q[3]) < q[4]) || walls.some((q) => inRing(q.footprint, px, pz)) || wet.some((q) => inRing(q.ring, px, pz))) { ok = false; break }
            }
          if (!ok) continue
          found.push({ x, z, yaw, d: Math.hypot(x - home.x, z - home.z) })
          break
        }
      }
  }
found.sort((p, q) => p.d - q.d)
const ramps = []
for (const f of found) if (ramps.length < 12 && ramps.every((r) => Math.hypot(r.x - f.x, r.z - f.z) > 1100)) ramps.push({ x: +f.x.toFixed(1), z: +f.z.toFixed(1), yaw: +f.yaw.toFixed(4) })
fs.writeFileSync(OUT, JSON.stringify({ workshops, ramps }, null, 1) + '\n')
console.log(found.length, 'strips;', JSON.stringify({ workshops, ramps }))
