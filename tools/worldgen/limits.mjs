/**
 * Where each neighbourhood begins and ends (docs/BARRIOS.md): the city's own layer of popular names, "Identidades barriales",
 * and its official neighbourhoods where that one has a gap. Municipalidad de Rosario, datosabiertos.rosario.gob.ar, ODC-By.
 *   B=https://datosabiertos.rosario.gob.ar/dataset
 *   curl -L -o tools/worldgen/cache/city/ident.csv    $B/8206a97c-f61f-423e-a060-27f0344b88ec/resource/77dc6aca-a8aa-556c-af50-1c718fd70c66/download/identidades_barriales_json.csv
 *   curl -L -o tools/worldgen/cache/city/barrios.csv  $B/568be879-5cdc-497f-a292-b05b482e4517/resource/e2394e57-3881-5d0d-8a6f-a480b19d08d2/download/barrios_json.csv
 *   node tools/worldgen/limits.mjs   → client/src/game/realWorld/limits.json  ([name, [x, z, …]], metres from the Monumento)
 */
import fs from 'node:fs'
const read = (f) =>
  fs.readFileSync(new URL(`cache/city/${f}.csv`, import.meta.url), 'utf8').split('\n').slice(1).filter((l) => l.includes('"{')).flatMap((l) => {
    const i = l.indexOf('"{')
    const { type, coordinates } = JSON.parse(l.slice(i + 1, l.lastIndexOf('}') + 1).replace(/""/g, '"').replace(/"properties": "(?=[,}])/, '"properties": ""')).geometry
    return (type === 'Polygon' ? [coordinates] : coordinates).map((c) => ({ raw: l.slice(0, i), ring: c[0].map(([lon, lat]) => [Math.round((lon + 60.630465) * 93491), Math.round(-(lat + 32.947713) * 110908)]) }))
  })
/** Names as people say them. */
const SAID = {
  'Pichincha / Alberto Olmedo': 'Pichincha', 'Ntra. Sra. de Lourdes': 'Nuestra Señora de Lourdes', 'Tablada / Gral. San Martín': 'La Tablada', 'Lisandro de la Torre, Arroyito': 'Arroyito',
  Travesia: 'La Travesía', 'Roque Saenz Peña': 'Roque Sáenz Peña', 'Roberto Fontanarosa': 'Roberto Fontanarrosa', 'De La Carne': 'Barrio de la Carne', 'Fisherton R': 'Fisherton', Banana: 'Villa Banana', Toba: 'Barrio Toba',
  Parque: 'Barrio Parque', Industrial: 'Barrio Industrial', Jardín: 'Barrio Jardín', Quinta: 'La Quinta', Roca: 'Barrio Roca', Moreno: 'Barrio Moreno', Libertad: 'Barrio Libertad', Hipotecario: 'Barrio Hipotecario', Plata: 'Barrio Plata', ATE: 'Barrio ATE', Larrea: 'Barrio Larrea', Unión: 'Barrio Unión',
}
/** Douglas–Peucker: 5 m is less than the width of the street the limit runs along. */
const thin = (p, tol = 5) => {
  if (p.length < 3) return p
  const [a, b] = [p[0], p.at(-1)]
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
  const l = Math.hypot(dx, dz)
  let [at, far] = [0, tol]
  p.forEach((q, i) => {
    const d = l ? Math.abs((q[0] - a[0]) * dz - (q[1] - a[1]) * dx) / l : Math.hypot(q[0] - a[0], q[1] - a[1])
    if (d > far) [at, far] = [i, d]
  })
  return at ? [...thin(p.slice(0, at + 1), tol).slice(0, -1), ...thin(p.slice(at), tol)] : [a, b]
}
const simple = (r) => {
  const half = r.length >> 1
  return [...thin(r.slice(0, half + 1)).slice(0, -1), ...thin(r.slice(half)).slice(0, -1)].flat()
}
const known = read('ident').map(({ raw, ring }) => {
  const n = raw.replace(/["]|,\s*$/g, '').trim().replace(/,\s*$/, '')
  return [SAID[n] ?? n, simple(ring)]
})
/** The official ones come in capitals and without accents: the popular spelling if there is one. */
const bare = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^(barrio|villa|general) /, '')
const ACCENTS = { 'Jose Ignacio Rucci': 'Rucci', 'La Ceramica y Cuyo': 'La Cerámica', 'Del Abasto': 'Abasto', 'Alberto Olmedo': 'Pichincha', 'Lisandro de La Torre': 'Arroyito', 'Matheu': 'Domingo Matheu', 'Republica del Saladillo': 'Saladillo', 'Ludueña Sur y Norte': 'Ludueña', 'Las Malvinas': 'Refinería', 'General Jose de San Martin': 'La Tablada', 'Larrea y Empalme Graneros': 'Empalme Graneros', 'Mercedes de San Martin': 'Mercedes de San Martín', 'Esteban Echeverria': 'Esteban Echeverría' }
const spelling = new Map(known.map(([n]) => [bare(n), n]))
const official = read('barrios').map(({ raw, ring }) => {
  const n = raw.split(',')[1].replaceAll('"', '').trim().toLowerCase().replace(/(^|\s)(\S)/g, (_, a, b) => a + b.toUpperCase()).replace(/ (De|Del|La|Las|Los|Y) (?=\S)/g, (m) => m.toLowerCase())
  return [ACCENTS[n] ?? spelling.get(bare(n)) ?? n, simple(ring)]
})
// The official ones come last: whoever looks a point up takes the first that holds it.
const out = [...known, ...official.filter(([n]) => !/ntra|6ta/i.test(n))]
fs.writeFileSync(new URL('../../client/src/game/realWorld/limits.json', import.meta.url), '[\n' + out.map((o) => JSON.stringify(o)).join(',\n') + '\n]\n')
console.log(known.length, 'popular,', out.length - known.length, 'official,', JSON.stringify(out).length, 'bytes')
console.log(out.map((o) => o[0]).join(' · '))
