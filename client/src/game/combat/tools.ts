import { Vector3 } from 'three'
import { create } from 'zustand'
import { DYE, type Club } from '../player/clubKit'

/** What the player can have in their hands, in the order of the number keys. */
export const TOOLS = ['hands', 'gun', 'knife', 'spray1', 'spray2'] as const
export type Tool = (typeof TOOLS)[number]
export const isSpray = (tool: Tool): tool is 'spray1' | 'spray2' => tool === 'spray1' || tool === 'spray2'

const PAINTS: Readonly<Record<Club, readonly (readonly [name: string, colour: string])[]>> = {
  fiebre: [['Aerosol rojo', DYE.red], ['Aerosol negro', '#0d0c0d']],
  guerreros: [['Aerosol azul', DYE.blue], ['Aerosol amarillo', DYE.yellow]],
}
/** The two cans carry the colours of the player's club. */
export const paintOf = (tool: 'spray1' | 'spray2', club: Club): readonly [name: string, colour: string] => PAINTS[club][tool === 'spray1' ? 0 : 1]!
export const toolName = (tool: Tool, club: Club): string => (isSpray(tool) ? paintOf(tool, club)[0] : { hands: 'Manos', gun: 'Revólver', knife: 'Cuchillo' }[tool])

/** Read every frame; `useTools` is the copy for the interface. */
export const tools = {
  held: 'hands' as Tool,
  /** The can is spraying, and where from (world, over the ground). */
  painting: false,
  nozzle: new Vector3(),
}
export const useTools = create<{ held: Tool }>(() => ({ held: 'hands' }))
export function hold(tool: Tool): void {
  tools.held = tool
  tools.painting = false
  useTools.setState({ held: tool })
}
export const nextTool = (tool: Tool): Tool => TOOLS[(TOOLS.indexOf(tool) + 1) % TOOLS.length]!

/** How far the paint reaches (m, from the eyes), the gap between two dots of a line, and the size of a dot. */
export const SPRAY_REACH = 4
export const DOT_GAP = 0.04
export const dotSize = (distance: number): number => 0.09 + 0.05 * Math.min(SPRAY_REACH, distance)
/** Points between two dots so that a line has no holes; a jump (another wall, a corner) starts a new one. */
export function strokePoints(a: Vector3 | null, b: Vector3): Vector3[] {
  const d = a?.distanceTo(b) ?? Infinity
  if (!a || d > 1.2) return [b.clone()]
  const n = Math.max(1, Math.ceil(d / DOT_GAP))
  return Array.from({ length: n }, (_, i) => a.clone().lerp(b, (i + 1) / n))
}
