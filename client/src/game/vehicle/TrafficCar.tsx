import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier'
import { useMemo, useRef } from 'react'
import { CarModel } from './CarModel'
import { applyCar, CAR_COLLIDER, useCarParts } from './carParts'
import { COMPACT_CAR } from './dynamics'
import { buildPath, laneOffset, pingPong, sampleAt } from './pathFollow'

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))

interface Props {
  /** Flat [x, z, ...] centreline of the street. */
  readonly points: readonly number[]
  readonly speed?: number
  readonly lane?: number
  /** Distance already travelled when the scene starts, so cars are not all at the same spot. */
  readonly start?: number
  readonly paint?: string
}

/** Ambient car that drives back and forth along a street, in the right-hand lane. It has a collider, so it can be run into. */
export function TrafficCar({ points, speed = 9, lane = 2, start = 0, paint = '#c9a227' }: Props) {
  const path = useMemo(() => buildPath(points), [points])
  const bodyRef = useRef<RapierRigidBody>(null)
  const parts = useCarParts()
  const state = useRef({ travelled: start, yaw: 0, wheelSpin: 0, init: false })

  useFrame((_, delta) => {
    const body = bodyRef.current
    if (!body || path.length < 5) return
    const dt = Math.min(delta, 0.05)
    const s = state.current
    s.travelled += speed * dt
    const { distance, forward } = pingPong(s.travelled, path.length)
    const raw = sampleAt(path, distance)
    // Driving back, the street runs the other way: flip the heading and keep to the right-hand lane of that direction.
    const along = forward ? raw : { ...raw, yaw: raw.yaw + Math.PI }
    const p = laneOffset(along, lane)
    s.yaw = s.init ? s.yaw + wrap(along.yaw - s.yaw) * (1 - Math.exp(-6 * dt)) : along.yaw
    s.init = true
    s.wheelSpin += (speed * dt) / COMPACT_CAR.wheelRadius
    body.setNextKinematicTranslation({ x: p.x, y: 0.05, z: p.z })
    const h = s.yaw / 2
    body.setNextKinematicRotation({ x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) })
    applyCar(parts, { steer: 0, wheelSpin: s.wheelSpin, pitch: 0, roll: 0 })
  })

  return (
    <RigidBody ref={bodyRef} type="kinematicPosition" colliders={false} position={[points[0] ?? 0, 0.05, points[1] ?? 0]}>
      <CuboidCollider args={[...CAR_COLLIDER.halfExtents]} position={[0, CAR_COLLIDER.centreY, 0]} />
      <CarModel parts={parts} paint={paint} />
    </RigidBody>
  )
}
