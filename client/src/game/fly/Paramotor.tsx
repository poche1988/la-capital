import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { type BufferAttribute, CircleGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three'
import { reliefAt } from '../../world/relief'
import { playerRig } from '../player/rig'
import { levelDepth } from '../realWorld/levelDepth'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { fetchBack, fly, nearGlider, useFlyHud } from './fly'
import { CAGE, canopy, engine, HUB, lines, propeller, RISERS } from './gear'

/** Height the pilot and the wing swing about. */
export const PIVOT = 1.3
/** On the ground the cage stands on its rim. */
const STANDING = HUB[1] - CAGE - 0.02

function build() {
  const level = (m: MeshStandardMaterial): MeshStandardMaterial => {
    m.defines = { ...m.defines, RELIEF_LEVEL: '' }
    return m
  }
  const metal = new MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.35, side: DoubleSide })
  const cloth = level(new MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: DoubleSide }))
  const cord = level(new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }))
  const blur = new MeshBasicMaterial({ color: '#2b2622', transparent: true, opacity: 0, depthWrite: false, side: DoubleSide })
  const shapes = { engine: engine(), prop: propeller(), disc: new CircleGeometry(0.64, 32), canopy: canopy(), lines: lines() }
  const [body, prop, disc, sail, ropes] = [new Mesh(shapes.engine, metal), new Mesh(shapes.prop, metal), new Mesh(shapes.disc, blur), new Mesh(shapes.canopy, cloth), new Mesh(shapes.lines, cord)]
  prop.position.set(HUB[0], HUB[1], HUB[2] - 0.08)
  disc.position.copy(prop.position)
  // It moves too much, and is lifted too far, to trust its box.
  for (const m of [body, sail, ropes]) {
    m.castShadow = true
    m.frustumCulled = false
  }
  sail.customDepthMaterial = ropes.customDepthMaterial = levelDepth
  const wing = new Group()
  wing.position.set(...RISERS)
  wing.add(sail, ropes)
  const [gear, tilt, load] = [new Group(), new Group(), new Group()]
  load.add(body, prop, disc)
  load.position.y = -PIVOT
  wing.position.y -= PIVOT
  tilt.position.y = PIVOT
  tilt.add(load, wing)
  gear.add(tilt)
  const lifts = [shapes.canopy, shapes.lines].map((g) => g.getAttribute('aLift') as BufferAttribute)
  return {
    gear, tilt, load, wing, sail, prop, disc, blur, lifts,
    dispose() {
      Object.values(shapes).forEach((g) => g.dispose())
      for (const m of [metal, cloth, cord, blur]) m.dispose()
    },
  }
}

/** The paramotor: beside the café while nobody wears it, on the player's back otherwise. */
export function Paramotor() {
  const kit = useMemo(build, [])
  useDisposeOnUnmount(kit, (k) => k.dispose())
  const ground = useRef<Group>(null)
  const seen = useRef({ lift: NaN, bagged: 1 })
  useEffect(() => {
    ground.current?.add(kit.gear)
    return () => {
      kit.gear.removeFromParent()
      if (fly.on) fly.on = false
    }
  }, [kit])

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05)
    fetchBack()
    const { gear, tilt, load, wing, sail, prop, disc, blur, lifts } = kit
    const g = fly.glide
    const parent = fly.on ? fly.mount : ground.current
    if (parent && gear.parent !== parent) parent.add(gear)
    // Without a pilot the wing settles behind the cage.
    if (!fly.on) {
      g.inflate = Math.max(0, g.inflate - dt * 0.7)
      g.power = g.bank = g.swing = g.brake = 0
      gear.position.set(fly.rest.x, fly.rest.y, fly.rest.z)
      gear.rotation.y = fly.rest.yaw
    } else {
      gear.position.set(0, 0, 0)
      gear.rotation.y = 0
    }
    load.position.y = -PIVOT - (fly.on ? 0 : STANDING)
    // + leans left: the left side goes down.
    tilt.rotation.set(-g.swing, 0, -g.bank)
    const up = g.inflate * g.inflate * (3 - 2 * g.inflate)
    const t = clock.elapsedTime
    wing.rotation.x = -(1 - up) * 1.5 + g.swing * 0.8 + Math.sin(t * 1.3) * 0.012 * up
    wing.position.y = RISERS[1] - PIVOT - (1 - up) * (RISERS[1] - 0.12)
    // Lying there it is a heap of cloth: flat, and gathered.
    const folded = fly.on && g.phase === 'air' && g.folded > 0
    sail.scale.set(folded ? 0.62 + 0.2 * Math.sin(t * 17) : 0.72 + 0.28 * up, 1, 0.14 + 0.86 * up)
    fly.spin += (fly.on ? 9 + g.power * 62 : 0) * dt
    prop.rotation.z = fly.spin
    blur.opacity = fly.on ? 0.1 + g.power * 0.16 : 0
    disc.visible = fly.on
    const { x, z } = fly.on ? playerRig.position : fly.rest
    const lift = reliefAt(x, z)
    if (Math.abs(lift - seen.current.lift) > 0.004) {
      seen.current.lift = lift
      for (const a of lifts) {
        ;(a.array as Float32Array).fill(lift)
        a.needsUpdate = true
      }
    }

    const next = { near: nearGlider(), on: fly.on, air: fly.on && g.phase === 'air', metres: fly.on ? Math.max(0, Math.round(fly.height)) : 0, kmh: fly.on ? Math.round(g.v * 3.6) : 0 }
    const old = useFlyHud.getState()
    if (next.near !== old.near || next.on !== old.on || next.air !== old.air || next.metres !== old.metres || next.kmh !== old.kmh) useFlyHud.setState(next)
  })
  return <group ref={ground} />
}
