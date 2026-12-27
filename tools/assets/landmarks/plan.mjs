/** Joins the survey and the built models into client/src/game/realWorld/landmarks.json. node plan.mjs */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { LANDMARKS, WIDTHS } from './places.mjs'

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)))
const [survey, models] = [read('survey.json'), read('models.json')]
const { narrow, ...walks } = read('walks.json')
const SPECIES = { tipa: 0, platano: 1, jacaranda: 2, alamo: 3, palm: 4, bush: 5 }
const r1 = (v) => Math.round(v * 10) / 10
const out = []

// Streets and buildings of the generated city, so that no landmark tree ends up on asphalt or inside a wall.
const world = new URL('../../../client/public/world/chunks/', import.meta.url)
const [streets, blocks] = [new Map(), new Map()]
for (const f of readdirSync(world)) {
  const c = JSON.parse(readFileSync(new URL(f, world)))
  for (const r of c.roads ?? []) if (!['footway', 'service', 'cycleway', 'path'].includes(r.kind)) streets.set(r.id, { p: r.points, w: (narrow.includes(r.id) ? 10 : (WIDTHS[r.id] ?? r.width)) / 2 })
  for (const b of c.buildings ?? []) blocks.set(b.id, b.footprint)
}
// Both by 40 m cell, with a 9 m margin.
const CELL = 40
const gridOf = (entries) => {
  const g = new Map()
  for (const [points, item] of entries) {
    const b = [Infinity, Infinity, -Infinity, -Infinity]
    for (let i = 0; i < points.length; i += 2) { b[0] = Math.min(b[0], points[i]); b[1] = Math.min(b[1], points[i + 1]); b[2] = Math.max(b[2], points[i]); b[3] = Math.max(b[3], points[i + 1]) }
    for (let i = Math.floor((b[0] - 9) / CELL); i <= Math.floor((b[2] + 9) / CELL); i++)
      for (let j = Math.floor((b[1] - 9) / CELL); j <= Math.floor((b[3] + 9) / CELL); j++) {
        const k = `${i}_${j}`
        if (g.has(k)) g.get(k).push(item)
        else g.set(k, [item])
      }
  }
  return (x, z) => g.get(`${Math.floor(x / CELL)}_${Math.floor(z / CELL)}`) ?? []
}
const segments = []
for (const { p, w } of streets.values()) for (let i = 0; i + 3 < p.length; i += 2) segments.push([p.slice(i, i + 4), { p: p.slice(i, i + 4), w }])
const streetsNear = gridOf(segments)
const blocksNear = gridOf([...blocks].map(([id, r]) => [r, { id, r }]))
/** Nearest point of the asphalt's axis: [depth inside the kerb line, away x, away z]. */
function onStreet(x, z) {
  let best = [0, 0, 0]
  for (const { p, w } of streetsNear(x, z)) {
    const [ax, az, dx, dz] = [p[0], p[1], p[2] - p[0], p[3] - p[1]]
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
    const [ox, oz] = [x - ax - dx * t, z - az - dz * t]
    const d = Math.hypot(ox, oz)
    if (w + 0.7 - d > best[0]) best = [w + 0.7 - d, ox / (d || 1), oz / (d || 1)]
  }
  return best
}
const within = (r, x, z) => {
  let odd = false
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) odd = !odd
  return odd
}
/** Moves a tree off the street by up to 4.5 m; null when it does not fit. */
function fit(x, z, hide) {
  for (let k = 0; k < 4; k++) {
    const [d, ox, oz] = onStreet(x, z)
    if (d === 0) return blocksNear(x, z).some(({ id, r }) => !hide.includes(id) && within(r, x, z)) ? null : [x, z]
    if (d > 4.5) return null
    x += ox * (d + 0.05); z += oz * (d + 0.05)
  }
  return null
}
let dropped = 0
for (const [id, place] of Object.entries({ ...LANDMARKS, ...walks })) {
  const m = models[id]
  if (!m || !existsSync(new URL(`../../../client/public/landmarks/${id}.glb`, import.meta.url))) { console.log('not built:', id); continue }
  const [x, z] = place.at
  const hide = [...new Set([...(survey[id]?.replaces ?? []), ...(place.own ?? [])])].sort()
  const trees = m.trees.flatMap(([a, b, s, h]) => {
    const at = fit(a + x, b + z, hide)
    if (!at) dropped++
    return at ? [r1(at[0]), r1(at[1]), SPECIES[s], h] : []
  })
  out.push({
    id, name: place.name ?? id, x, z, radius: Math.ceil(m.radius),
    hide,
    ...(m.floors?.length ? { floors: m.floors.map((ring) => ring.flatMap(([a, b]) => [r1(a + x), r1(b + z)])) } : {}),
    clear: m.clear.map((ring) => ring.flatMap(([a, b]) => [r1(a + x), r1(b + z)])),
    trees,
  })
}
writeFileSync(new URL('../../../client/src/game/realWorld/landmarks.json', import.meta.url), '{"narrow":' + JSON.stringify(narrow) + ',\n"widths":' + JSON.stringify(WIDTHS) + ',\n"landmarks":[\n' + out.map((l) => JSON.stringify(l)).join(',\n') + '\n]}\n')
console.log(out.length, 'landmarks,', out.reduce((n, l) => n + l.trees.length / 4, 0), 'trees,', dropped, 'left out')
