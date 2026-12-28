import { describe, expect, it } from 'vitest'
import { Matrix4, Vector3 } from 'three'
import { BREEDS, type BreedId } from './breeds'
import { dogMesh } from './dogMesh'
import { goTo, k9Count, newDog, petOf, step, strayCount, wayRound } from './dogs'
import { PARTS, poseDog } from './pose'

const lowest = (id: BreedId, set: Partial<ReturnType<typeof newDog>> = {}): number => {
  const m = dogMesh(BREEDS[id])
  const out = Array.from({ length: PARTS }, () => new Matrix4())
  poseDog({ ...newDog(id, '#fff', 'stray', 0, 0), yaw: 0, run: 0, ...set }, BREEDS[id], out)
  let low = Infinity
  const p = new Vector3()
  out.forEach((t, i) => {
    const g = i === 0 ? m.trunk : i === 1 ? m.head : i === 2 ? m.tail : i < 7 ? m.upper : m.lower
    const at = g.getAttribute('position')
    for (let k = 0; k < at.count; k++) low = Math.min(low, p.fromBufferAttribute(at, k).applyMatrix4(t).y)
  })
  return low
}

describe('dogs', () => {
  it('stand with their paws on the ground, and never go through it sitting, lying or running', () => {
    for (const id of Object.keys(BREEDS) as BreedId[]) {
      const { leg } = BREEDS[id]
      expect(Math.abs(lowest(id)), id).toBeLessThan(leg * 0.09)
      expect(lowest(id, { sit: 1 }), id + ' sit').toBeGreaterThan(-leg * 0.2)
      expect(lowest(id, { lie: 1 }), id + ' lie').toBeGreaterThan(-leg * 0.2)
      for (let run = 0; run < 2; run += 0.2) expect(lowest(id, { speed: BREEDS[id].pace[1], run }), id + ' run').toBeGreaterThan(-leg * 0.25)
    }
  })
  it('are made of outward faces', () => {
    for (const id of Object.keys(BREEDS) as BreedId[])
      for (const g of Object.values(dogMesh(BREEDS[id]))) {
        const p = g.getAttribute('position')
        const ix = g.index!
        let volume = 0
        const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]
        for (let i = 0; i < ix.count; i += 3) volume += a.fromBufferAttribute(p, ix.getX(i)).dot(b.fromBufferAttribute(p, ix.getX(i + 1)).cross(c.fromBufferAttribute(p, ix.getX(i + 2)))) / 6
        expect(volume).toBeGreaterThan(0)
      }
  })
  it('are many where the city is rough, and the police brings its own', () => {
    expect(strayCount(1)).toBeGreaterThan(strayCount(0.4))
    expect(strayCount(0.1)).toBe(0)
    expect([k9Count(1), k9Count(2), k9Count(4)]).toEqual([0, 1, 2])
    const out = Array.from({ length: 1000 }, (_, i) => petOf(`3_4#${i}`)).filter(Boolean)
    expect(out.length).toBeGreaterThan(80)
    expect(out.length).toBeLessThan(180)
  })
  it('get where they are going', () => {
    const d = newDog('callejero', '#fff', 'stray', 0, 0)
    for (let i = 0; i < 400; i++) {
      goTo(d, 5, 3, 3, 1 / 60)
      d.x += Math.sin(d.yaw) * d.speed / 60
      d.z += Math.cos(d.yaw) * d.speed / 60
    }
    expect(Math.hypot(d.x - 5, d.z - 3)).toBeLessThan(0.7)
  })
})

describe('a dog after somebody', () => {
  const inside = (boxes: number[][]) => (x: number, z: number) => !boxes.some(([x0, z0, x1, z1]) => x > x0! && x < x1! && z > z0! && z < z1!)
  const run = (free: (x: number, z: number) => boolean, x: number, z: number): number => Math.max(...Array.from({ length: 24 }, (_, i) => chase(free, x, z, (i * Math.PI) / 12)))
  const chase = (free: (x: number, z: number) => boolean, x: number, z: number, yaw: number): number => {
    const d = { ...newDog('ovejero', '#000', 'police', 0, 0), yaw }
    for (let t = 0; t < 30; t += 1 / 30) {
      if (goTo(d, x, z, 7, 1 / 30, 0.75, wayRound(d, x, z, free, 1 / 30) ?? d.yaw) < 1.15) return t
      step(d, free, 1 / 30)
    }
    return Infinity
  }
  it('runs straight in the open and round a house, a corner and a dead end', () => {
    expect(run(() => true, 0, 20)).toBeLessThan(4.5)
    expect(run(inside([[-6, 5, 5, 14]]), 0, 20)).toBeLessThan(9)
    expect(run(inside([[-8, 6, 8, 8], [6, -2, 8, 8]]), 2, 14)).toBeLessThan(15)
    expect(run(inside([[-6, 6, 6, 7], [-6, -3, -5, 7], [5, -3, 6, 7]]), 0, 14)).toBeLessThan(12)
  })
})
