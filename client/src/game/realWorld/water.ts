import { CanvasTexture, Color, MeshStandardMaterial, RepeatWrapping } from 'three'
import { timeUniform } from '../timeOfDay'
import { gpu } from '../gpu/registry'

/**
 * River / lagoon water: a glossy standard material whose normal is replaced per pixel by moving wave slopes in world
 * space, so the sun (and the dusk sky) glint across it. One shared material, no extra geometry.
 */
let material: MeshStandardMaterial | null = null

let lake: MeshStandardMaterial | null = null

export function waterMaterial(park = false): MeshStandardMaterial {
  const cached = park ? lake : material
  if (cached) return cached
  const m = new MeshStandardMaterial({ color: new Color(park ? '#379fc7' : '#3b6f7c'), roughness: park ? 0.235 : 0.08, metalness: park ? 0.035 : 0.15, side: 2, transparent: !park, opacity: park ? 1 : 0.94 })
  if (gpu.kit) {
    const node = gpu.kit.water(park, m)
    if (park) lake = node
    else material = node
    return node
  }
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWaterXZ;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWaterXZ = (modelMatrix * vec4(transformed, 1.0)).xz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec2 vWaterXZ;')
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
        {
          vec2 p = vWaterXZ;
          p += 0.42 * sin(p.yx * vec2(.73, .47) + uTime * .29)
             + 0.13 * sin(p.yx * vec2(2.1, 1.7) - uTime * .43);
          float t = uTime;
          // sum of directional waves: slope (dh/dx, dh/dz)
          vec2 s = vec2(0.0);
          vec2 d1 = normalize(vec2(1.0, 0.35)); float k1 = 0.21; s += d1 * k1 * 0.16 * cos(dot(d1, p) * k1 + t * 1.1);
          vec2 d2 = normalize(vec2(-0.4, 1.0)); float k2 = 0.47; s += d2 * k2 * 0.07 * cos(dot(d2, p) * k2 + t * 1.7);
          vec2 d3 = normalize(vec2(0.8, -0.6)); float k3 = 1.13; s += d3 * k3 * 0.03 * cos(dot(d3, p) * k3 + t * 2.6);
          vec2 d4 = normalize(vec2(-0.9, -0.2)); float k4 = 2.7; s += d4 * k4 * 0.012 * cos(dot(d4, p) * k4 + t * 3.9);
          s += 0.017 * vec2(sin(dot(p, vec2(7.2, 4.1)) + t * 2.9), cos(dot(p, vec2(-3.1, 9.5)) - t * 3.1));
          vec3 nWorld = normalize(vec3(-s.x, 1.0, -s.y));
          normal = normalize((viewMatrix * vec4(nWorld, 0.0)).xyz);
        }`,
      )
  }
  if (park) lake = m
  else material = m
  return m
}

/** Soft round glow, white in the centre; used for the pools of light under street lamps at night. */
export function glowTexture(): CanvasTexture {
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const g = canvas.getContext('2d')
  if (g) {
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.45, 'rgba(255,255,255,0.45)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, size, size)
  }
  const t = new CanvasTexture(canvas)
  t.wrapS = t.wrapT = RepeatWrapping
  return t
}
