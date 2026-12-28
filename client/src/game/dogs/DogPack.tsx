import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, MeshStandardMaterial } from 'three'
import { sfx } from '../audio/sfx'
import { combat, hurtPlayer, inFront } from '../combat/combat'
import { playerRig } from '../player/rig'
import { starsFor, wanted } from '../police/wanted'
import { dangerAt } from '../realWorld/barrios'
import { footprintIndex } from '../realWorld/streetFurniture'
import { waterAt } from '../realWorld/waterField'
import type { ChunkData } from '../realWorld/types'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { fleet } from '../vehicle/fleet'
import { aloft } from '../fly/fly'
import { drive } from '../vehicle/vehicleStore'
import { BREEDS, type BreedId } from './breeds'
import { dogMesh, headJoint } from './dogMesh'
import { dogs, goTo, k9Count, MAX_DOGS, newDog, petOf, step, strayCount, wayRound, type Dog } from './dogs'
import { PARTS, poseDog } from './pose'

const IDS = Object.keys(BREEDS) as BreedId[]
const GROUND = 0.045
const GONE = 62
const CHASE_RANGE = 15
/** Seconds between two looks at who should be out. */
const LOOK_EVERY = 0.7
const matrices = Array.from({ length: PARTS }, () => new Matrix4())
const tint = new Color()
const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!

/** The dogs around the player: strays, pets on a lead and the police ones. Drawn as instances, one batch per breed and part. */
export function DogPack({ chunks }: { chunks: readonly ChunkData[] }) {
  const clock = useRef({ look: 0 })
  const occupied = useMemo(() => footprintIndex(chunks.flatMap((c) => c.buildings)), [chunks])
  const kit = useMemo(() => {
    const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.88 })
    const batches = IDS.map((id) => {
      const m = dogMesh(BREEDS[id])
      return [m.trunk, m.head, m.tail, m.upper, m.lower].map((g, i) => {
        const mesh = new InstancedMesh(g, material, MAX_DOGS * (i < 3 ? 1 : 4))
        mesh.instanceMatrix.setUsage(DynamicDrawUsage)
        mesh.setColorAt(0, tint.set('#fff'))
        mesh.castShadow = mesh.receiveShadow = true
        mesh.frustumCulled = false
        mesh.count = 0
        return mesh
      })
    })
    const lead = new BufferGeometry()
    lead.setAttribute('position', new BufferAttribute(new Float32Array(MAX_DOGS * 4 * 3), 3).setUsage(DynamicDrawUsage))
    const leads = new LineSegments(lead, new LineBasicMaterial({ color: '#5a1f1f' }))
    leads.frustumCulled = false
    return { material, batches, leads }
  }, [])
  useDisposeOnUnmount(kit, (k) => {
    k.material.dispose()
    k.leads.geometry.dispose()
    ;(k.leads.material as LineBasicMaterial).dispose()
    for (const m of k.batches.flat()) {
      m.geometry.dispose()
      m.dispose()
    }
  })
  useEffect(() => () => void (dogs.length = 0), [])

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.05)
    const me = playerRig.position
    const stars = starsFor(wanted.heat)
    const free = (x: number, z: number): boolean => !occupied(x, z) && !waterAt(x, z)
    const say = (d: Dog, growl = false): void => {
      d.bark = 0
      sfx.bark(BREEDS[d.breed].voice / Math.sqrt(d.scale), Math.hypot(d.x - me.x, d.z - me.z), growl, { x: d.x, z: d.z }, d.breed === 'bulldog')
    }

    // ---- Who is out ----
    const c = clock.current
    c.look += dt
    if (c.look > LOOK_EVERY) {
      c.look = 0
      const wants = strayCount(dangerAt(me.x, me.z))
      let [strays, k9] = [0, 0]
      for (const d of dogs) {
        if (d.role === 'stray') strays++
        if (d.role === 'police') k9++
      }
      if (strays < wants && dogs.length < MAX_DOGS - 4) {
        const a = Math.random() * Math.PI * 2
        const r = 24 + Math.random() * 20
        const [x, z] = [me.x + Math.sin(a) * r, me.z + Math.cos(a) * r]
        const seen = (x - camera.position.x) * -camera.matrixWorld.elements[8]! + (z - camera.position.z) * -camera.matrixWorld.elements[10]! > 0
        if (free(x, z) && free(x + 0.5, z) && free(x, z + 0.5) && (!seen || r > 38)) {
          const d = newDog('callejero', pick(BREEDS.callejero.coats), 'stray', x, z, 0.78 + Math.random() * 0.4)
          if (Math.random() < 0.4) {
            d.mode = 'rest'
            d.left = 10 + Math.random() * 20
            d.lie = Math.random() < 0.6 ? 1 : 0
          }
          dogs.push(d)
        }
      }
      for (const p of combat.nearby) {
        if (dogs.length >= MAX_DOGS - 2) break
        const breed = petOf(p.id)
        if (!breed || p.thug || combat.removed.has(p.id) || dogs.some((d) => d.owner === p.id)) continue
        const d = newDog(breed, BREEDS[breed].coats[p.id.length * 7 % BREEDS[breed].coats.length]!, 'pet', p.x - Math.cos(p.heading) * 0.6, p.z + Math.sin(p.heading) * 0.6)
        d.owner = p.id
        d.yaw = p.heading
        dogs.push(d)
      }
      if (k9 < k9Count(stars) && combat.player.downT < 0) {
        // Out of a patrol car that has stopped nearby.
        for (const v of fleet.live.values()) {
          const far = Math.hypot(v.x - me.x, v.z - me.z)
          if (v.role !== 'police' || Math.abs(v.car.speed) > 2 || far > 45 || far < 3) continue
          const [x, z] = [v.x - Math.sin(v.car.yaw) * 3, v.z - Math.cos(v.car.yaw) * 3]
          if (!free(x, z)) continue
          dogs.push(newDog('ovejero', pick(BREEDS.ovejero.coats), 'police', x, z))
          break
        }
      }
    }

    // ---- What each one does ----
    for (let i = dogs.length - 1; i >= 0; i--) {
      const d = dogs[i]!
      const b = BREEDS[d.breed]
      const mine = Math.hypot(d.x - me.x, d.z - me.z)
      d.time += dt
      d.bark += dt
      d.left -= dt
      d.nextBark -= dt
      d.nextBite -= dt
      const owner = d.owner ? combat.nearby.find((p) => p.id === d.owner) : undefined
      if (mine > GONE || (d.owner && !owner && !combat.removed.has(d.owner))) {
        dogs.splice(i, 1)
        continue
      }
      if (d.owner && !owner) {
        // Its person is in trouble: the lead drops and it barks at whoever did it.
        d.owner = null
        d.role = 'stray'
        d.mode = 'chase'
        d.left = 7
      }
      let [sit, lie, wag, lookAt] = [0, 0, 0.15, null as { x: number; z: number } | null]
      let stop = 0.4
      let pace = b.pace[0] * d.scale
      if (d.role === 'police' && stars === 0 && d.mode === 'attack') {
        d.mode = 'wander'
        d.left = 6
      }
      if (d.role === 'police' && stars > 0 && (d.mode === 'wander' || d.mode === 'rest')) d.mode = 'attack'
      const P = combat.player
      if (d.mode !== 'scared' && P.punchT > 0.12 && P.punchT < 0.3 && !(drive.driving || aloft()) && inFront(me.x, me.z, P.facing, d.x, d.z, 1.7, 0.9)) {
        // Nobody hurts a dog here: it yelps and keeps away for a while.
        d.mode = 'scared'
        d.left = 3 + Math.random() * 2
        d.owner = null
        sfx.yelp(d)
      }
      let ride: { x: number; z: number; car: { yaw: number } } | null = null
      if (d.role === 'stray' && d.mode !== 'scared') {
        let near = CHASE_RANGE
        for (const v of fleet.live.values()) {
          if (!v.spec.moto || Math.abs(v.car.speed) < 2.5) continue
          const far = Math.hypot(v.x - d.x, v.z - d.z)
          if (far < near) [near, ride] = [far, v]
        }
        if (ride && d.mode !== 'chase') {
          d.mode = 'chase'
          d.left = 4 + Math.random() * 4
        }
      }
      if (d.mode === 'heel' && owner) {
        const [s, k] = [Math.sin(owner.heading), Math.cos(owner.heading)]
        // It pulls ahead, stops to smell, catches up.
        const ahead = 0.55 + 0.45 * Math.sin(d.time * 0.45)
        d.tx = owner.x - k * 0.62 + s * ahead
        d.tz = owner.z + s * 0.62 + k * ahead
        stop = 0.12
        pace = 3.4
        wag = 0.5
        d.headPitch += ((Math.sin(d.time * 0.31) > 0.75 ? -0.7 : 0.05) - d.headPitch) * (1 - Math.exp(-5 * dt))
      } else if (d.mode === 'attack') {
        pace = b.pace[1]
        stop = 0.75
        d.tx = me.x
        d.tz = me.z
        lookAt = me
        if (d.nextBark < 0) {
          say(d, mine < 4 && Math.random() < 0.4)
          d.nextBark = 0.5 + Math.random() * 0.7
        }
        if (mine < 1.15 && d.nextBite < 0 && !(drive.driving || aloft()) && P.downT < 0 && P.fall === null) {
          d.nextBite = 1.2
          say(d, true)
          hurtPlayer(6, 'TE AGARRÓ LA POLICÍA')
          sfx.hurt()
        }
      } else if (d.mode === 'chase') {
        const prey = ride ?? { x: me.x, z: me.z, car: { yaw: 0 } }
        pace = b.pace[1] * d.scale
        stop = 1.7
        // Beside the wheels, never under them.
        d.tx = prey.x - Math.cos(prey.car.yaw) * 1.1
        d.tz = prey.z + Math.sin(prey.car.yaw) * 1.1
        lookAt = prey
        if (d.nextBark < 0) {
          say(d)
          d.nextBark = 0.28 + Math.random() * 0.5
        }
        if (d.left < 0 || (!ride && mine > 20)) {
          d.mode = 'wander'
          d.left = 3
        }
      } else if (d.mode === 'scared') {
        pace = b.pace[1] * 0.8
        wag = 0
        const k = 9 / Math.max(0.5, mine)
        d.tx = d.x + (d.x - me.x) * k
        d.tz = d.z + (d.z - me.z) * k
        if (d.left < 0) {
          d.mode = d.role === 'police' && stars > 0 ? 'attack' : 'wander'
          d.left = 4
        }
      } else if (d.mode === 'greet') {
        d.tx = me.x
        d.tz = me.z
        stop = 1.15
        lookAt = me
        wag = 1
        pace = b.pace[0] * 1.7
        if (d.speed < 0.3 && mine < 2) sit = 1
        if (d.left < 0 || mine > 14 || (drive.driving || aloft())) {
          d.mode = 'wander'
          d.left = 5
        }
      } else if (d.mode === 'rest') {
        d.tx = d.x
        d.tz = d.z
        if (d.id % 3) lie = 1
        else sit = 1
        lookAt = mine < 9 ? me : null
        if (d.left < 0) {
          d.mode = 'wander'
          d.left = 5
        }
      } else {
        if (d.left < 0 || Math.hypot(d.tx - d.x, d.tz - d.z) < 0.7) {
          const roll = Math.random()
          if (roll < 0.2) {
            d.mode = 'rest'
            d.left = 6 + Math.random() * 14
          } else if (roll < 0.45 && mine < 11 && !(drive.driving || aloft()) && d.role === 'stray') {
            d.mode = 'greet'
            d.left = 7 + Math.random() * 7
          } else {
            for (let k = 0; k < 6; k++) {
              const a = d.yaw + (Math.random() - 0.5) * (1.5 + k)
              const r = 4 + Math.random() * 9
              if (!free(d.x + Math.sin(a) * r, d.z + Math.cos(a) * r)) continue
              d.tx = d.x + Math.sin(a) * r
              d.tz = d.z + Math.cos(a) * r
              break
            }
            d.left = 5 + Math.random() * 6
          }
        }
        d.headPitch += ((Math.sin(d.time * 0.4 + d.id) > 0.3 ? -0.55 : 0.1) - d.headPitch) * (1 - Math.exp(-4 * dt))
      }

      // ---- Move, keeping off walls and water ----
      const still = (sit + lie > 0 && d.speed < 0.2) || Math.hypot(d.tx - d.x, d.tz - d.z) < stop
      goTo(d, d.tx, d.tz, still ? 0 : pace, dt, stop, still ? d.yaw : (wayRound(d, d.tx, d.tz, free, dt) ?? d.yaw))
      if (d.speed > 0.02 && !step(d, free, dt) && d.mode === 'wander') d.left = -1
      // A car coming: aside in one jump.
      for (const v of fleet.live.values()) {
        const [dx, dz] = [d.x - v.x, d.z - v.z]
        if (Math.abs(dx) > 5 || Math.abs(dz) > 5) continue
        const [s, k] = [Math.sin(v.car.yaw), Math.cos(v.car.yaw)]
        const [along, aside] = [dx * s + dz * k, dx * k - dz * s]
        const [w, l] = [v.spec.collider.halfExtents[0] + 0.3, v.spec.collider.halfExtents[2] + 0.4 + Math.abs(v.car.speed) * 0.12]
        if (Math.abs(along) > l || Math.abs(aside) > w) continue
        const out = (w - Math.abs(aside)) * (aside < 0 ? -1 : 1)
        d.x += k * out * Math.min(1, 12 * dt)
        d.z -= s * out * Math.min(1, 12 * dt)
        if (d.mode === 'rest') d.left = -1
      }

      const ease = 1 - Math.exp(-5 * dt)
      d.sit += (sit - d.sit) * ease
      d.lie += (lie - d.lie) * ease
      d.wag += (wag - d.wag) * ease
      const off = lookAt ? Math.atan2(lookAt.x - d.x, lookAt.z - d.z) - d.yaw : 0
      const look = lookAt ? Math.max(-1.1, Math.min(1.1, Math.atan2(Math.sin(off), Math.cos(off)))) : Math.sin(d.time * 0.7 + d.id) * 0.3
      d.headYaw += (look - d.headYaw) * ease
      if (lookAt) d.headPitch += ((mine < 3 && lookAt === me ? 0.45 : 0.1) - d.headPitch) * ease
      d.y = GROUND
    }

    // ---- Draw ----
    for (const set of kit.batches) for (const m of set) m.count = 0
    const lead = kit.leads.geometry.getAttribute('position') as BufferAttribute
    let points = 0
    for (const d of dogs) {
      const b = BREEDS[d.breed]
      const set = kit.batches[IDS.indexOf(d.breed)]!
      poseDog(d, b, matrices)
      tint.set(d.coat)
      const put = (m: InstancedMesh, from: Matrix4): void => {
        m.setMatrixAt(m.count, from)
        m.setColorAt(m.count++, tint)
      }
      put(set[0]!, matrices[0]!)
      put(set[1]!, matrices[1]!)
      put(set[2]!, matrices[2]!)
      for (let k = 0; k < 4; k++) {
        put(set[3]!, matrices[3 + k]!)
        put(set[4]!, matrices[7 + k]!)
      }
      const owner = d.owner ? combat.nearby.find((p) => p.id === d.owner) : undefined
      if (owner) {
        // From the hand to the collar, hanging a little.
        const h = headJoint(b)
        const [cx, cy, cz] = [d.x + Math.sin(d.yaw) * h.z * 0.85, d.y + h.y * 0.92, d.z + Math.cos(d.yaw) * h.z * 0.85]
        const [hx, hy, hz] = [owner.x - Math.cos(owner.heading) * 0.3, 0.92 * owner.scale, owner.z + Math.sin(owner.heading) * 0.3]
        const [mx, my, mz] = [(cx + hx) / 2, (cy + hy) / 2 - 0.14, (cz + hz) / 2]
        for (const [x, y, z] of [[hx, hy, hz], [mx, my, mz], [mx, my, mz], [cx, cy, cz]] as const) lead.setXYZ(points++, x, y, z)
      }
    }
    lead.needsUpdate = true
    kit.leads.geometry.setDrawRange(0, points)
    kit.leads.visible = points > 0
    for (const set of kit.batches)
      for (const m of set) {
        m.visible = m.count > 0
        if (!m.visible) continue
        m.instanceMatrix.needsUpdate = true
        if (m.instanceColor) m.instanceColor.needsUpdate = true
      }
  })

  return (
    <>
      {kit.batches.flat().map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
      <primitive object={kit.leads} />
    </>
  )
}
