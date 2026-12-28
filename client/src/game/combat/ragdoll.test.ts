import RAPIER from '@dimforge/rapier3d-compat'
import { Bone, Group } from 'three'
import { expect, it } from 'vitest'
import { createRagdoll } from './ragdoll'

it('transfers angular velocity to limbs, falls under gravity and releases every joint', async () => {
  await RAPIER.init()
  const world = new RAPIER.World({x:0,y:0,z:0})
  const model = new Group()
  const bone = (name:string,x:number,y:number) => {
    const b = new Bone()
    b.name = 'DEF-'+name
    b.position.set(x,y,0)
    model.add(b)
  }
  bone('hips',0,2)
  bone('spine001',0,2.2)
  bone('neck',0,2.6)
  bone('head',0,2.7)
  for (const side of ['L','R']) {
    const sign = side==='L'?1:-1
    bone('upper_arm'+side,.2*sign,2.5)
    bone('forearm'+side,.5*sign,2.5)
    bone('hand'+side,.8*sign,2.5)
    bone('thigh'+side,.1*sign,2)
    bone('shin'+side,.1*sign,1.55)
    bone('foot'+side,.1*sign,1.1)
  }
  const doll = createRagdoll(world,RAPIER,model,{x:1,y:0,z:0},{x:0,y:0,z:1})!
  expect(world.bodies.len()).toBe(11)
  expect(world.impulseJoints.len()).toBe(10)
  const speeds:number[]=[]
  world.forEachRigidBody(b=>speeds.push(b.linvel().y))
  expect(Math.max(...speeds)).toBeGreaterThan(.5)
  expect(Math.min(...speeds)).toBeLessThan(-.5)
  for(let i=0;i<24;i++) world.step()
  doll.update()
  expect(doll.hips().y).toBeLessThan(1.6)
  expect(doll.hips().y).toBeGreaterThan(.8)
  doll.dispose()
  expect(world.bodies.len()).toBe(0)
  expect(world.impulseJoints.len()).toBe(0)
  world.free()
})
