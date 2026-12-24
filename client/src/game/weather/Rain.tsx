import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { BufferAttribute, BufferGeometry, LineBasicMaterial, LineSegments, Vector3 } from 'three'
import { useQualitySettings } from '../quality/quality'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { weather } from './weather'

/** Half-size of the box of rain that travels with the camera, metres. */
const HALF = 22
const HEIGHT = 26
const FALL = 9.5 // m/s, a typical raindrop
const STREAK = 0.05 // seconds of motion blur in each streak

const MAX_DROPS = { off: 1500, grade: 3000, full: 5000 } as const

/**
 * Rain streaks in a box around the camera. Drops are fixed in the world, so they slide past when you drive; each wraps
 * around the box when it leaves it. One line segment per drop, positions updated on the CPU (a few thousand floats a
 * frame) because the same plain material then works on both WebGL and WebGPU. Only `rain × max` drops are drawn.
 */
interface RainField {
  readonly geometry: BufferGeometry
  readonly material: LineBasicMaterial
  update(camera: Vector3, dt: number): boolean
}

const wrap = (v: number, h: number): number => ((((v + h) % (2 * h)) + 2 * h) % (2 * h)) - h

function createRain(max: number): RainField {
  const geometry = new BufferGeometry()
  const pos = new Float32Array(max * 6)
  geometry.setAttribute('position', new BufferAttribute(pos, 3))
  geometry.setDrawRange(0, 0)
  const seeds = new Float32Array(max * 4) // local x, y, z, speed factor
  for (let i = 0; i < max; i++) {
    seeds[i * 4] = (Math.random() * 2 - 1) * HALF
    seeds[i * 4 + 1] = Math.random() * HEIGHT
    seeds[i * 4 + 2] = (Math.random() * 2 - 1) * HALF
    seeds[i * 4 + 3] = 0.8 + Math.random() * 0.4
  }
  const material = new LineBasicMaterial({ color: '#c3ccd8', transparent: true, opacity: 0.32, depthWrite: false, fog: true })
  let last: Vector3 | null = null

  return {
    geometry,
    material,
    /** Advances the drops; returns whether any are visible. */
    update(cam: Vector3, dt: number): boolean {
      const count = Math.round(Math.min(1, weather.rain) * max)
      if (!count) {
        last = null
        return false
      }
      // Wind blows FROM windFrom (clockwise from north; north is -z): drops drift the other way.
      const from = (weather.windFrom * Math.PI) / 180
      const drift = Math.min(weather.wind, 14) * 0.6
      const wx = -Math.sin(from) * drift
      const wz = Math.cos(from) * drift
      // Move the drops by their own fall, minus the camera's motion, so they stay put in the world.
      const prev = last ?? cam.clone()
      const cdx = cam.x - prev.x
      const cdy = cam.y - prev.y
      const cdz = cam.z - prev.z
      last = prev.copy(cam)
      for (let i = 0; i < count; i++) {
        const k = i * 4
        const f = seeds[k + 3]!
        const x = wrap(seeds[k]! + wx * dt - cdx, HALF)
        const z = wrap(seeds[k + 2]! + wz * dt - cdz, HALF)
        const y = ((((seeds[k + 1]! - FALL * f * dt - cdy) % HEIGHT) + HEIGHT) % HEIGHT)
        seeds[k] = x
        seeds[k + 1] = y
        seeds[k + 2] = z
        const ax = cam.x + x
        const ay = cam.y + y - HEIGHT * 0.45
        const az = cam.z + z
        const j = i * 6
        pos[j] = ax
        pos[j + 1] = ay
        pos[j + 2] = az
        pos[j + 3] = ax - wx * STREAK
        pos[j + 4] = ay + FALL * f * STREAK * (1.4 + weather.rain)
        pos[j + 5] = az - wz * STREAK
      }
      geometry.attributes.position!.needsUpdate = true
      geometry.setDrawRange(0, count * 2)
      material.opacity = 0.18 + weather.rain * 0.22
      return true
    },
  }
}

export function Rain() {
  const { effects } = useQualitySettings()
  const max = MAX_DROPS[effects]
  const lines = useRef<LineSegments>(null)
  const field = useMemo(() => createRain(max), [max])
  useDisposeOnUnmount(field, (f) => {
    f.geometry.dispose()
    f.material.dispose()
  })

  useFrame(({ camera }, delta) => {
    const obj = lines.current
    if (obj) obj.visible = field.update(camera.position, Math.min(delta, 0.1))
  })

  return <lineSegments ref={lines} args={[field.geometry, field.material]} frustumCulled={false} renderOrder={5} />
}
