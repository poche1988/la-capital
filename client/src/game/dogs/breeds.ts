/** The dogs of the city, at their real size (metres, height at the withers). */
export type BreedId = 'bulldog' | 'salchicha' | 'ovejero' | 'callejero'

export interface Breed {
  readonly name: string
  /** Height of the shoulder joint, distance between shoulder and hip, half width between legs. */
  readonly leg: number
  readonly length: number
  readonly half: number
  /** Trunk: half width and half height at the chest and at the loin. */
  readonly chest: readonly [number, number]
  readonly loin: readonly [number, number]
  /** Neck: length, and how much it rises (rad). */
  readonly neck: readonly [number, number]
  /** Skull half width, half height and length; muzzle half width, half height and length. */
  readonly skull: readonly [number, number, number]
  readonly muzzle: readonly [number, number, number]
  readonly ears: 'bat' | 'drop' | 'prick' | 'tipped'
  readonly ear: number
  /** Length and thickness of the tail and how it is carried (rad, up from straight back). */
  readonly tail: readonly [number, number, number]
  readonly paw: number
  readonly coats: readonly string[]
  /** m/s at a trot and flat out. */
  readonly pace: readonly [number, number]
  /** Pitch of the bark (Hz). */
  readonly voice: number
  readonly marks: 'mask' | 'tan' | 'saddle' | 'bib'
}

export const BREEDS: Readonly<Record<BreedId, Breed>> = {
  bulldog: { name: 'Bulldog francés', leg: 0.2, length: 0.27, half: 0.085, chest: [0.115, 0.115], loin: [0.085, 0.085], neck: [0.07, 0.75], skull: [0.092, 0.085, 0.13], muzzle: [0.07, 0.052, 0.045], ears: 'bat', ear: 0.085, tail: [0.035, 0.02, 0.2], paw: 0.03, coats: ['#c79a68', '#2a2725', '#8f8b88', '#d9c3a0', '#54402f'], pace: [1.6, 5.2], voice: 330, marks: 'mask' },
  salchicha: { name: 'Salchicha', leg: 0.115, length: 0.4, half: 0.062, chest: [0.078, 0.092], loin: [0.066, 0.072], neck: [0.12, 0.85], skull: [0.05, 0.05, 0.1], muzzle: [0.028, 0.027, 0.1], ears: 'drop', ear: 0.11, tail: [0.24, 0.016, 0.25], paw: 0.022, coats: ['#7d3f1d', '#93532a', '#2a1d18', '#5c2c16'], pace: [1.5, 5], voice: 420, marks: 'tan' },
  ovejero: { name: 'Ovejero policía', leg: 0.46, length: 0.56, half: 0.1, chest: [0.125, 0.165], loin: [0.1, 0.12], neck: [0.22, 0.8], skull: [0.082, 0.08, 0.16], muzzle: [0.045, 0.043, 0.14], ears: 'prick', ear: 0.12, tail: [0.42, 0.042, -0.75], paw: 0.038, coats: ['#a9763f', '#9b6a38'], pace: [2.2, 9.2], voice: 190, marks: 'saddle' },
  callejero: { name: 'Perro callejero', leg: 0.35, length: 0.42, half: 0.078, chest: [0.092, 0.118], loin: [0.07, 0.082], neck: [0.16, 0.85], skull: [0.066, 0.063, 0.125], muzzle: [0.036, 0.035, 0.105], ears: 'tipped', ear: 0.085, tail: [0.3, 0.024, 0.95], paw: 0.028, coats: ['#26221f', '#c49a5e', '#8a6340', '#6e6a65', '#d7c7a9', '#4a3526'], pace: [1.8, 7.6], voice: 255, marks: 'bib' },
}
