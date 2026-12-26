// Offline QA only. Uses the same projection and cached source data as park.py.
import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
const root = fileURLToPath(new URL('../../', import.meta.url))
const read = path => readFileSync(resolve(root, path))
const json = path => JSON.parse(read(path).toString().replace(/^\uFEFF/,''))
const cache = 'tools/worldgen/cache/park/'
const [lat,lon,my,mx] = json(cache+'projection.json')
const dem = gunzipSync(read(cache+'S33W061.hgt.gz'))
const index = json('client/public/world/index.json')
if (dem.length !== 3601**2*2 || index.origin.lat !== lat || index.origin.lon !== lon) throw Error('Grid or origin mismatch')
function sample(x,z) {
  const latitude = lat-z/my, longitude = lon+x/mx
  const i = Math.round((-32-latitude)*3600), j = Math.round((longitude+61)*3600)
  if (Math.min(i,j)<0 || Math.max(i,j)>3600) throw Error('Outside S33W061')
  const h = dem.readInt16BE(2*(3601*i+j))
  return { latitude, longitude, elevationM: h === -32768 ? null : h }
}
const hidden = new Set(json('client/src/game/realWorld/parkData.json').hide)
const buildings = [], roads = []
for (const {cx,cz,id} of index.chunks) {
  if (cx < -15 || cx > -8 || cz < 1 || cz > 8) continue
  const chunk = json('client/public/world/chunks/'+id+'.json')
  roads.push(...chunk.roads)
  for (const b of chunk.buildings) {
    if (hidden.has(b.id)) continue
    const f=b.footprint
    let longest=0, axisDeg=null
    for(let i=0;i<f.length;i+=2) {
      const dx=f[(i+2)%f.length]-f[i], dz=f[(i+3)%f.length]-f[i+1]
      if (Math.hypot(dx,dz)>longest) {
        longest=Math.hypot(dx,dz)
        axisDeg=(Math.atan2(dx,-dz)*180/Math.PI+180)%180
      }
    }
    buildings.push({...b,axisDeg,longest,firstVertex:sample(f[0],f[1])})
  }
}
const park=json('client/public/park/layout.json')
const lights=park.models.Tower
const towers=Array.from({length:lights.length/4},(_,i)=>sample(lights[i*4],lights[i*4+1]))
const data={origin:index.origin,credits:['client/public/world/ATTRIBUTION.txt','client/public/park/ATTRIBUTION.txt','Terrain Tiles by Mapzen, global GMTED2010 and SRTM terrain data courtesy of USGS. https://github.com/tilezen/joerd/blob/master/docs/attribution.md'],buildings,roads,park,towers}
writeFileSync(resolve(root,cache+'elevation-survey.json'),JSON.stringify(data))
console.log({buildings:buildings.length,overture:buildings.filter(b=>b.src==='ov').length,roads:roads.length,towers})
