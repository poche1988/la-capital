import { describe, expect, it } from 'vitest'
import { GROUNDS } from '../realWorld/barrios'
import { comeRunning, helpers, pickFoe, standBy, threatens } from './allies'

const [red, blue] = [GROUNDS.fiebre, GROUNDS.guerreros]
const man = (x: number, club: 'fiebre' | 'guerreros' | null, more = {}) => ({ x, z: 0, club, ...more })

describe('the lads stand by their own', () => {
  it('against the police, the other club and gunmen, but not their own', () => {
    for (const [mine, other] of [['fiebre', 'guerreros'], ['guerreros', 'fiebre']] as const) {
      expect(threatens({ cop: true, armed: true, club: null }, mine)).toBe(true)
      expect(threatens({ cop: false, armed: false, club: other }, mine)).toBe(true)
      expect(threatens({ cop: false, armed: true, club: null }, mine)).toBe(true)
      expect(threatens({ cop: false, armed: false, club: mine }, mine)).toBe(false)
      expect(threatens({ cop: false, armed: false, club: null }, mine)).toBe(false)
    }
  })
  it('more of them at home, for either club', () => {
    expect(standBy('fiebre', red[0], red[1])).toBe(4)
    expect(standBy('guerreros', blue[0], blue[1])).toBe(4)
    expect(standBy('guerreros', red[0], red[1])).toBe(2)
    expect(comeRunning('fiebre', blue[0], blue[1])).toBe(false)
  })
  it('come from the corner first and never from the other club', () => {
    const people = [man(4, 'fiebre'), man(10, 'fiebre', { barra: true }), man(2, 'guerreros'), man(3, null), man(5, 'fiebre', { female: true }), man(90, 'fiebre')]
    expect(helpers(people, 'fiebre', 0, 0, 5)).toEqual([people[1], people[0]])
    expect(helpers(people, 'fiebre', 0, 0, 1)).toHaveLength(1)
  })
  it('share the attackers out', () => {
    const foes = [man(2, null), man(4, null)]
    expect(pickFoe(foes, man(0, null), () => 0)).toBe(foes[0])
    expect(pickFoe(foes, man(0, null), (f) => (f === foes[0] ? 1 : 0))).toBe(foes[1])
    expect(pickFoe([], man(0, null), () => 0)).toBeNull()
  })
})
