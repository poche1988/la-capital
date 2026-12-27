import { describe, expect, it } from 'vitest'
import { alongNumbers, corner, findPlaces, words, type Street } from './streets'

// An east-west avenue and a north-south street crossing at (100, 0).
const avenue: Street = { n: 'Avenida Carlos Pellegrini', a: ['Pellegrini'], w: 16, l: [[0, 0, 300, 0]], h: [1000, 0, 10, 1001, 0, -10, 1100, 100, 10, 1101, 100, -10] }
const street: Street = { n: 'Mariano Moreno', w: 8, l: [[100, -200, 100, 200]], h: [] }
const parallel: Street = { n: '27 de Febrero', w: 8, l: [[0, 500, 300, 500]], h: [] }
const city = [avenue, street, parallel]

describe('addresses', () => {
  it('ignores accents, case and the kind of street', () => {
    expect(words('Av. PELLEGRINI')).toEqual(['pellegrini'])
    expect(words('Bv. Oroño')).toEqual(['orono'])
    expect(words('Gral. Paz')).toEqual(['general', 'paz'])
  })
  it('places a number between its neighbours on its own side of the street', () => {
    expect(alongNumbers(avenue.h, 1050)).toEqual({ x: 50, z: 10 })
    expect(alongNumbers(avenue.h, 1051)).toEqual({ x: 50, z: -10 })
    expect(alongNumbers(avenue.h, 9000)).toBeNull()
    expect(alongNumbers([], 10)).toBeNull()
  })
  it('finds a street and number, with or without the city', () => {
    for (const q of ['pellegrini 1050', 'Av. Pellegrini 1050', 'Pellegrini 1050, Rosario']) expect(findPlaces(city, q)[0]).toEqual({ label: 'Avenida Carlos Pellegrini 1050', x: 50, z: 10 })
  })
  it('does not take the number in a name for a house number', () => {
    expect(findPlaces(city, '27 de febrero')[0]?.label).toBe('27 de Febrero')
  })
  it('offers the street when the number does not exist, and nothing for nonsense', () => {
    expect(findPlaces(city, 'pellegrini 9999').map((p) => p.label)).toEqual(['Avenida Carlos Pellegrini'])
    expect(findPlaces(city, 'qwerty')).toEqual([])
    expect(findPlaces(city, '')).toEqual([])
  })
  it('stands on the sidewalk of a corner, out of both roadways', () => {
    const at = findPlaces(city, 'pellegrini y moreno')[0]
    expect(at?.label).toBe('Avenida Carlos Pellegrini y Mariano Moreno')
    expect(Math.abs(at!.x - 100)).toBeGreaterThan(4)
    expect(Math.abs(at!.z)).toBeGreaterThan(8)
    expect(Math.hypot(at!.x - 100, at!.z)).toBeLessThan(15)
  })
  it('knows when two streets never meet', () => {
    expect(corner(avenue, parallel)).toBeNull()
    expect(corner(street, parallel)).toBeNull()
  })
})
