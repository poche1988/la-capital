import { describe, expect, it } from 'vitest'
import { GROUNDS } from '../realWorld/barrios'
import { comeAtOnce, defenders, patience, trespassAt } from './defend'

const [red, blue] = [GROUNDS.fiebre, GROUNDS.guerreros]

describe('painting on the walls of the others', () => {
  it('is watched closest beside the ground of the rival, and free at home and in the centre', () => {
    expect(trespassAt(red[0], red[1], 'guerreros')).toEqual({ club: 'fiebre', guard: 1 })
    expect(trespassAt(blue[0] + 200, blue[1], 'fiebre')).toEqual({ club: 'guerreros', guard: 1 })
    expect(trespassAt(red[0], red[1], 'fiebre')).toBeNull()
    expect(trespassAt(-700, -100, 'fiebre')).toBeNull()
    expect(trespassAt(-700, -100, 'guerreros')).toBeNull()
    expect(comeAtOnce(1)).toBeGreaterThan(comeAtOnce(0))
    expect(patience(1)).toBeLessThan(patience(0))
  })
  it('brings the lads of the corner first and only people of that club', () => {
    const p = (id: string, x: number, club: 'fiebre' | 'guerreros' | null, more = {}) => ({ id, x, z: 0, club, ...more })
    const people = [p('far', 70, 'fiebre'), p('fan', 10, 'fiebre'), p('lad', 18, 'fiebre', { barra: true }), p('own', 3, 'guerreros'), p('nobody', 4, null), p('woman', 5, 'fiebre', { female: true })]
    expect(defenders(people, { club: 'fiebre', guard: 1 }, 0, 0, 4).map((q) => q.id)).toEqual(['lad', 'fan'])
    expect(defenders(people, { club: 'fiebre', guard: 1 }, 0, 0, 1).map((q) => q.id)).toEqual(['lad'])
    expect(defenders(people, { club: 'fiebre', guard: 1 }, 0, 0, -1)).toEqual([])
  })
})
