/**
 * Places for the workshops and the stunt ramps (docs/GAMEPLAY.md), picked from the generated sectors:
 *   node tools/worldgen/spots.mjs   → client/src/game/world/spots.json
 * Workshops go at the end of a hidden alley near each wanted corner of the city. Ramps need a straight, flat and empty strip.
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
// Workshops hide at the end of a dead-end alley, well inside the block and never in a park, on a landmark or in a settlement.
const read = (f) => JSON.parse(fs.readFileSync(new URL('../../client/src/game/realWorld/' + f, import.meta.url), 'utf8'))
const grounds = [...read('landmarks.json').landmarks.flatMap((l) => [...l.clear, ...(l.floors ?? [])]), ...read('barrios.json').villas.map((v) => v.ring)]
const STREETS = new Set(['primary', 'secondary', 'residential'])
/** Half width and depth of the shed, how far from any street its door has to be, and the straight alley before it. */
const [HALF, DEEP, HIDDEN, LANE] = [3.6, 7.6, 24, 9]
const corners = [['Parque', -3300, 1500], ['Arroyito', -4300, -3300], ['Centro', -900, 700], ['Echesortu', -3900, -300], ['Fisherton', -8000, -2400], ['Tablada', 300, 3900], ['Saladillo', 900, 6300], ['Alberdi', -4300, -6200], ['Las Delicias', -2200, 6200], ['Godoy', -7000, 2000]]
const workshops = []
for (const [name, x, z] of corners) {
  let best = null
  for (const c of near(x, z, 6))
    for (const r of c.roads) {
      if (r.kind !== 'service' || r.width < 2.5) continue
      const n = r.points.length
      for (const [px, pz, qx, qz] of [[r.points[n - 2], r.points[n - 1], r.points[n - 4], r.points[n - 3]], r.points.slice(0, 4)]) {
        const d = Math.hypot(px - x, pz - z)
        const l = Math.hypot(px - qx, pz - qz)
        if (l < LANE || d > 2200 || (best && d >= best.d) || workshops.some((w) => Math.hypot(w.x - px, w.z - pz) < 500)) continue
        const [dx, dz] = [(px - qx) / l, (pz - qz) / l]
        const around = near(px, pz)
        const streets = around.flatMap((k) => k.roads)
        // Dead end: nothing else gets here.
        const far = (q, m) => { for (let i = 0; i + 3 < q.points.length; i += 2) if (segment(px, pz, ...q.points.slice(i, i + 4)) < m) return false; return true }
        if (!streets.every((q) => q.id === r.id || (STREETS.has(q.kind) ? far(q, HIDDEN + q.width / 2) : far(q, 4)))) continue
        const solids = around.flatMap((k) => k.buildings)
        const wet = around.flatMap((k) => k.areas).filter((q) => q.kind !== 'grass')
        const lawn = around.flatMap((k) => k.areas).some((q) => inRing(q.ring, px, pz))
        if (lawn) continue
        let ok = true
        for (let t = -LANE; ok && t <= DEEP; t += 0.8)
          for (let u = -HALF; ok && u <= HALF; u += 0.8) {
            // The lane before the door only has to let a car through.
            if (t < 0 && Math.abs(u) > 1.7) continue
            const [a, b] = [px + dx * t - dz * u, pz + dz * t + dx * u]
            if (solids.some((q) => Math.abs(q.footprint[0] - a) < 90 && Math.abs(q.footprint[1] - b) < 90 && inRing(q.footprint, a, b)) || wet.some((q) => inRing(q.ring, a, b)) || grounds.some((g) => Math.abs(g[0] - a) < 700 && Math.abs(g[1] - b) < 700 && inRing(g, a, b)) || Math.abs(height(a, b) - height(px, pz)) > 1) ok = false
            else if (around.flatMap((k) => k.trees).some((q) => t < 0 && Math.hypot(q.x - a, q.z - b) < 1)) ok = false
          }
        // Houses on most sides, so that it does not show from the street.
        let shut = 0
        for (let k = 0; ok && k < 12; k++) for (let m = 6; m < 34; m += 2) if (solids.some((q) => Math.abs(q.footprint[0] - px) < 90 && Math.abs(q.footprint[1] - pz) < 90 && inRing(q.footprint, px + Math.sin((k * Math.PI) / 6) * m, pz + Math.cos((k * Math.PI) / 6) * m))) { shut++; break }
        if (!ok || shut < 7) continue
        // x, z: middle of the door; yaw: the way a car drives in.
        best = { d, x: px, z: pz, yaw: Math.atan2(dx, dz) }
      }
    }
  if (best) workshops.push({ name, x: +best.x.toFixed(1), z: +best.z.toFixed(1), yaw: +best.yaw.toFixed(3) })
  console.log(name, best ? Math.round(best.d) + ' m off' : 'NONE')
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
