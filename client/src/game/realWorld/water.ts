import { Matrix4, type Texture, CanvasTexture, Color, MeshStandardMaterial, RepeatWrapping } from 'three'
import { timeUniform } from '../timeOfDay'
import { gpu } from '../gpu/registry'

/**
 * River / lagoon water: a glossy standard material whose normal is replaced per pixel by moving wave slopes in world
 * space, so the sun (and the dusk sky) glint across it. One shared material, no extra geometry.
 */
let material: MeshStandardMaterial | null = null

export const reflection = {
  map: { value: null as Texture | null },
  projection: { value: new Matrix4() },
  enabled: { value: false },
}

let lake: MeshStandardMaterial | null = null
let pool: MeshStandardMaterial | null = null

/** `park`: the lake of Parque Independencia; `level`: chunk water, whose vertices carry the height of the sheet. */
export function waterMaterial(park = false, level = false): MeshStandardMaterial {
  const cached = park ? lake : level ? material : pool
  if (cached) return cached
  const m = new MeshStandardMaterial({ color: new Color(park ? '#174a5e' : '#3b6f7c'), roughness: park ? 0.135 : 0.08, metalness: park ? 0.23 : 0.15, side: 2, transparent: !park, opacity: park ? 1 : 0.94 })
  if (gpu.kit) {
    const node = gpu.kit.water(park, m, level)
    if (park) lake = node
    else if (level) material = node
    else pool = node
    return node
  }
  if (level) m.defines = { ...m.defines, RELIEF_LEVEL: '' }
  m.customProgramCacheKey = () => park ? 'shore' : 'river'
  m.onBeforeCompile = (shader) => {
    if (park) {
      Object.assign(shader.uniforms, { shore: reflection.map, shoreVP: reflection.projection, hasShore: reflection.enabled })
      shader.fragmentShader = 'uniform sampler2D shore; uniform mat4 shoreVP; uniform bool hasShore;\n' + shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `if (hasShore) {
          vec4 q = shoreVP * vec4(vWaterXZ.x, .042 + vWaterLift, vWaterXZ.y, 1.);
          vec3 n = inverseTransformDirection(normal, viewMatrix);
          vec2 uv = .5 + .5*q.xy/max(.001,q.w) + n.xz*vec2(.065,.135);
          vec2 edge = min(uv, 1.-uv);
          float fade = smoothstep(.0,.04,min(edge.x,edge.y))*step(.001,q.w);
          // Filter across ripples in premultiplied space before recovering shore colour.
          vec2 spread = vec2(.001, .0035) * (1. + 5.*length(n.xz));
          vec4 r = .5*texture2D(shore, uv)
                 + .25*(texture2D(shore, uv+spread) + texture2D(shore, uv-spread));
          float fresnel = 1.-abs(dot(normal,normalize(vViewPosition)));
          outgoingLight = mix(outgoingLight,r.rgb/max(.001,r.a),fade*r.a*(.45+.46*fresnel*fresnel));
        }
        #include <opaque_fragment>`)
    }
    shader.uniforms.uTime = timeUniform
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWaterXZ;\nvarying float vWaterLift;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWaterXZ = (modelMatrix * vec4(transformed, 1.0)).xz;\nvWaterLift = reliefLift(vWaterXZ);')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec2 vWaterXZ;\nvarying float vWaterLift;')
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
        {
          vec2 p = vWaterXZ;
          p += 0.85 * sin(p.yx * vec2(.73, .47) + uTime * .29)
             + 0.26 * sin(p.yx * vec2(2.1, 1.7) - uTime * .43);
          float t = uTime;
          // sum of directional waves: slope (dh/dx, dh/dz)
          vec2 s = vec2(0.0);
          p += vec2(.16*sin(p.y*3.2+t),.12*cos(p.x*4.3-t*.64));
          vec2 d1 = normalize(vec2(1.0, 0.35)); float k1 = 0.21; s += d1 * k1 * 0.16 * cos(dot(d1, p) * k1 + t * 1.1);
          vec2 d2 = normalize(vec2(-0.4, 1.0)); float k2 = 0.47; s += d2 * k2 * 0.07 * cos(dot(d2, p) * k2 + t * 1.7);
          vec2 d3 = normalize(vec2(0.8, -0.6)); float k3 = 1.13; s += d3 * k3 * 0.03 * cos(dot(d3, p) * k3 + t * 2.6);
          vec2 d4 = normalize(vec2(-0.9, -0.2)); float k4 = 2.7; s += d4 * k4 * 0.012 * cos(dot(d4, p) * k4 + t * 3.9);
          s += 0.017 * vec2(sin(dot(p, vec2(7.2, 4.1)) + t * 2.9), cos(dot(p, vec2(-3.1, 9.5)) - t * 3.1));
          s += .032*vec2(sin(dot(p,vec2(11.4,3.7)) + t*3.2 + 1.7*sin(p.y*5.)),
                        cos(dot(p,vec2(-4.1,14.8)) - t*3.7 + 1.1*cos(p.x*6.)));
          ${park ? 's *= .4; // a sheltered park lake: small, soft ripples' : ''}
          vec3 nWorld = normalize(vec3(-s.x, 1.0, -s.y));
          normal = normalize((viewMatrix * vec4(nWorld, 0.0)).xyz);
        }`,
      )
  }
  if (park) lake = m
  else if (level) material = m
  else pool = m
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
