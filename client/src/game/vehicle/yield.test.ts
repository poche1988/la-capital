import { describe, expect, it } from 'vitest'
import { pedestrianGap, blockedStep } from './yield'
import { streetIndex, walks } from '../realWorld/pedestrianRoutes'
import { pingPong } from '../realWorld/paths'

const origin = { x:0,z:0 }
const avenue = {id:'a',kind:'primary' as const,width:16,points:[-50,0,50,0]}
const crossing = {id:'b',kind:'residential' as const,width:8,points:[0,-50,0,50]}
describe('sidewalk routing',()=>{
  it('uses both sidewalks, cuts intersections and never changes sides at the turn',()=>{
    const routes=walks([avenue],streetIndex([avenue,crossing]))
    expect(routes.length).toBe(4)
    for(const path of routes) for(let i=0;i<190;i++){
      const p=pingPong(path,i*.51,0)
      expect(p.z).toBeCloseTo(path[1]!)
      expect(Math.abs(p.z)).toBeCloseTo(8.8)
      expect(Math.abs(p.x)).toBeGreaterThan(4.34)
    }
  })
  it('keeps paths centred, excludes ramps and stops at roads',()=>{
    const path={...avenue,kind:'footway' as const}
    const routes=walks([path,{...crossing,motorway:true}],streetIndex([path,crossing]))
    expect(routes.length).toBe(2)
    expect(routes[0]![1]).toBe(0)
  })
})
describe('traffic yielding',()=>{
  it('brakes for people ahead, including offscreen actors but ignores the sidewalk and rear',()=>{
    expect(pedestrianGap(origin,0,.9,2,[[{x:2,z:6},{x:0,z:-1}]])).toBe(Infinity)
    expect(pedestrianGap(origin,Math.PI/2,.9,2,[[],[{x:8,z:0}]])).toBeCloseTo(5.64)
  })
  it('prevents tunneling on long steps, reverse and lane changes',()=>{
    expect(blockedStep(origin,{x:0,z:12},0,.9,2,[[{x:0,z:6}]])).toBe(true)
    expect(blockedStep(origin,{x:0,z:-1},0,.9,2,[[{x:0,z:-3}]])).toBe(true)
    expect(blockedStep(origin,{x:4,z:0},0,.9,2,[[{x:2,z:1}]])).toBe(true)
    expect(blockedStep(origin,{x:4,z:0},0,.9,2,[[{x:2,z:3}]])).toBe(false)
  })
})
