import { BoxGeometry, Group, Mesh } from 'three'
import { describe, it, expect } from 'vitest'
import { bodyPanels, dent } from './damage'
import { createLive } from './fleet'
import { buildPath, passOffset, roadPose } from './pathFollow'

const car=()=>createLive({kind:'gol',role:'traffic',paint:'#ffffff',id:1,x:0,z:0,yaw:0})
describe('vehicle impact damage',()=>{
  it('ignores parking taps, scales with energy and debounces sustained contact',()=>{
    const a=car(),b=car()
    expect(dent(a,0,2,0,-1,2)).toBe(false)
    expect(dent(a,0,2,0,-1,6)).toBe(true)
    expect(dent(a,0,2,0,-1,6)).toBe(false)
    dent(b,0,2,0,-1,18)
    expect(a.damage.severity).toBeLessThan(.32)
    expect(b.damage.severity).toBe(1)
  })
  it('lets the flanks give less than the nose, so nothing reaches the cabin', () => {
    const nose = car(), flank = car()
    dent(nose, 0, 2, 0, -1, 18)
    dent(flank, 0.8, 0, -1, 0, 18)
    expect(nose.damage.dents[0]!.depth).toBeGreaterThan(0.5)
    expect(flank.damage.dents[0]!.depth).toBeLessThan(0.3)
  })
  it('crushes only the struck panel of the affected vehicle and preserves the source',()=>{
    const a=car()
    a.car.yaw=Math.PI/2
    dent(a,2,.5,-1,0,16)
    const geometry = new BoxGeometry(2,1,4,5,3,2)
    const mesh=new Mesh(geometry)
    const group=new Group().add(mesh)
    const panels=bodyPanels()
    panels.update(group,a.damage.dents)
    const p=mesh.geometry.getAttribute('position')
    const original=geometry.getAttribute('position')
    let moved=0
    for(let i=0;i<p.count;i++){
      if(original.getZ(i)<0)expect(p.getZ(i)).toBe(original.getZ(i))
      if(p.getZ(i)<original.getZ(i))moved++
    }
    expect(moved).toBeGreaterThan(0)
    panels.dispose()
    expect(mesh.geometry).toBe(geometry)
  })
})
describe('continuous traffic paths',()=>{
  it('turns around without jumping across the centre line',()=>{
    const p=buildPath([0,0,0,60])
    for(const end of [60,120]){
      const a=roadPose(p,end-.01,2),b=roadPose(p,end+.01,2)
      expect(Math.hypot(a.x-b.x,a.z-b.z)).toBeLessThan(.04)
      expect(Math.cos(a.yaw-b.yaw)).toBeGreaterThan(.99)
    }
  })
  it('starts and finishes passing without sudden lateral motion',()=>{
    expect(passOffset(2,.01)).toBeCloseTo(2,4)
    expect(passOffset(2,3)).toBeCloseTo(-1.7)
    expect(passOffset(2,5.99)).toBeCloseTo(2,4)
  })
})
