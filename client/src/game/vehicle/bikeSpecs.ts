/** Measures of the bicycles (m, bike frame: ground under the centre, nose +z), in the terms of motoSpecs.json. */
type P3 = readonly [number, number, number]
export type BikeId = 'bici' | 'playera' | 'publica'

export interface BikeSpec {
  readonly label: string
  readonly wheelRadius: number
  readonly tyre: number
  readonly axleFront: number
  readonly axleRear: number
  readonly length: number
  /** Steering head (y, z) and rake. */
  readonly head: readonly [number, number]
  readonly rake: number
  readonly grip: P3
  /** Middle of the pedals: x of the foot, height and z of the axle they turn about. */
  readonly peg: P3
  readonly crank: number
  /** Top of the saddle (y, z), and the root of the seated figure. */
  readonly saddle: readonly [number, number]
  readonly seat: P3
  readonly lampY: number
  /** How far the back leans over the bars. */
  readonly stoop: number
  readonly basket?: boolean
}

const COMFY = { wheelRadius: 0.335, tyre: 0.021, axleFront: 0.58, axleRear: -0.52, length: 1.86, head: [0.9, 0.36], rake: 0.32, grip: [0.29, 1.08, 0.13], peg: [0.14, 0.29, -0.03], crank: 0.165, saddle: [0.88, -0.24], seat: [0, 0.45, 0.04], lampY: 0.8, stoop: 0.2 } as const

export const bikeSpecs: Readonly<Record<BikeId, BikeSpec>> = {
  bici: { label: 'Bicicleta', wheelRadius: 0.345, tyre: 0.027, axleFront: 0.6, axleRear: -0.49, length: 1.92, head: [0.92, 0.37], rake: 0.33, grip: [0.3, 1.05, 0.3], peg: [0.14, 0.3, -0.05], crank: 0.17, saddle: [0.92, -0.25], seat: [0, 0.49, 0.03], lampY: 0.8, stoop: 0.85 },
  playera: { label: 'Bicicleta playera', ...COMFY },
  /** The city's own bicycles, at the docks of stations.json. */
  publica: { label: 'Bici pública', ...COMFY, basket: true },
}
