import clipping, { type Polygon, type Ring } from 'polygon-clipping'
import type { ChunkBuilding, ChunkRoad } from './types'

function bounds(r: Ring) {
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
  for(const [x,z] of r) {
    left=Math.min(x,left)
    right=Math.max(x,right)
    top=Math.min(z,top)
    bottom=Math.max(z,bottom)
  }
  return {left,right,top,bottom}
}

/** Subtract the same strips rendered by buildRoads, with clearance for window sills.
 * Do this before wall, roof and collision generation so they share the cut. */
export function clearStreets(buildings: ChunkBuilding[], roads: readonly ChunkRoad[]) {
  const strips = []
  for(const road of roads){
    if(road.kind==='footway') continue
    const p=road.points
    for(let i=2;i+1<p.length;i+=2){
      const x=p[i-2]!,z=p[i-1]!,a=p[i]!,b=p[i+1]!
      const len=Math.hypot(a-x,b-z)
      if(len<.01) continue
      const scale=(road.width/2+.3)/len
      const nx=(z-b)*scale,nz=(a-x)*scale
      const ring:Ring=[[x+nx,z+nz],[x-nx,z-nz],[a-nx,b-nz],[a+nx,b+nz],[x+nx,z+nz]]
      strips.push({...bounds(ring),ring})
    }
  }
  const out:ChunkBuilding[]=[]
  for(const building of buildings){
    const ring:Ring=[]
    const p=building.footprint
    for(let i=0;i+1<p.length;i+=2) ring.push([p[i]!,p[i+1]!])
    if(ring.length<3) continue
    const box=bounds(ring)
    const cuts:Polygon[]=[]
    for(const s of strips) if(s.left<box.right && s.right>box.left && s.top<box.bottom && s.bottom>box.top) cuts.push([s.ring])
    if(!cuts.length){out.push(building);continue}
    ring.push(ring[0]!)
    let parts
    try { parts=clipping.difference([ring],...cuts) }
    catch { continue } // Malformed source rings must not block an entire sector.
    for(const part of parts) {
      // The current wall mesher only handles simple rings. Never cap a drivable interior hole.
      if(part.length!==1) continue
      const edge=part[0]!
      let area=0
      for(let i=1;i<edge.length;i++) area+=edge[i-1]![0]*edge[i]![1]-edge[i]![0]*edge[i-1]![1]
      if(Math.abs(area)<8) continue
      out.push({...building,footprint:edge.slice(0,-1).flat()})
    }
  }
  return out
}
