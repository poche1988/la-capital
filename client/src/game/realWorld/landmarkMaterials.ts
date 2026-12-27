import { Color, DoubleSide, MeshBasicMaterial, MeshStandardMaterial, type Material } from 'three'
import { nightGlows } from '../timeOfDay'
import { makeTriplanarMaterial, type TriplanarOptions } from './triplanar'
import { waterMaterial } from './water'

/**
 * Materials of the landmark models, by the names tools/assets/landmarks/kit.py gives them. Vertex colours are the real colour of each
 * surface, so every texture is divided by its own mean colour: the landmark textures are stored with a neutral mean of 0.45.
 */
type Stone = Omit<TriplanarOptions, 'vertexColors'> & { readonly mean?: readonly [number, number, number] }
const NEUTRAL = 1 / 0.45
const PLASTER = [2.94, 3.81, 5.32] as const
const CONCRETE = [2.05, 2.13, 2.94] as const
const STONES: Readonly<Record<string, Stone>> = {
  plaster: { name: 'beige_wall_001', tileSize: 4, brightness: 1, normalStrength: 0.3, mean: PLASTER, flood: 0.42 },
  marble: { name: 'beige_wall_001', tileSize: 2.6, brightness: 1, normalStrength: 0.12, roughness: 0.55, mean: PLASTER, flood: 0.45 },
  trav: { name: 'travertine_blocks', tileSize: 3.2, brightness: NEUTRAL, normalStrength: 0.9, roughness: 0.9, flood: 0.42 },
  brick: { name: 'brick_wall_001', tileSize: 1.8, brightness: 1, normalStrength: 0.7, mean: [7.15, 12.96, 19.5], flood: 0.3 },
  concrete: { name: 'rough_concrete', tileSize: 3.4, brightness: 1, normalStrength: 0.4, mean: CONCRETE },
  granite: { name: 'rough_concrete', tileSize: 1.3, brightness: 1, normalStrength: 0.25, roughness: 0.62, mean: CONCRETE, flood: 0.25 },
  slate: { name: 'roof_slates_02', tileSize: 2.2, brightness: NEUTRAL, normalStrength: 0.8, flood: 0.2 },
  tile: { name: 'clay_roof_tiles_02', tileSize: 2, brightness: NEUTRAL },
  zinc: { name: 'corrugated_iron_02', tileSize: 1.8, brightness: NEUTRAL, roughness: 0.75 },
  paving: { name: 'large_grey_tiles', tileSize: 2.4, brightness: NEUTRAL, normalStrength: 0.6 },
}
const PLAIN: Readonly<Record<string, ConstructorParameters<typeof MeshStandardMaterial>[0]>> = {
  bronze: { roughness: 0.48, metalness: 0.55 },
  gold: { roughness: 0.3, metalness: 0.85 },
  metal: { roughness: 0.5, metalness: 0.45 },
  paint: { roughness: 0.6 },
  wood: { roughness: 0.62 },
  cloth: { roughness: 0.9, side: DoubleSide },
  // Old panes: they show the sky and a pale interior rather than a black hole.
  glass: { roughness: 0.14, metalness: 0.35, envMapIntensity: 2.4, color: new Color(1.9, 1.95, 2) },
  foam: { roughness: 0.5, transparent: true, opacity: 0.6, depthWrite: false },
}

const made = new Map<string, Material>()
const glow = (target: object, prop: string, base: number, gain: number) => void nightGlows.push({ target: target as Record<string, unknown>, prop, base, gain })

export function landmarkMaterial(name: string): Material {
  let m = made.get(name)
  if (!m) made.set(name, (m = make(name)))
  return m
}

/** Flat ground wins over the city's lawns (-1) and gives way to its sidewalks (-2) and asphalt (-3). */
function ground<M extends Material>(m: M, offset: number): M {
  m.polygonOffset = true
  m.polygonOffsetFactor = m.polygonOffsetUnits = offset
  return m
}

function make(name: string): Material {
  const stone = STONES[name]
  if (stone) {
    const { mean, ...options } = stone
    const m = makeTriplanarMaterial({ ...options, vertexColors: true })
    if (mean) m.color.setRGB(...mean)
    if (name === 'paving') ground(m, -1.5)
    return m
  }
  if (name === 'water') return waterMaterial()
  if (name === 'grass') return ground(makeTriplanarMaterial({ name: 'lawn', tileSize: 3.2, brightness: 1.45, normalStrength: 0.8 }), -1.8)
  if (name === 'flame') return new MeshBasicMaterial({ vertexColors: true, color: new Color(2.4, 2, 1.8), transparent: true, opacity: 0.85 })
  // Windows with the lights on, lanterns, and the paler panes that stay dark.
  if (name === 'lit' || name === 'lampglass') {
    const lamp = name === 'lampglass'
    const m = new MeshStandardMaterial({ vertexColors: true, roughness: lamp ? 0.4 : 0.16, metalness: lamp ? 0 : 0.3, envMapIntensity: lamp ? 1.3 : 2.4, color: lamp ? '#ffffff' : new Color(1.9, 1.95, 2), emissive: lamp ? '#ffd9a0' : '#ffc27a', emissiveIntensity: 0 })
    glow(m, 'emissiveIntensity', lamp ? 0.12 : 0, lamp ? 5 : 0.85)
    return m
  }
  return new MeshStandardMaterial({ vertexColors: true, ...(PLAIN[name] ?? PLAIN.paint) })
}
