/**
 * Neighbourhoods of the city (docs/BARRIOS.md):
 *   node tools/worldgen/barrios.mjs   → client/src/game/realWorld/barrios.json
 * Inputs, in tools/worldgen/cache/barrios (not in the repo):
 *   ros.json  informal settlements inside the city, from the national register RENABAP: outline and number of homes
 *   f.json    OpenStreetMap (Overpass): place names and the housing estates known as Fonavi
 */
import fs from 'node:fs'
const at = (f) => JSON.parse(fs.readFileSync(new URL(`cache/barrios/${f}`, import.meta.url), 'utf8'))
const X = (lon) => Math.round((lon + 60.630465) * 93491), Z = (lat) => Math.round(-(lat + 32.947713) * 110908)
const { boundary } = JSON.parse(fs.readFileSync(new URL('../../client/public/world/index.json', import.meta.url), 'utf8'))
const inRing = (r, x, z) => {
  let o = false
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) o = !o
  return o
}
/** On an island across the river, and an area rebuilt since the register. */
const LEFT_OUT = /espinillo|refiner/i
const title = (s) => s.trim().toLowerCase().replace(/(^|[\s(])([a-záéíóúñ])/g, (_, a, b) => a + b.toUpperCase()).replace(/ (De|Del|La|Las|Los|Y|El) (?=\S)/g, (m) => m.toLowerCase())
const villas = at('ros.json').filter((v) => !LEFT_OUT.test(v.p.nombre_barrio)).map((v) => ({ name: title(v.p.nombre_barrio), homes: Number(v.p.cantidad_viviendas_aproximadas) || Math.round(v.a / 90), ring: v.r.map(Math.round) }))

// A settlement in several pieces is registered once: its homes go by area.
const size = (r) => Math.abs(r.reduce((s, v, i) => s + (i % 2 ? 0 : v * r[(i + 3) % r.length] - r[(i + 2) % r.length] * r[i + 1]), 0)) / 2
const whole = new Map()
for (const v of villas) whole.set(v.name, (whole.get(v.name) ?? 0) + size(v.ring))
for (const v of villas) v.homes = Math.max(1, Math.round((v.homes * size(v.ring)) / whole.get(v.name)))

const osm = at('f.json').elements
const box = (b) => [X(b.minlon), Z(b.maxlat), X(b.maxlon), Z(b.minlat)]
const around = (x, z, r) => [x - r, z - r, x + r, z + r]
const estates = osm.filter((e) => e.type === 'relation' && /^Fonavi/.test(e.tags?.name ?? '')).map((e) => ({ name: e.tags.name, box: box(e.bounds) }))
const blocks = osm.filter((e) => /^Monoblock/.test(e.tags?.name ?? '')).map((e) => box(e.bounds))
estates.push(
  { name: 'Barrio Rucci', box: [Math.min(...blocks.map((b) => b[0])) - 20, Math.min(...blocks.map((b) => b[1])) - 20, Math.max(...blocks.map((b) => b[2])) + 20, Math.max(...blocks.map((b) => b[3])) + 20] },
  { name: 'Fonavi Grandoli', box: around(251, 4996, 260) },
  { name: 'Fonavi Latinoamérica', box: around(-3294, 2116, 210) },
  { name: 'Fonavi Supercemento', box: around(-9131, -3200, 230) },
  { name: 'Fonavi 7 de Septiembre', box: around(-9482, -3994, 260) },
)
const fonavis = estates.filter((e) => inRing(boundary, (e.box[0] + e.box[2]) / 2, (e.box[1] + e.box[3]) / 2))
const PLACES = new Set(['suburb', 'neighbourhood', 'quarter'])
const names = osm.filter((e) => e.lat && PLACES.has(e.tags?.place) && e.tags.name).map((e) => [e.tags.name, X(e.lon), Z(e.lat)]).filter(([, x, z]) => inRing(boundary, x, z))
fs.writeFileSync(new URL('../../client/src/game/realWorld/barrios.json', import.meta.url), JSON.stringify({ villas, fonavis, names }) + '\n')
console.log(villas.length, 'villas', villas.reduce((s, v) => s + v.homes, 0), 'homes;', fonavis.map((f) => f.name).join(', '), ';', names.length, 'names')
console.log(villas.map((v) => `${v.name} ${v.homes}`).join(' | '))
