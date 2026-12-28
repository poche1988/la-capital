import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { combat, queuePunch } from './combat'
import { MOVES } from './moves'
import { DOT_GAP, hold, nextTool, paintOf, strokePoints, TOOLS, tools, toolName, type Tool } from './tools'

describe('what the player holds', () => {
  it('gives each one the cans of their club', () => {
    expect(toolName('spray1', 'fiebre')).toBe('Aerosol rojo')
    expect(toolName('spray2', 'fiebre')).toBe('Aerosol negro')
    expect(toolName('spray1', 'guerreros')).toBe('Aerosol azul')
    expect(toolName('spray2', 'guerreros')).toBe('Aerosol amarillo')
    expect(paintOf('spray1', 'fiebre')[1]).not.toBe(paintOf('spray2', 'fiebre')[1])
  })
  it('goes round all of them and back to the hands', () => {
    const seen: Tool[] = []
    let t: Tool = 'hands'
    for (let i = 0; i < TOOLS.length; i++) seen.push((t = nextTool(t)))
    expect(new Set(seen).size).toBe(5)
    expect(t).toBe('hands')
  })
  it('cuts with the knife instead of punching, and harder', () => {
    Object.assign(combat.player, { move: null, moveT: 9, downT: -1 })
    hold('knife')
    expect(queuePunch(true)).toBe(true)
    expect(combat.player.move).toBe('stab')
    expect(queuePunch()).toBe(false)
    combat.player.moveT = MOVES.stab.time
    expect(queuePunch()).toBe(true)
    expect(combat.player.move).toBe('slash')
    expect(MOVES.stab.damage[0]).toBeGreaterThan(MOVES.cross.damage[0] * 1.8)
    hold('hands')
    expect(tools.held).toBe('hands')
  })
  it('draws lines without holes and does not join one wall to the next', () => {
    const line = strokePoints(new Vector3(0, 1, 0), new Vector3(0.5, 1, 0))
    expect(line.length).toBeGreaterThanOrEqual(0.5 / DOT_GAP)
    expect(line.at(-1)!.x).toBeCloseTo(0.5)
    expect(strokePoints(new Vector3(0, 1, 0), new Vector3(3, 1, 0))).toHaveLength(1)
    expect(strokePoints(null, new Vector3())).toHaveLength(1)
  })
})
