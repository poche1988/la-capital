import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { AdditiveBlending, Group, NormalBlending, Sprite, SpriteMaterial } from 'three'
import { felt, newestBlast } from '../combat/blasts'
import { puffTexture } from '../fx/puff'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { smokeOf } from './condition'
import { fleet } from './fleet'

const COUNT = 150
interface Bit {
  readonly sprite: Sprite
  life: number
  max: number
  vx: number
  vy: number
  vz: number
  from: number
  to: number
  alpha: number
}

function createField() {
  const root = new Group()
  const map = puffTexture()
  const bits: Bit[] = Array.from({ length: COUNT }, () => {
    const sprite = new Sprite(new SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 }))
    sprite.visible = false
    root.add(sprite)
    return { sprite, life: 0, max: 1, vx: 0, vy: 0, vz: 0, from: 1, to: 1, alpha: 1 }
  })
  let next = 0
  const owed = new Map<number, number>()
  const emit = (x: number, y: number, z: number, vx: number, vy: number, vz: number, from: number, to: number, max: number, color: string, alpha: number, glow = 1): void => {
    const b = bits[next]!
    next = (next + 1) % COUNT
    Object.assign(b, { life: 0, max, vx, vy, vz, from, to, alpha })
    b.sprite.material.color.set(color).multiplyScalar(glow)
    b.sprite.material.blending = glow > 1 ? AdditiveBlending : NormalBlending
    b.sprite.position.set(x, y, z)
    b.sprite.visible = true
  }
  const r = (k: number): number => (Math.random() - 0.5) * k
  return {
    root,
    blast(x: number, y: number, z: number): void {
      emit(x, y + 1.8, z, 0, 0, 0, 3, 8.5, 0.24, '#fff2c8', 1, 4)
      for (let i = 0; i < 16; i++) emit(x + r(2), y + 0.4 + Math.random(), z + r(2), r(11), 3 + Math.random() * 7, r(11), 1.4, 4.6, 0.5 + Math.random() * 0.45, i % 3 ? '#ff7a1e' : '#ffc04a', 0.95, 2.4)
      for (let i = 0; i < 18; i++) emit(x + r(3), y + 0.8 + Math.random() * 1.6, z + r(3), r(4.5), 2.2 + Math.random() * 3.4, r(4.5), 1.8, 6.4, 2 + Math.random() * 1.8, i % 2 ? '#1d1a18' : '#393431', 0.8)
    },
    update(dt: number): void {
      // Smoke and flames of damaged vehicles, by their condition.
      for (const v of fleet.live.values()) {
        const c = v.condition
        const stage = c.burnt ? 'black' : smokeOf(c)
        if (stage === 'none' || v.flood.draft > 1) continue
        const fire = stage === 'fire'
        let due = (owed.get(v.id) ?? 0) + dt * (fire ? 34 : c.burnt ? 5 : stage === 'white' ? 5 : 9)
        const [fx, fz] = [Math.sin(v.car.yaw), Math.cos(v.car.yaw)]
        const hood = c.burnt ? 0 : v.spec.nose * 0.62
        while (due >= 1) {
          due--
          const [x, y, z] = [v.x + fx * hood + r(0.7), v.y + v.spec.lampY + 0.15, v.z + fz * hood + r(0.7)]
          const [vx, vz] = [fx * v.car.speed * 0.35 + 0.35 + r(0.5), fz * v.car.speed * 0.35 + r(0.5)]
          if (fire && Math.random() < 0.72) emit(x, y, z, vx, 1.6 + Math.random() * 1.6, vz, 0.75, 0.2, 0.36 + Math.random() * 0.3, Math.random() < 0.5 ? '#ff6a14' : '#ffb03a', 0.9, 2.2)
          else emit(x, y + (fire ? 0.6 : 0), z, vx, 1.4 + Math.random() * 0.8, vz, 0.45, 2.5, 2.1, stage === 'white' ? '#eceae6' : stage === 'grey' ? '#8e908f' : '#262322', stage === 'white' ? 0.36 : 0.6)
        }
        owed.set(v.id, due)
      }
      if (owed.size > 60) for (const id of owed.keys()) if (!fleet.live.has(id)) owed.delete(id)
      for (const b of bits) {
        if (!b.sprite.visible) continue
        b.life += dt
        const t = b.life / b.max
        if (t >= 1) {
          b.sprite.visible = false
          continue
        }
        b.sprite.position.x += b.vx * dt
        b.sprite.position.y += b.vy * dt
        b.sprite.position.z += b.vz * dt
        const slow = 1 - dt * 1.6
        b.vx *= slow
        b.vy *= slow
        b.vz *= slow
        b.sprite.scale.setScalar(b.from + (b.to - b.from) * Math.sqrt(t))
        b.sprite.material.opacity = b.alpha * (1 - t) * Math.min(1, b.life * 14)
      }
    },
    dispose(): void {
      map.dispose()
      for (const b of bits) b.sprite.material.dispose()
    },
  }
}

/** Smoke and fire of damaged vehicles, and explosions. */
export function BlastFx() {
  const field = useMemo(createField, [])
  const seen = useRef(newestBlast())
  useDisposeOnUnmount(field, (f) => f.dispose())
  useFrame((_, delta) => {
    seen.current = felt(seen.current, (b) => field.blast(b.x, b.y, b.z))
    field.update(Math.min(delta, 0.05))
  })
  return <primitive object={field.root} />
}
