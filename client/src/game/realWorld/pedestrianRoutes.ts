import type { ChunkRoad } from './types'

/** Motorways and their ramps share the primary road style but have no pedestrian frontage. */
export function isPedestrianRoute(road: ChunkRoad): boolean {
  return !road.motorway && !road.heights && road.kind !== 'service' && road.points.length >= 4
}

type Segment = { x: number; z: number; dx: number; dz: number; length: number; radius: number }
const cell = (x: number,z: number) => Math.floor(x/32)*100000+Math.floor(z/32)

/** Index every carriageway, including service roads and roads in neighbouring chunks. */
export function streetIndex(roads: readonly ChunkRoad[]) {
  const cells = new Map<number, Segment[]>()
  for (const road of roads) {
    if (road.kind === 'footway') continue
    const p = road.points
    for (let i=2; i+1<p.length; i+=2) {
      const x=p[i-2]!, z=p[i-1]!, dx=p[i]!-x, dz=p[i+1]!-z
      const length=Math.hypot(dx,dz)
      if (!length) continue
      const radius=road.width/2+.74
      const segment={x,z,dx:dx/length,dz:dz/length,length,radius}
      for(let a=Math.floor((x+Math.min(0,dx)-radius)/32);a<=Math.floor((x+Math.max(0,dx)+radius)/32);a++)
        for(let b=Math.floor((z+Math.min(0,dz)-radius)/32);b<=Math.floor((z+Math.max(0,dz)+radius)/32);b++){
          const k=a*100000+b
          const list=cells.get(k)
          if(list) list.push(segment)
          else cells.set(k,[segment])
        }
    }
  }
  return (x:number,z:number) => {
    const nearby=cells.get(cell(x,z))
    if (!nearby) return true
    for(const s of nearby){
      const u=x-s.x,v=z-s.z
      const d=Math.min(s.length,Math.max(0,u*s.dx+v*s.dz))
      if ((u-d*s.dx)**2+(v-d*s.dz)**2 < s.radius**2) return false
    }
    return true
  }
}

/** Bake fixed-side walks. Split at junctions so turning around never changes sidewalks.
 * Samples are at most 0.8 m apart, leaving at least 0.34 m clearance between samples. */
export function walks(roads: readonly ChunkRoad[], clear: (x:number,z:number)=>boolean) {
  const routes: number[][]=[]
  for(const road of roads){
    if(!isPedestrianRoute(road)) continue
    const p=road.points
    const sides=road.kind==='footway' ? [0] : [road.width/2+.8,-road.width/2-.8]
    for(let i=2;i+1<p.length;i+=2){
      const dx=p[i]!-p[i-2]!,dz=p[i+1]!-p[i-1]!,len=Math.hypot(dx,dz)
      if(len<8) continue
      const n=Math.ceil(len/.8)
      for(const side of sides){
        const x=p[i-2]!-dz/len*side,z=p[i-1]!+dx/len*side
        let start=0
        for(let j=0;j<=n+1;j++){
          if(j<=n && clear(x+dx*j/n,z+dz*j/n)) continue
          if((j-1-start)*len/n>=8) routes.push([x+dx*start/n,z+dz*start/n,x+dx*(j-1)/n,z+dz*(j-1)/n])
          start=j+1
        }
      }
    }
  }
  return routes
}
