import { Mesh, type BufferGeometry, type Group } from 'three'
import type { LiveVehicle } from './fleet'

export type Dent = { x:number; z:number; nx:number; nz:number; depth:number }
export function newDamage(){
  return { severity:0, cooldown:0, smoke:0, dents:[] as Dent[] }
}

export function dent(v:LiveVehicle, x:number,z:number,nx:number,nz:number,impact:number) {
  const damage=v.damage
  if(impact<3 || damage.cooldown>0 || damage.dents.length>=12) return false
  const energy=Math.min(1,((impact-2)/16)**1.65)
  const cos=Math.cos(v.car.yaw),sin=Math.sin(v.car.yaw)
  const dx=x-v.x,dz=z-v.z
  const [w,,l]=v.spec.collider.halfExtents
  const clamp=(a:number,b:number)=>Math.max(-b,Math.min(a,b))
  const localX=clamp(dx*cos-dz*sin,w), localZ=clamp(dx*sin+dz*cos,l)
  // Limit accumulated displacement on a single panel even in repeated pileups.
  const crushed=damage.dents.reduce((sum,d)=>sum+d.depth*Math.max(0,1-Math.hypot(d.x-localX,d.z-localZ)/2),0)
  // The flanks have a cabin behind them: they give less than the nose and the tail.
  const flank=Math.abs(nx*cos-nz*sin)>.7
  const depth=Math.min(.05+.58*energy,(flank?.26:.7)-crushed)
  if(depth<=.01)return false
  damage.dents.push({x:localX,z:localZ,nx:nx*cos-nz*sin,nz:nx*sin+nz*cos,depth})
  damage.severity=Math.min(1,damage.severity+energy)
  damage.cooldown=.45
  return true
}

/** Deform a private copy only on contact. Local falloff keeps the far panels intact. */
export function crush(geometry:BufferGeometry, hit:Dent){
  const p=geometry.getAttribute('position')
  const radius=1.05+hit.depth*1.65
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const falloff=Math.max(0,1-((x-hit.x)**2+(z-hit.z)**2+1.6*(y-.69)**2)/radius**2)
    if(!falloff)continue
    const d=hit.depth*falloff*falloff
    p.setXYZ(i,x+d*hit.nx,y+d*(.18+.18*Math.sin(13*x+7*z)),z+d*hit.nz)
  }
  p.needsUpdate=true
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
}

/** Marks a group whose meshes are body panels too (the door of a real car, which hangs from its own hinge). */
export const PANELS = { panels: true } as const

function panelsOf(group:Group):Mesh[]{
  const out=group.children.filter((o):o is Mesh=>o instanceof Mesh)
  for(const hinge of group.children)
    for(const door of hinge.children)
      if(door.userData.panels)out.push(...door.children.filter((o):o is Mesh=>o instanceof Mesh))
  return out
}

export function bodyPanels(){
  let applied=0
  const copies=new Map<Mesh,BufferGeometry>()
  return {
    update(group:Group|null,hits:Dent[]){
      // Straightened out in the workshop.
      if(group && hits.length<applied)this.dispose()
      if(!group || applied===hits.length)return
      for(const mesh of panelsOf(group)){
        if(!copies.has(mesh)){
          copies.set(mesh,mesh.geometry)
          mesh.geometry=mesh.geometry.clone()
        }
        for(let i=applied;i<hits.length;i++)crush(mesh.geometry,hits[i]!)
      }
      applied=hits.length
    },
    dispose(){
      for(const [mesh,original] of copies){
        mesh.geometry.dispose()
        mesh.geometry=original
      }
      copies.clear()
      applied=0
    }
  }
}
