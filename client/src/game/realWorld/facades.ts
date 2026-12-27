import { CanvasTexture, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture } from 'three'
import { nightUniform, sunUniform } from '../timeOfDay'
import { gpu } from '../gpu/registry'
import { SIGN_COLS, SIGN_ROWS } from './facadeAtlas'
import { FACADE_GLSL, MEAN_CONCRETE, MEAN_PLASTER } from './facadeShader'

const SIGN_W = 512
const SIGN_H = 96

/** Invented neighbourhood shops: lettering, board and ink. */
const SIGNS: readonly (readonly [string, string, string, string])[] = [
  ['Café Sur', '#1d3a2f', '#f0e2c0', 'italic 700 58px Georgia'], ['PANADERÍA La Espiga', '#f1e6cf', '#7a2d12', '700 42px Georgia'],
  ['KIOSCO 24 HS', '#c21f1f', '#ffffff', '900 60px Arial'], ['Ferretería El Tornillo', '#1e4f8c', '#ffd93b', '700 44px Arial'],
  ['FARMACIA', '#f4f6f4', '#0d7a3e', '900 62px Arial'], ['Almacén Don Tito', '#40281a', '#e9d3a2', '700 48px Georgia'],
  ['LIBRERÍA', '#22344f', '#f2f2ea', '600 60px Georgia'], ['Rotisería Lo de Marta', '#d9791a', '#241208', '700 44px Arial'],
  ['Heladería Nevada', '#f3d9df', '#8a2445', 'italic 700 50px Georgia'], ['CARNICERÍA', '#f2efe9', '#b01818', '900 58px Arial'],
  ['Verdulería', '#2f6a2d', '#f7f3c8', 'italic 700 58px Georgia'], ['ÓPTICA VISIÓN', '#101418', '#dfe6ea', '300 52px Arial'],
  ['Peluquería Nora', '#2a2430', '#e4b9c9', 'italic 600 52px Georgia'], ['PINTURERÍA', '#ffd21f', '#16202b', '900 58px Arial'],
  ['Pizzería La Esquina', '#7c1512', '#ffe9b3', '700 48px Georgia'], ['LAVADERO', '#e8f0f5', '#1767a5', '800 60px Arial'],
  ['Mercería', '#6a4a7c', '#f3e9f7', 'italic 600 60px Georgia'], ['REPUESTOS', '#12161a', '#ff7a1a', '900 60px Arial'],
  ['Dietética Semilla', '#e9ecd9', '#4a6a2a', '600 48px Georgia'], ['BAR EL PUENTE', '#17130f', '#d9a441', '700 56px Georgia'],
  ['Zapatería Paso', '#cfc4b2', '#30241b', '600 54px Georgia'], ['CELULARES', '#0f1530', '#38d0ff', '900 60px Arial'],
  ['Inmobiliaria Paraná', '#ffffff', '#12395f', '700 46px Arial'], ['MUEBLES', '#8a6a45', '#fbf4e6', '800 62px Arial'],
  ['Fiambrería', '#f5f0dc', '#a3341d', 'italic 700 58px Georgia'], ['GIMNASIO', '#1b1b1d', '#e5f02e', '900 62px Arial'],
  ['Florería Jacarandá', '#efe6f2', '#5b3a82', 'italic 600 46px Georgia'], ['VETERINARIA', '#e6f3ef', '#12766a', '800 54px Arial'],
  ['Bicicletería', '#23506b', '#f4f1e6', '700 56px Arial'], ['COTILLÓN', '#e0338a', '#fff7a8', '900 62px Arial'],
  ['Tienda La Ronda', '#ded5c4', '#3c4a3a', '600 52px Georgia'], ['CERRAJERÍA', '#f2c31a', '#1a1a1a', '900 56px Arial'],
]

let signs: CanvasTexture | null = null
let material: MeshStandardMaterial | null = null

function signBoards(): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = SIGN_COLS * SIGN_W
  canvas.height = SIGN_ROWS * SIGN_H
  const g = canvas.getContext('2d')
  if (g) {
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    SIGNS.forEach(([label, board, ink, font], i) => {
      // Row 0 is the bottom one: canvas textures are flipped.
      const [x, y] = [(i % SIGN_COLS) * SIGN_W, (SIGN_ROWS - 1 - Math.floor(i / SIGN_COLS)) * SIGN_H]
      g.fillStyle = board
      g.fillRect(x, y, SIGN_W, SIGN_H)
      const fade = g.createLinearGradient(0, y, 0, y + SIGN_H)
      fade.addColorStop(0, 'rgba(0,0,0,.22)')
      fade.addColorStop(0.2, 'rgba(255,255,255,.05)')
      fade.addColorStop(1, 'rgba(40,25,10,.2)')
      g.fillStyle = fade
      g.fillRect(x, y, SIGN_W, SIGN_H)
      g.strokeStyle = ink
      g.globalAlpha = 0.5
      g.lineWidth = 2
      g.strokeRect(x + 7, y + 7, SIGN_W - 14, SIGN_H - 14)
      g.globalAlpha = 1
      g.fillStyle = ink
      g.font = font
      g.fillText(label, x + SIGN_W / 2, y + SIGN_H / 2 + 3, SIGN_W - 40)
    })
  }
  const t = new CanvasTexture(canvas)
  t.colorSpace = SRGBColorSpace
  t.minFilter = LinearMipmapLinearFilter
  return t
}

/** CC0 Poly Haven sets in /textures: painted plaster (new), exposed brick and rough concrete (shared with roofs and paving). */
const loader = new TextureLoader()
function wallTexture(name: string, srgb: boolean): Texture {
  const t = loader.load(`${import.meta.env.BASE_URL}textures/${name}.jpg`)
  t.wrapS = t.wrapT = RepeatWrapping
  t.anisotropy = 8
  t.minFilter = LinearMipmapLinearFilter
  if (srgb) t.colorSpace = SRGBColorSpace
  return t
}

let finishes: Record<string, { value: unknown }> | null = null
function finishUniforms(): Record<string, { value: unknown }> {
  finishes ??= {
    fPlD: { value: wallTexture('beige_wall_001_diff', true) },
    fPlN: { value: wallTexture('beige_wall_001_nor', false) },
    fBrD: { value: wallTexture('brick_wall_001_diff', true) },
    fBrN: { value: wallTexture('brick_wall_001_nor', false) },
    fCoD: { value: wallTexture('rough_concrete_diff', true) },
    fCoN: { value: wallTexture('rough_concrete_nor', false) },
  }
  return finishes
}

/** Level of detail of a sign seen with a pixel `metres` wide (boards are about 3 m across). */
const SIGN_TEXELS = SIGN_W / 3

/**
 * Shader patch for the facades.
 * - Wall finish: painted plaster, exposed brick, board-marked concrete or stone cladding, projected in world space along
 *   each wall with its normal map, plus soot, damp at the foot, faded party walls and a stone plinth (zócalo).
 * - Openings: `facadeBay` (facadeShader.ts) draws recessed windows, doors, garages and shops with rooms behind the glass.
 */
export function patchFacade(shader: { uniforms: Record<string, { value: unknown }>; vertexShader: string; fragmentShader: string }): void {
  shader.uniforms.uNight = nightUniform
  shader.uniforms.uSun = sunUniform
  shader.uniforms.fSigns = { value: signs }
  Object.assign(shader.uniforms, finishUniforms())
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec4 aBay;\nflat varying vec4 vBay;\nvarying vec2 vPanel;\nvarying vec3 vFacW;\nvarying float vFacLift;\nflat varying vec3 vFacN;')
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vBay = aBay;
      vPanel = uv;
      vFacW = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vFacLift = reliefLift(vFacW.xz);
      vFacN = normalize(mat3(modelMatrix) * objectNormal);`,
    )
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      uniform float uNight;
      uniform vec3 uSun;
      uniform sampler2D fSigns;
      uniform sampler2D fPlD; uniform sampler2D fPlN; uniform sampler2D fBrD; uniform sampler2D fBrN; uniform sampler2D fCoD; uniform sampler2D fCoN;
      flat varying vec4 vBay;
      varying float vFacLift;
      varying vec2 vPanel;
      varying vec3 vFacW;
      flat varying vec3 vFacN;
      float facLum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
      ${FACADE_GLSL}`,
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec3 facN = normalize(vFacN);
      float facLevel = step(0.5, abs(facN.y));
      vec3 facT = facLevel > 0.5 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(facN.z, 0.0, -facN.x));
      vec3 facB = facLevel > 0.5 ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 1.0, 0.0);
      vec2 facUv = vec2(dot(vFacW, facT), dot(vFacW, facB));
      float facCode = floor(vBay.y + 0.5);
      float facFinish = mod(floor(facCode / 16.0), 4.0);
      float facParty = step(abs(mod(facCode, 16.0) - 7.0), 0.5);
      vec3 facEye = vFacW + vec3(0.0, vFacLift, 0.0) - cameraPosition;
      float facDeep = max(-dot(facEye, facN), 0.02);
      vec3 facRay = vec3(clamp(vec2(dot(facEye, facT), facEye.y) / facDeep, -9.0, 9.0), 1.0);
      vec2 facPx = max(fwidth(vPanel), vec2(0.0015));
      vec3 facSun = vec3(dot(uSun, facT), uSun.y, dot(uSun, facN));
      mat4 facBay = facadeBay(vPanel, vBay.zw, facCode, vBay.x, uNight, facRay, facPx, facSun);
      float facWall = 1.0 - facBay[0].a;

      vec3 facTint = vColor.rgb / max(max(vColor.r, max(vColor.g, vColor.b)), 0.05);
      const float facMeanCo = ${MEAN_CONCRETE};
      float facDirt = facLum(texture2D(fCoD, facUv / vec2(4.0, 23.0)).rgb) / facMeanCo;
      float facBlot = 0.65 * fNoise(facUv * vec2(0.34, 0.27)) + 0.35 * fNoise(facUv * vec2(1.3, 0.9));
      vec3 facBrick = texture2D(fBrD, facUv / 2.2).rgb;
      float facPlinth = (1.0 - step(0.5, facFinish)) * (1.0 - facLevel) * (1.0 - facParty) * (1.0 - smoothstep(0.86, 0.9, vFacW.y));
      float facShade = max(vColor.r, max(vColor.g, vColor.b));
      vec3 facCol = diffuseColor.rgb;
      if (facFinish < 0.5) {
        float d = facLum(texture2D(fPlD, facUv / 3.0).rgb) / ${MEAN_PLASTER};
        facCol *= 0.78 * clamp(d, 0.78, 1.2) * mix(1.0, clamp(facDirt, 0.7, 1.06), 0.3 + 0.35 * facParty);
      } else if (facFinish < 1.5) {
        facCol = facBrick * mix(vec3(1.0), facTint, 0.18) * 1.35 * facShade;
      } else if (facFinish < 2.5) {
        facCol = vec3(clamp(0.6 + 0.4 * facLum(texture2D(fCoD, facUv / 3.2).rgb) / facMeanCo, 0.88, 1.1) * 0.4) * mix(vec3(1.0), facTint, 0.3) * clamp(facDirt, 0.9, 1.05) * facShade;
        // Shuttering joints of cast concrete.
        facCol *= 1.0 - 0.16 * max(fLine(fract(facUv.x / 2.44) * 2.44 - 1.22, 0.02, facPx.x), fLine(fract(facUv.y / 1.22) * 1.22 - 0.61, 0.02, facPx.y));
      } else {
        // Ground floor cladding in stone slabs.
        vec2 slab = vec2(facUv.x / 0.9, facUv.y / 0.6);
        float lay = fRand(floor(slab.x) + floor(slab.y) * 57.0);
        facCol = vec3(clamp(facLum(texture2D(fCoD, facUv / 1.1).rgb) / facMeanCo, 0.84, 1.16)) * mix(vec3(0.2, 0.195, 0.19), vec3(0.36, 0.33, 0.29), step(0.5, fRand(floor(facTint.b * 91.0)))) * (0.9 + 0.2 * lay);
        facCol *= 1.0 - 0.5 * max(fLine(fract(slab.x) * 0.9 - 0.45, 0.022, facPx.x), fLine(fract(slab.y) * 0.6 - 0.3, 0.022, facPx.y));
      }
      // Party walls: cheap grey render, damp stains and patches where it fell off the brick.
      vec3 facBare = mix(vec3(facLum(facCol)) * vec3(0.9, 0.87, 0.82), facBrick * 0.95, smoothstep(0.03, 0.05, facBlot * (0.75 + 0.25 * clamp(facDirt, 0.4, 1.6)) - 0.72));
      facCol = mix(facCol, facBare * clamp(facDirt, 0.72, 1.08), facParty * 0.85);
      vec3 facStone = vec3(clamp(facLum(texture2D(fCoD, facUv / 1.4).rgb) / facMeanCo, 0.84, 1.16) * 0.27) * vec3(1.0, 0.97, 0.93);
      facCol = mix(facCol, facStone, facPlinth);
      facCol *= (0.86 + 0.22 * facBlot) * (1.0 - 0.28 * exp(-2.2 * max(vFacW.y, 0.0))) * facBay[2].w;
      vec4 facSign = textureLod(fSigns, facBay[3].xy, max(0.0, log2(facPx.x * ${SIGN_TEXELS.toFixed(1)})));
      vec3 facOpen = mix(facBay[0].rgb, facSign.rgb, facBay[3].z);
      diffuseColor.rgb = mix(facOpen, facCol, facWall);`,
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      roughnessFactor = mix(facBay[2].z, roughnessFactor, facWall);`,
    )
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      vec3 facNm;
      if (facPlinth > 0.5) facNm = (texture2D(fCoN, facUv / 1.4).xyz * 2.0 - 1.0) * vec3(0.22, 0.22, 1.0);
      else if (facFinish < 0.5) facNm = texture2D(fPlN, facUv / 3.0).xyz * 2.0 - 1.0;
      else if (facFinish < 1.5) facNm = (texture2D(fBrN, facUv / 2.2).xyz * 2.0 - 1.0) * vec3(1.6, 1.6, 1.0);
      else facNm = (texture2D(fCoN, facUv / 3.2).xyz * 2.0 - 1.0) * vec3(0.22, 0.22, 1.0);
      facNm = mix(vec3(facBay[2].xy, 1.0), facNm, facWall);
      vec3 facWorldN = normalize(facT * facNm.x + facB * facNm.y + facN * max(facNm.z, 0.2));
      normal = normalize((viewMatrix * vec4(facWorldN, 0.0)).xyz);`,
    )
    .replace(
      '#include <emissivemap_fragment>',
      `totalEmissiveRadiance = facBay[1].rgb + facSign.rgb * facBay[3].z * uNight * 0.55;`,
    )
}

/** One shared material (one draw call per chunk) for every facade. */
export function facadeMaterial(): MeshStandardMaterial {
  if (material) return material
  signs = signBoards()
  material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 })
  material.defines = { ...material.defines, RELIEF_LEVEL: '' }
  if (gpu.kit) material = gpu.kit.facade(material, { signs, signTexels: SIGN_TEXELS, finishes: Object.fromEntries(Object.entries(finishUniforms()).map(([k, u]) => [k, u.value])) as never })
  else {
    material.onBeforeCompile = patchFacade
    material.customProgramCacheKey = () => 'facade'
  }
  return material
}
