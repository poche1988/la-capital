import { readFileSync, writeFileSync } from 'node:fs'
import { deflateSync, crc32 } from 'node:zlib'

// Run after building Rosario. Keep the atlas with the client even when detailed tiles are remote.
const root = new URL('../../client/public/', import.meta.url)
const read = name => JSON.parse(readFileSync(new URL('world/'+name+'.json',root),'utf8'))
const index = read('index')
const size = index.chunkSize
const xs=index.chunks.map(c=>c.cx), zs=index.chunks.map(c=>c.cz)
const x0=Math.min(...xs)*size, z0=Math.min(...zs)*size
const width=(Math.max(...xs)+1)*size-x0, depth=(Math.max(...zs)+1)*size-z0
const W=3072,H=4096, stride=W*3+1
const pixels=Buffer.alloc(stride*H)
const areas=new Map(), roads=new Map(), buildings=new Map()
for(const {id} of index.chunks){
  const c=read('chunks/'+id)
  for(const a of c.areas) areas.set(a.id,a)
  for(const r of c.roads) roads.set(r.id,r)
  for(const b of c.buildings) buildings.set(b.id,b)
}
const X=x=>(x-x0)*W/width, Z=z=>(z-z0)*H/depth
function span(y,l,r,c){
  for(let x=Math.max(0,Math.round(l));x<Math.min(W,Math.round(r));x++){
    const i=y*stride+1+x*3
    pixels[i]=c>>16;pixels[i+1]=c>>8;pixels[i+2]=c
  }
}
function polygon(p,c,offset=0){
  let lo=H,hi=0
  const edges=[]
  for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
    const x=X(p[i])+offset,y=Z(p[i+1])+offset,v=Z(p[j+1])+offset
    if(y===v)continue
    edges.push([x,y,v,(X(p[j])+offset-x)/(v-y)])
    lo=Math.min(lo,y);hi=Math.max(hi,y)
  }
  for(let y=Math.max(0,Math.ceil(lo));y<Math.min(H,hi);y++){
    const row=[]
    for(const [x,a,b,m] of edges) if((a>y)!==(b>y))row.push(x+(y-a)*m)
    row.sort((a,b)=>a-b)
    for(let k=1;k<row.length;k+=2)span(y,row[k-1],row[k],c)
  }
}
for(let y=0;y<H;y++)span(y,0,W,0x616f47)
if(index.boundary)polygon(index.boundary,0x948a79)
for(const a of areas.values())if(a.kind!=='water')polygon(a.ring,a.kind==='wood'?0x354e33:0x597442)
for(const a of areas.values())if(a.kind==='water')polygon(a.ring,0x486564)
const towers=[]
for(const b of buildings.values()){
  const p=b.footprint
  if(p.length<6)continue
  polygon(p,0x544e46,Math.min(6,b.height*.14))
  polygon(p,[0xb1a795,0x988b7a,0xbdb5a7,0x9c7965][Math.abs(Math.round(p[0]+p[1]))%4])
  if(b.height<12)continue
  let x=0,z=0,area=0
  for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
    x+=p[i];z+=p[i+1];area+=p[j]*p[i+1]-p[i]*p[j+1]
  }
  const side=Math.min(42,Math.round(Math.sqrt(Math.abs(area)*.5)))
  if(side>=5)towers.push(Math.round(2*x/p.length),Math.round(2*z/p.length),side,Math.round(b.height))
}
for(const {points:p,width:w,kind} of roads.values()){
  if(kind==='footway')continue
  for(let i=2;i<p.length;i+=2){
    const x=p[i-2],z=p[i-1],a=p[i],b=p[i+1],d=Math.hypot(a-x,b-z)
    if(!d)continue
    const dx=(b-z)*w*.55/d,dz=(x-a)*w*.55/d
    polygon([x-dx,z-dz,x+dx,z+dz,a+dx,b+dz,a-dx,b-dz],kind==='primary'?0x726e64:0x64615b)
  }
}
function block(name,data){
  const b=Buffer.alloc(data.length+12)
  b.writeUInt32BE(data.length);b.write(name,4);data.copy(b,8)
  b.writeUInt32BE(crc32(b.subarray(4,-4)),b.length-4)
  return b
}
const header=Buffer.alloc(13)
header.writeUInt32BE(W);header.writeUInt32BE(H,4);header[8]=8;header[9]=2
writeFileSync(new URL('rosario-flight.png',root),Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),block('IHDR',header),block('IDAT',deflateSync(pixels)),block('IEND',Buffer.alloc(0))]))
writeFileSync(new URL('rosario-flight.json',root),JSON.stringify({x0,z0,width,depth,size,towers}))
console.log({x0,z0,width,depth,roads:roads.size,buildings:buildings.size,towers:towers.length/4})
