/** Run from repo root. Fetch only the 8x8 inspection window. Inputs stay in the ignored cache. */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { ORIGIN, METRES_PER_DEG_LAT, METRES_PER_DEG_LON } from '../../client/src/world/geoProjection.ts'

const dir = 'tools/worldgen/cache/park/'
mkdirSync(dir + 'chunks', { recursive: true })
writeFileSync(dir + 'projection.json', JSON.stringify([ORIGIN.lat, ORIGIN.lon, METRES_PER_DEG_LAT, METRES_PER_DEG_LON]))
async function get(name, url, options) {
  if (existsSync(dir + name)) return
  const response = await fetch(url, options)
  if (!response.ok) throw Error(name + ' ' + response.status)
  const data = await response.text()
  if (name.endsWith('.json')) {
    const value = JSON.parse(data)
    if (value.remark) throw Error(value.remark)
  }
  writeFileSync(dir + name, data)
}
await get(
  'parks.csv',
  'https://datosabiertos.rosario.gob.ar/dataset/b79de690-7089-44b2-9929-c7569bef9198/resource/ec83d728-098c-5c5a-827e-eafc66c3ab45/download/espacios_verdes_parques_json.csv',
)
for (const [file, query] of [
  [
    'osm.json',
    '[out:json][timeout:90][bbox:-32.966,-60.672,-32.944,-60.645];(way[building];way[highway];way[leisure];way[natural];way[landuse];way[sport];way[water];way[barrier=fence];way[amenity];node[amenity=fountain];node[tourism];node[name];node[natural=tree];relation[leisure];relation[natural=water];);out tags geom;',
  ],
  [
    'more.json',
    '[out:json][timeout:90][bbox:-32.966,-60.669,-32.952,-60.653];(relation[leisure];relation[natural];relation[building];relation[name];way[tourism];way[name];node[amenity=bench];node[highway=street_lamp];node[natural=tree];node[man_made=tower];way[man_made];);out body geom;',
  ],
]) {
  await get(file, 'https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: query }) })
}
for (let x = -15; x <= -8; x++)
  for (let z = 1; z <= 8; z++) {
    const name = 'chunks/' + x + '_' + z + '.json'
    await get(name, 'https://poche1988.github.io/la-capital/world/' + name)
  }
