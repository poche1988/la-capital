import { create } from 'zustand'

/** Mutable, per-frame vehicle state shared by the car, the player and the camera. Deliberately not React state. */
export const drive = {
  driving: false,
  /** Position and heading of the car the player may enter (set every frame by the car). */
  car: { x: 0, y: 0, z: 0, yaw: 0, speed: 0, /** Angle between where it points and where it goes. */ slip: 0, halfWidth: 1.05, halfLength: 2.35 },
  /** Where to put the player when they get out; consumed by the player controller. */
  exitTo: null as { x: number; y: number; z: number } | null,
  /** Speed multiplier from hitting pedestrians this frame; the car applies and resets it. */
  bump: 1,
  /** Tyre effects of the player's car this frame: skid 0…1 and the two rear contact points (x, y, z each). */
  fx: { skid: 0, /** Bodywork along a wall. */ scrape: 0, rear: [0, 0, 0, 0, 0, 0], speed: 0 },
}

interface VehicleHud {
  readonly nearCar: boolean
  readonly driving: boolean
  readonly kmh: number
  /** Condition of the vehicle the player drives, in twentieths. */
  readonly health: number
  /** In the water: the way out is swimming. */
  readonly afloat: boolean
  /** The vehicle is a bicycle. */
  readonly bike: boolean
  readonly set: (next: Partial<Omit<VehicleHud, 'set'>>) => void
}

/** Low-frequency copy of the vehicle state for the HUD; only written when a displayed value changes. */
export const useVehicleHud = create<VehicleHud>((set) => ({ nearCar: false, driving: false, kmh: 0, health: 1, afloat: false, bike: false, set }))
