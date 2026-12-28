import { useRef, type RefObject } from 'react'
import type { Group } from 'three'
import type { CarState } from './dynamics'
import { VEHICLES } from './kinds'

export type Ref = RefObject<Group | null>

export interface CarParts {
  /** Sprung body: pitch and roll from the suspension. */
  readonly body: Ref
  readonly steerFL: Ref
  readonly steerFR: Ref
  readonly spin: readonly [Ref, Ref, Ref, Ref]
}

export function useCarParts(): CarParts {
  return {
    body: useRef<Group>(null),
    steerFL: useRef<Group>(null),
    steerFR: useRef<Group>(null),
    spin: [useRef<Group>(null), useRef<Group>(null), useRef<Group>(null), useRef<Group>(null)],
  }
}

/** Writes steering, wheel rotation and suspension motion onto the model. */
export function applyCar(parts: CarParts, s: Pick<CarState, 'steer' | 'wheelSpin' | 'pitch' | 'roll' | 'heave'>): void {
  if (parts.body.current) {
    parts.body.current.rotation.x = s.pitch
    parts.body.current.rotation.z = s.roll
    parts.body.current.position.y = s.heave
  }
  if (parts.steerFL.current) parts.steerFL.current.rotation.y = s.steer
  if (parts.steerFR.current) parts.steerFR.current.rotation.y = s.steer
  for (const w of parts.spin) if (w.current) w.current.rotation.x = s.wheelSpin
}

/** The bottom sits 3 cm below the wheel soles. With Rapier's 2 cm skin the wheels rest at asphalt height. */
export const CAR_COLLIDER = VEHICLES.gol.collider
