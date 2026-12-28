import { describe, expect, it } from 'vitest'
import { newGlide, SINK, stepFlight, stepRun, strikeWall, touchDown, TRIM, type Glide, type Hands } from './glider'

const DT = 1 / 60
const hands = (gas = 0, turn = 0, dive = false): Hands => ({ gas, turn, dive })
function fly(g: Glide, h: Hands, seconds: number, from = 50): number {
  let y = from
  for (let t = 0; t < seconds; t += DT) {
    stepFlight(g, h, y, DT)
    y += g.vy * DT
  }
  return y
}
const airborne = (): Glide => ({ ...newGlide(), phase: 'air', v: TRIM, inflate: 1, vy: -SINK })

describe('paramotor', () => {
  it('takes off after a short run, and never without one', () => {
    const g = newGlide()
    for (let t = 0; t < 5; t += DT) expect(stepRun(g, hands(0), DT)).toBe(false)
    let run = 0
    let t = 0
    while (!stepRun(g, hands(1), DT) && t < 20) {
      run += g.v * DT
      t += DT
    }
    expect(g.phase).toBe('air')
    expect(run).toBeGreaterThan(5)
    expect(run).toBeLessThan(24)
  })
  it('climbs with the engine and glides down without it', () => {
    expect(fly(airborne(), hands(1), 10)).toBeGreaterThan(80)
    const y = fly(airborne(), hands(0), 10)
    expect(y).toBeLessThan(35)
    expect(y).toBeGreaterThan(25)
  })
  it('does not climb for ever', () => expect(fly(airborne(), hands(1), 200)).toBeLessThan(231))
  it('turns to the side asked, losing some height', () => {
    const [left, right] = [airborne(), airborne()]
    const y = fly(left, hands(0, 1), 4)
    fly(right, hands(0, -1), 4)
    expect(left.yaw).toBeGreaterThan(1)
    expect(right.yaw).toBeCloseTo(-left.yaw)
    expect(y).toBeLessThan(fly(airborne(), hands(), 4))
  })
  it('lands softly on the brakes and hard from a dive', () => {
    const soft = airborne()
    fly(soft, hands(-1), 1.2)
    expect(touchDown(soft, -soft.vy)).toBe(0)
    const hard = airborne()
    fly(hard, hands(0, 0, true), 3)
    expect(touchDown(hard, -hard.vy)).toBeGreaterThan(5)
  })
  it('stalls when the brakes are held too long, and recovers', () => {
    const g = airborne()
    fly(g, hands(-1), 4.2)
    expect(g.vy).toBeLessThan(-3)
    fly(g, hands(0), 7)
    expect(g.inflate).toBeGreaterThan(0.95)
    expect(g.vy).toBeGreaterThan(-3)
  })
  it('folds against a wall at speed', () => {
    const g = airborne()
    expect(strikeWall(g, 2)).toBe(0)
    expect(strikeWall(g, 11)).toBeGreaterThan(15)
    expect(g.folded).toBeGreaterThan(0)
  })
})
