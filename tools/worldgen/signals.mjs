/**
 * The traffic lights of Rosario, on their real corners: "Esquinas semaforizadas", Municipalidad de Rosario,
 * datosabiertos.rosario.gob.ar, ODC-By.
 *   curl -L -o tools/worldgen/cache/city/sem.csv https://datosabiertos.rosario.gob.ar/dataset/5d891b89-3c7b-486a-9253-0428cef40265/resource/9fa2797e-861e-5779-98a1-7567284d3b1f/download/esquinas_semaforizas_json.csv
 *   node tools/worldgen/signals.mjs   → client/src/game/world/signals.json
 * Each corner: [x, z, …stop lines], a stop line being x, z, heading of the traffic that stops there (degrees), width of the
 * roadway in decimetres, and 0 or 1: which of the two turns is theirs. Metres from the Monumento.
 */
import fs from 'node:fs'
import { buildGraph, middle } from '../../client/src/game/vehicle/roadGraph.ts'
const D = new URL('../../client/public/world/chunks/', import.meta.url)
const roads = fs.readdirSync(D).flatMap((f) => JSON.parse(fs.readFileSync(new URL(f, D), 'utf8')).roads)
const g = buildGraph(roads)
/** Arrivals and size of every crossing. */
const nodes = g.exits.map(() => ({ x: 0, z: 0, into: [], all: [] }))
for (const s of g.streets) {
  if (s.ys?.some((y) => y > 1)) continue
  Object.assign(nodes[s.from], { x: s.xs[0], z: s.zs[0] })
  Object.assign(nodes[s.to], { x: s.xs.at(-1), z: s.zs.at(-1) })
  nodes[s.from].all.push(s)
  nodes[s.to].all.push(s)
  if (s.oneWay !== -1) nodes[s.to].into.push({ s, dir: 1 })
  if (s.oneWay !== 1) nodes[s.from].into.push({ s, dir: -1 })
}
const csv = fs.readFileSync(new URL('cache/city/sem.csv', import.meta.url), 'utf8').split('\n').slice(1).filter((l) => /^\d+,Sem/.test(l))
const corners = csv.map((l) => {
  const [lon, lat] = /\[ (-[\d.]+), (-[\d.]+) \]/.exec(l).slice(1).map(Number)
  return [(lon + 60.630465) * 93491, -(lat + 32.947713) * 110908]
})
/** The two halves of an avenue cross the other street some metres apart, and share the lights. */
const REACH = 20
const out = []
const taken = new Set()
let lost = 0
for (const [x, z] of corners) {
  const near = nodes.map((n, i) => ({ n, i, d: Math.hypot(n.x - x, n.z - z) })).filter(({ n, i, d }) => n.all.length > 2 && d < REACH && !taken.has(i))
  if (!near.length) {
    lost++
    continue
  }
  const here = new Set(near.map((q) => q.i))
  here.forEach((i) => taken.add(i))
  const lines = []
  for (const { n } of near) {
    for (const { s, dir } of n.into) {
      // The short piece between two halves has its light before the first one.
      if (here.has(s.from) && here.has(s.to)) continue
      if (s.length < 9) continue
      const yaw = middle(s, dir, s.length - Math.min(8, s.length / 2)).yaw
      const across = Math.max(6, ...n.all.filter((o) => o !== s && Math.abs(Math.sin(middle(o, 1, Math.min(6, o.length / 2)).yaw - yaw)) > 0.5).map((o) => o.width))
      const back = Math.min(s.length * 0.45, across / 2 + 3.2)
      const p = middle(s, dir, s.length - back)
      lines.push({ x: p.x, z: p.z, yaw, w: s.width, rank: s.rank })
    }
  }
  if (lines.length < 2) {
    lost++
    continue
  }
  const main = lines.reduce((a, b) => (b.rank * 100 + b.w > a.rank * 100 + a.w ? b : a)).yaw
  out.push([Math.round(x), Math.round(z), ...lines.flatMap((l) => [Math.round(l.x * 10) / 10, Math.round(l.z * 10) / 10, Math.round((l.yaw * 180) / Math.PI), Math.round(l.w * 10), Math.abs(Math.sin(l.yaw - main)) > 0.6 ? 1 : 0])])
}
const text = '[\n' + out.map((o) => JSON.stringify(o)).join(',\n') + '\n]\n'
fs.writeFileSync(new URL('../../client/src/game/world/signals.json', import.meta.url), text)
const hist = {}
for (const o of out) hist[(o.length - 2) / 5] = (hist[(o.length - 2) / 5] ?? 0) + 1
console.log(corners.length, 'corners,', out.length, 'placed,', lost, 'not on the map;', text.length, 'bytes; lines per corner', hist, 'one turn only', out.filter((o) => new Set(o.filter((_, i) => i > 1 && (i - 2) % 5 === 4)).size < 2).length)
