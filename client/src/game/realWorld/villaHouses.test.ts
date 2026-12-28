import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { pointInRing } from './areas'
import { buildChunk } from './chunkBuild'
import { clubAt, dangerAt, gangEvery, nameAt, ringBox, VILLAS, villaAt } from './barrios'
import { applyRules } from './landmarkRules'
import { splitVillas } from './villaHouses'
import type { ChunkData } from './types'

const banana = VILLAS.find((v) => v.name === 'Villa Banana')!
const file = (cx: number, cz: number): string => `public/world/chunks/${cx}_${cz}.json`
const mapped = fs.existsSync(file(-22, 5))

describe('barrios', () => {
  it('knows the settlements by name and how rough each part of the city is', () => {
    expect(villaAt(-5374, 1416)?.name).toBe('Villa Banana')
    expect(nameAt(-5374, 1416)).toBe('Villa Banana')
    expect(dangerAt(-5374, 1416)).toBe(1)
    expect(dangerAt(0, 0)).toBeLessThan(0.2)
    expect(gangEvery(1)).toBeLessThan(60)
    expect(gangEvery(dangerAt(0, 0))).toBeGreaterThan(300)
  })
  it('paints the blocks around each ground mostly in its own colours', () => {
    const share = (x: number, z: number, club: string): number => {
      let n = 0
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (clubAt(x + i * 420, z + j * 420) === club) n++
      return n / 49
    }
    expect(share(-2750, 900, 'fiebre')).toBeGreaterThan(0.65)
    expect(share(-4000, -3700, 'guerreros')).toBeGreaterThan(0.65)
  })
})

describe.skipIf(!mapped)('Villa Banana', () => {
  const [x0, z0, x1, z1] = ringBox(banana.ring)
  const chunks: ChunkData[] = []
  for (let i = Math.floor(x0 / 250); i <= Math.floor(x1 / 250); i++)
    for (let j = Math.floor(z0 / 250); j <= Math.floor(z1 / 250); j++) if (fs.existsSync(file(i, j))) chunks.push(applyRules(JSON.parse(fs.readFileSync(file(i, j), 'utf8'))))
  const homes = splitVillas(chunks.flatMap((c) => c.buildings)).filter((b) => b.kind === 'villa' && pointInRing(banana.ring, b.footprint[0]!, b.footprint[1]!))
  it('has about as many homes as the register counts', () => {
    console.log('homes', homes.length, 'registered', banana.homes)
    expect(homes.length).toBeGreaterThan(banana.homes * 0.6)
    expect(homes.length).toBeLessThan(banana.homes * 1.4)
    expect(Math.max(...homes.map((b) => b.height))).toBeLessThan(6)
  })
  it('keeps the mapped streets and passages open', () => {
    const own = homes.filter((b) => b.id.startsWith('v'))
    for (const c of chunks) for (const r of c.roads) for (let i = 0; i + 1 < r.points.length; i += 2) expect(own.some((b) => pointInRing(b.footprint, r.points[i]!, r.points[i + 1]!))).toBe(false)
  })
  it('paints walls and builds quickly', () => {
    const c = chunks.reduce((p, q) => (q.buildings.length > p.buildings.length ? q : p))
    const t = performance.now()
    const b = buildChunk(c, { chunkSize: 250, exclusions: [] })
    console.log('ms', Math.round(performance.now() - t), 'murals', b.murals.index!.length / 6)
    expect(b.murals.index!.length).toBeGreaterThan(0)
  })
})
