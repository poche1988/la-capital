import { expect, it } from 'vitest'
import { stadiumModel } from './stadiums'
import roads from './colosoRoads.json'
import type { Vec3 } from '../world/types'

// Use the same pitch and road ribbons as the streamed Rosario map.
const stadium = stadiumModel({
  id:'w462624889', name:'Coloso', x:-2875, z:939,
  pitch:[-2936.1,872.4,-2866.6,870.4,-2863.6,975.2,-2933.1,977.2],
})

it('keeps all tiers, roof supports, paving and colliders off adjacent streets',()=>{
  const overlaps = new Set<string>()
  // Separating axes of the horizontal box and the road segment, in box space.
  function check([x,,z]:Vec3, yaw:number, hx:number,hz:number) {
    const c=Math.cos(yaw),s=Math.sin(yaw)
    for (const road of roads) {
      const r=road.width/2+.35
      for(let i=2;i<road.points.length;i+=2) {
        const ax=road.points[i-2]!-x, az=road.points[i-1]!-z
        const bx=road.points[i]!-x, bz=road.points[i+1]!-z
        const u=ax*c-az*s,v=ax*s+az*c,p=bx*c-bz*s,q=bx*s+bz*c
        if(Math.min(u,p)>hx+r || Math.max(u,p)<-hx-r || Math.min(v,q)>hz+r || Math.max(v,q)<-hz-r)continue
        const dx=p-u,dz=q-v
        if(Math.abs(u*dz-v*dx)>Math.abs(dz)*hx+Math.abs(dx)*hz+r*Math.hypot(dx,dz))continue
        overlaps.add(road.id)
      }
    }
  }
  for(const b of [...stadium.solids,...stadium.flats]) check(b.position,b.rot?.[1]??0,b.scale[0]/2,b.scale[2]/2)
  for(const b of stadium.colliders)check(b.position,b.yaw,b.halfExtents[0],b.halfExtents[2])
  expect(roads.length).toBeGreaterThan(2)
  expect([...overlaps]).toEqual([])
})
