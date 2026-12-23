import { describe, expect, it } from 'vitest'
import { COLOSO_STANDS, upperSections } from './coloso'
import { stadiumExclusions, stadiumModel } from './stadiums'
import type { StadiumInfo } from './types'

const coloso = { id: 'w462624889', x: 49, z: 2340, pitch: [49 - 52.5, 2340 - 35, 49 + 52.5, 2340 - 35, 49 + 52.5, 2340 + 35, 49 - 52.5, 2340 + 35] } as unknown as StadiumInfo

describe('El Coloso', () => {
  const model = stadiumModel(coloso)
  it('writes 1974, 10 and the name on the north stand', () => {
    expect(model.signs.map((s) => s.text).filter((t) => !t.startsWith('CLUB')).sort()).toEqual(['10', '10', '1974', 'LIONEL MESSI', 'MARADONA'])
    expect(model.signs.some((s) => s.text.includes('LA LEPRA'))).toBe(true)
  })
  it('faces both 10s and names toward the field', () => {
    const south = model.signs.filter(s => s.position[2] > 2380)
    expect(south.map(s => s.text)).toEqual(['10','MARADONA'])
    for (const s of south) expect(Math.cos(s.yaw)).toBeLessThan(-.9)
    for (const s of model.signs.filter((x) => !x.text.startsWith('CLUB') && !south.includes(x))) {
      expect(s.position[2]).toBeLessThan(2340 - 40)
      // Normal of a yawed plane is (sin yaw, cos yaw): it must point south, toward the pitch centre.
      expect(Math.cos(s.yaw)).toBeGreaterThan(0.9)
    }
  })
  it('excludes OSM buildings around the stadium', () => {
    expect(stadiumExclusions([coloso])).toHaveLength(1)
    expect(stadiumExclusions([{ ...coloso, id: 'other' } as StadiumInfo])).toHaveLength(0)
  })
})

describe('upper tier silhouettes', () => {
  const count = (side: 'north' | 'south' | 'east') => {
    const spec = COLOSO_STANDS[side]
    return upperSections(spec.upper!, spec.silhouette, 40)
  }
  it('north and south have 5 sections, east has 7', () => {
    expect(count('north')).toHaveLength(5)
    expect(count('south')).toHaveLength(5)
    expect(count('east')).toHaveLength(7)
  })
  it('descends symmetrically and tiles the full span without gaps', () => {
    for (const side of ['north', 'south', 'east'] as const) {
      const secs = count(side)
      expect(secs[0]?.a).toBeCloseTo(-40)
      expect(secs[secs.length - 1]?.b).toBeCloseTo(40)
      secs.slice(1).forEach((s, i) => expect(s.a).toBeCloseTo(secs[i]!.b))
      const mid = secs.length >> 1
      expect(secs[mid]!.level).toBe(0)
      for (let i = 0; i < mid; i++) expect(secs[i]!.steps).toBe(secs[secs.length - 1 - i]!.steps)
      for (let i = 1; i <= mid; i++) expect(secs[mid - i]!.steps).toBeLessThan(secs[mid - i + 1]!.steps)
    }
  })
})

describe('stadium surround', () => {
  it('is deterministic and keeps trees clear of the stands', async () => {
    const { stadiumSurround } = await import('./surround')
    const frame = { cx: 0, cz: 0, yaw: 0 }
    const a = stadiumSurround(frame, [80, 55])
    const b = stadiumSurround(frame, [80, 55])
    expect(a.palmTrunks.length).toBeGreaterThan(10)
    expect(a.fronds.length).toBe(a.palmTrunks.length * 9)
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
    for (const t of [...a.trunks, ...a.palmTrunks]) expect((Math.abs(t.position[0]) / 83) ** 3.2 + (Math.abs(t.position[2]) / 58) ** 3.2).toBeGreaterThanOrEqual(1)
  })
})
