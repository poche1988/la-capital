import { CanvasTexture, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture } from 'three'
import { nightUniform } from '../timeOfDay'
import { gpu } from '../gpu/registry'
import { openings, ATLAS_COLS, ATLAS_H, ATLAS_ROWS, ATLAS_W, Bay, CELL_H, CELL_W, FINISH_STRIDE } from './facadeAtlas'

/** Style per atlas column: how the windows look. Plaster is near-white so the per-building vertex colour tints it. */
interface Style {
  readonly winW: number
  readonly winH: number
  readonly frame: string
  readonly shutters: string | null
  readonly arch: boolean
  readonly grille: boolean
  readonly awning: readonly [string, string]
}

const STYLES: readonly Style[] = [
  { winW: openings[0][0], winH: openings[0][1], frame: '#f4f1ea', shutters: null, arch: false, grille: false, awning: ['#b3261e', '#f2ede2'] },
  { winW: openings[1][0], winH: openings[1][1], frame: '#5b3a22', shutters: '#3f6b3a', arch: false, grille: false, awning: ['#1f5a8a', '#f2ede2'] },
  { winW: openings[2][0], winH: openings[2][1], frame: '#2e2e30', shutters: null, arch: true, grille: true, awning: ['#2f6a3d', '#f2ede2'] },
  { winW: openings[3][0], winH: openings[3][1], frame: '#cfcfcf', shutters: null, arch: false, grille: false, awning: ['#c9892b', '#f2ede2'] },
  { winW: openings[4][0], winH: openings[4][1], frame: '#f4f1ea', shutters: '#7a4a2a', arch: true, grille: false, awning: ['#6b2d6b', '#f2ede2'] },
  { winW: openings[5][0], winH: openings[5][1], frame: '#3a3a3c', shutters: null, arch: false, grille: true, awning: ['#a31f1f', '#e8e2d0'] },
  { winW: openings[6][0], winH: openings[6][1], frame: '#e9e2cf', shutters: '#2f4f6b', arch: false, grille: false, awning: ['#2d7f7a', '#f2ede2'] },
  { winW: openings[7][0], winH: openings[7][1], frame: '#4a3524', shutters: null, arch: true, grille: false, awning: ['#8a6d1c', '#f2ede2'] },
]

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

function plaster(g: CanvasRenderingContext2D, r: () => number): void {
  g.fillStyle = '#f3efe7'
  g.fillRect(0, 0, CELL_W, CELL_H)
  for (let i = 0; i < 420; i++) {
    const v = 205 + Math.floor(r() * 50)
    g.fillStyle = `rgba(${v},${v - 2},${v - 6},0.35)`
    g.fillRect(r() * CELL_W, r() * CELL_H, 1 + r() * 3, 1 + r() * 3)
  }
  // weathering streaks under the storey line
  const grad = g.createLinearGradient(0, 0, 0, CELL_H)
  grad.addColorStop(0, 'rgba(60,50,40,0)')
  grad.addColorStop(1, 'rgba(60,50,40,0.14)')
  g.fillStyle = grad
  g.fillRect(0, 0, CELL_W, CELL_H)
  // slab line / cornice at the storey boundary
  g.fillStyle = 'rgba(0,0,0,0.12)'
  g.fillRect(0, CELL_H - 6, CELL_W, 6)
  g.fillStyle = 'rgba(255,255,255,0.35)'
  g.fillRect(0, 0, CELL_W, 3)
}

/** Emissive mask drawn in parallel with the colour atlas: only window glass is bright. */
let glow: CanvasRenderingContext2D | null = null

function glass(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  if (glow) {
    const lg = glow.createLinearGradient(x, y, x, y + h)
    lg.addColorStop(0, '#fff2cf')
    lg.addColorStop(1, '#ffc46b')
    glow.fillStyle = lg
    glow.fillRect(x + 1, y + 1, w - 2, h - 2)
  }
  const grad = g.createLinearGradient(x, y, x + w, y + h)
  grad.addColorStop(0, '#6d8396')
  grad.addColorStop(0.5, '#27343f')
  grad.addColorStop(1, '#161d24')
  g.fillStyle = grad
  g.fillRect(x, y, w, h)
  g.fillStyle = 'rgba(255,255,255,0.16)'
  g.beginPath()
  g.moveTo(x, y + h * 0.55)
  g.lineTo(x + w * 0.55, y)
  g.lineTo(x + w * 0.8, y)
  g.lineTo(x, y + h * 0.8)
  g.closePath()
  g.fill()
}

function windowAt(g: CanvasRenderingContext2D, st: Style, cx: number, top: number, w: number, h: number): void {
  const x = cx - w / 2
  // reveal shadow
  g.fillStyle = 'rgba(0,0,0,0.28)'
  g.fillRect(x - 5, top - 4, w + 10, h + 9)
  if (st.shutters) {
    const sw = w * 0.42
    for (const sx of [x - sw - 3, x + w + 3]) {
      g.fillStyle = st.shutters
      g.fillRect(sx, top, sw, h)
      g.fillStyle = 'rgba(0,0,0,0.3)'
      for (let ly = top + 4; ly < top + h - 2; ly += 5) g.fillRect(sx + 2, ly, sw - 4, 1.5)
    }
  }
  g.fillStyle = st.frame
  g.fillRect(x - 3, top - 3, w + 6, h + 6)
  if (st.arch) {
    g.beginPath()
    g.arc(cx, top - 3, w / 2 + 3, Math.PI, 0)
    g.fill()
  }
  glass(g, x, top, w, h)
  g.fillStyle = st.frame
  g.fillRect(cx - 1.5, top, 3, h)
  g.fillRect(x, top + h * 0.45, w, 3)
  // sill
  g.fillStyle = '#d8d2c4'
  g.fillRect(x - 6, top + h + 3, w + 12, 5)
  g.fillStyle = 'rgba(0,0,0,0.25)'
  g.fillRect(x - 6, top + h + 8, w + 12, 2)
  if (st.grille) {
    g.strokeStyle = '#1d1d1f'
    g.lineWidth = 2
    for (let gx = x; gx <= x + w; gx += w / 4) {
      g.beginPath()
      g.moveTo(gx, top)
      g.lineTo(gx, top + h)
      g.stroke()
    }
  }
}

function drawCell(g: CanvasRenderingContext2D, st: Style, row: number, seed: number): void {
  const r = rng(seed)
  plaster(g, r)
  const cx = CELL_W / 2
  if (row === Bay.Window) {
    const w = CELL_W * st.winW
    const h = CELL_H * st.winH
    windowAt(g, st, cx, (CELL_H - h) / 2 - 4, w, h)
  } else if (row === Bay.Balcony) {
    const w = CELL_W * st.winW * 0.9
    const h = CELL_H * 0.6
    windowAt(g, { ...st, grille: false }, cx, 20, w, h + 31)
    g.fillStyle = 'rgba(0,0,0,0.22)'
    g.fillRect(4, CELL_H - 12, CELL_W - 8, 12)
  } else if (row === Bay.Door) {
    g.fillStyle = 'rgba(0,0,0,0.25)'
    g.fillRect(cx - 40, 18, 80, CELL_H - 18)
    g.fillStyle = st.frame
    g.fillRect(cx - 36, 22, 72, CELL_H - 26)
    g.fillStyle = st.shutters ?? '#4a3020'
    g.fillRect(cx - 30, 28, 60, CELL_H - 34)
    glass(g, cx - 22, 36, 44, 42)
    g.fillStyle = 'rgba(0,0,0,0.25)'
    g.fillRect(cx - 24, 88, 48, 3)
    g.fillRect(cx - 24, 118, 48, 3)
    g.fillStyle = '#d4b24a'
    g.beginPath()
    g.arc(cx + 22, 108, 3, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#a9a39a'
    g.fillRect(cx - 42, CELL_H - 8, 84, 8)
    g.fillStyle = '#1c1c1c'
    g.fillRect(cx + 44, 80, 14, 14) // street number plate
    g.fillStyle = '#f2f2f2'
    g.font = 'bold 11px sans-serif'
    g.fillText(String(10 + (seed % 90)), cx + 46, 91)
  } else {
    // shop front: big window, striped awning, roller-shutter box
    g.fillStyle = 'rgba(0,0,0,0.25)'
    g.fillRect(14, 54, CELL_W - 28, CELL_H - 62)
    glass(g, 20, 62, CELL_W - 40, CELL_H - 84)
    g.fillStyle = st.frame
    g.fillRect(cx - 1.5, 62, 3, CELL_H - 84)
    g.fillRect(14, CELL_H - 24, CELL_W - 28, 14)
    // Shelves, counter and mullions remain dark against the interior at night.
    if (glow) {
      glow.clearRect(cx - 2, 62, 4, CELL_H - 84)
      glow.fillStyle = 'rgba(12, 10, 18, 0.67)'
      for (const line of [104, 132]) {
        glow.fillRect(23, line, CELL_W - 46, 4)
        for (let slot = 0; slot < 14; slot++) {
          const h = 5 + r() * 12
          glow.fillRect(25 + slot * 10, line - h, 6, h)
        }
      }
      glow.fillStyle = '#14121d'
      glow.fillRect(21, 137, CELL_W - 42, 17)
    }
    g.fillStyle = st.awning[0]
    g.fillRect(5, 3, CELL_W - 10, 28)
    g.fillStyle = st.awning[1]
    g.font = 'bold 15px sans-serif'
    g.textAlign = 'center'
    const label = ['CAFÉ SUR', 'LA DÁRSENA', 'ALMACÉN', 'EL PATIO', 'LA ISLA', 'LIBROS', 'LA RONDA', 'LAS PALMAS'][seed % 8] ?? 'CAFÉ'
    g.fillText(label, cx, 23)
    if (glow) {
      glow.fillStyle = '#ffb362'
      glow.font = g.font
      glow.textAlign = 'center'
      glow.fillText(label, cx, 23)
    }
    const stripe = (CELL_W - 12) / 8
    for (let i = 0; i < 8; i++) {
      g.fillStyle = st.awning[i % 2] ?? st.awning[0]
      g.fillRect(6 + i * stripe, 31, stripe, 23)
    }
    g.fillStyle = 'rgba(0,0,0,0.3)'
    g.fillRect(6, 54, CELL_W - 12, 5)
    g.fillStyle = 'rgba(255,240,200,0.55)'
    g.fillRect(36, 78, CELL_W - 72, 6)
  }
}

let atlas: CanvasTexture | null = null
let glowAtlas: CanvasTexture | null = null
let material: MeshStandardMaterial | null = null

/**
 * Builds the colour atlas and its companion mask. The mask's red channel is the night glow (window glass, signs);
 * its green channel marks bare wall, the pixels left as plain plaster, where the shader lays the real wall finish.
 */
function buildAtlas(): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = ATLAS_W
  canvas.height = ATLAS_H
  const glowCanvas = document.createElement('canvas')
  glowCanvas.width = ATLAS_W
  glowCanvas.height = ATLAS_H
  const g = canvas.getContext('2d', { willReadFrequently: true })
  const gg = glowCanvas.getContext('2d', { willReadFrequently: true })
  if (g && gg) {
    gg.fillStyle = '#000'
    gg.fillRect(0, 0, ATLAS_W, ATLAS_H)
    const bare = new Uint8Array(ATLAS_W * ATLAS_H)
    for (let col = 0; col < ATLAS_COLS; col++)
      for (let row = 0; row < ATLAS_ROWS; row++) {
        const seed = col * 31 + row * 7 + 3
        const [x0, y0] = [col * CELL_W, row * CELL_H]
        for (const ctx of [g, gg]) {
          ctx.save()
          ctx.translate(x0, y0)
          ctx.beginPath()
          ctx.rect(0, 0, CELL_W, CELL_H)
          ctx.clip()
        }
        // The plain wall first, to compare against once the openings are drawn over it.
        plaster(g, rng(seed))
        const wall = g.getImageData(x0, y0, CELL_W, CELL_H).data
        glow = gg
        drawCell(g, STYLES[col] ?? STYLES[0] ?? ({} as Style), row, seed)
        glow = null
        g.restore()
        gg.restore()
        const done = g.getImageData(x0, y0, CELL_W, CELL_H).data
        for (let p = 0; p < CELL_W * CELL_H; p++) {
          const q = p * 4
          const same = done[q] === wall[q] && done[q + 1] === wall[q + 1] && done[q + 2] === wall[q + 2]
          if (same) bare[(y0 + Math.floor(p / CELL_W)) * ATLAS_W + x0 + (p % CELL_W)] = 255
        }
      }
    const mask = gg.getImageData(0, 0, ATLAS_W, ATLAS_H)
    for (let p = 0; p < ATLAS_W * ATLAS_H; p++) {
      mask.data[p * 4 + 1] = bare[p] ?? 0
      mask.data[p * 4 + 2] = 0
      mask.data[p * 4 + 3] = 255
    }
    gg.putImageData(mask, 0, 0)
  }
  glowAtlas = new CanvasTexture(glowCanvas)
  glowAtlas.minFilter = LinearMipmapLinearFilter
  const t = new CanvasTexture(canvas)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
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

/**
 * Shader patch for the facades.
 * - Wall finish: on bare-wall pixels, painted plaster with grime streaks, exposed brick or board-marked concrete, projected
 *   in world space along each wall, with its normal map; a grey stone plinth (zócalo) under plastered walls.
 * - Night: each bay (a per-vertex id) lights its window with a warm or cool tint.
 */
export function patchWindowLights(shader: { uniforms: Record<string, { value: unknown }>; vertexShader: string; fragmentShader: string }): void {
  shader.uniforms.uNight = nightUniform
  Object.assign(shader.uniforms, finishUniforms())
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float aBay;\nflat varying float vBay;\nvarying vec3 vFacW;\nvarying vec3 vFacN;')
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vBay = aBay;
      vFacW = vec3((modelMatrix * vec4(transformed, 1.0)).xz, transformed.y).xzy;
      vFacN = normalize(mat3(modelMatrix) * objectNormal);`,
    )
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      uniform float uNight;
      uniform sampler2D fPlD; uniform sampler2D fPlN; uniform sampler2D fBrD; uniform sampler2D fBrN; uniform sampler2D fCoD; uniform sampler2D fCoN;
      flat varying float vBay;
      varying vec3 vFacW;
      varying vec3 vFacN;
      float facLum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }`,
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec4 facMask = texture2D(emissiveMap, vEmissiveMapUv);
      float facWall = facMask.g;
      float facFinish = floor(vBay / ${FINISH_STRIDE.toFixed(1)} + 0.01);
      vec3 facN = normalize(vFacN);
      vec3 facT = normalize(vec3(-facN.z, 0.0, facN.x) + vec3(1e-5, 0.0, 0.0));
      vec2 facUv = vec2(dot(vFacW.xz, facT.xz), vFacW.y);
      // Atlas shading (storey slab line, weathering gradient) relative to its plain plaster.
      float facShade = clamp(facLum(sampledDiffuseColor.rgb) / 0.86, 0.4, 1.15);
      vec3 facTint = vColor.rgb / max(max(vColor.r, max(vColor.g, vColor.b)), 0.05);
      float facDirt = facLum(texture2D(fCoD, facUv / vec2(4.0, 23.0)).rgb) / max(facLum(textureLod(fCoD, vec2(0.5), 12.0).rgb), 0.05);
      float facPlinth = (1.0 - step(0.5, facFinish)) * (1.0 - smoothstep(0.86, 0.9, vFacW.y));
      vec3 facCol = diffuseColor.rgb;
      if (facFinish < 0.5) {
        float d = facLum(texture2D(fPlD, facUv / 3.0).rgb) / max(facLum(textureLod(fPlD, vec2(0.5), 12.0).rgb), 0.05);
        facCol *= clamp(d, 0.7, 1.3) * mix(1.0, clamp(facDirt, 0.62, 1.08), 0.55);
      } else if (facFinish < 1.5) {
        facCol = texture2D(fBrD, facUv / 2.2).rgb * mix(vec3(1.0), facTint, 0.18) * 1.35 * facShade;
      } else {
        facCol = vec3(facLum(texture2D(fCoD, facUv / 3.2).rgb)) * mix(vec3(1.0), facTint, 0.3) * 1.9 * facShade * clamp(facDirt, 0.75, 1.1);
      }
      vec3 facStone = vec3(facLum(texture2D(fCoD, facUv / 1.4).rgb)) * vec3(0.62, 0.6, 0.58);
      facCol = mix(facCol, facStone, facPlinth);
      diffuseColor.rgb = mix(diffuseColor.rgb, facCol, facWall);`,
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      float glassMask = facMask.r;
      roughnessFactor = mix(roughnessFactor, 0.16, smoothstep(0.08, 0.6, glassMask));`,
    )
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      vec3 facNm;
      if (facFinish < 0.5) facNm = texture2D(fPlN, facUv / 3.0).xyz * 2.0 - 1.0;
      else if (facFinish < 1.5) facNm = (texture2D(fBrN, facUv / 2.2).xyz * 2.0 - 1.0) * vec3(1.6, 1.6, 1.0);
      else facNm = texture2D(fCoN, facUv / 3.2).xyz * 2.0 - 1.0;
      if (facPlinth > 0.5) facNm = texture2D(fCoN, facUv / 1.4).xyz * 2.0 - 1.0;
      vec3 facWorldN = normalize(facT * facNm.x + vec3(0.0, 1.0, 0.0) * facNm.y + facN * max(facNm.z, 0.2));
      vec3 facViewN = normalize((viewMatrix * vec4(facWorldN, 0.0)).xyz) * faceDirection;
      normal = normalize(mix(normal, facViewN, facWall));`,
    )
    .replace(
      '#include <emissivemap_fragment>',
      `float rnd = fract(sin(mod(vBay, ${FINISH_STRIDE.toFixed(1)}) * 12.9898) * 43758.5453);
      float tintRnd = fract(rnd * 7.31);
      float lit = step(0.5, rnd) * uNight;
      vec3 warm = vec3(1.0, 0.72, 0.38);
      vec3 cool = vec3(0.62, 0.78, 1.0);
      vec3 glowCol = facMask.r * vec3(1.0, 0.88, 0.66);
      totalEmissiveRadiance = glowCol * mix(warm, cool, step(0.82, tintRnd)) * lit * 1.25;`,
    )
}

/** One shared material (one atlas, one draw call per chunk) for every textured facade. */
export function facadeMaterial(): MeshStandardMaterial {
  atlas ??= buildAtlas()
  if (!material) {
    material = new MeshStandardMaterial({ map: atlas, side: 2, vertexColors: true, roughness: 0.92, metalness: 0, emissive: '#ffffff', emissiveMap: glowAtlas })
    if (gpu.kit && glowAtlas) material = gpu.kit.facade(material, { atlas, mask: glowAtlas, finishes: Object.fromEntries(Object.entries(finishUniforms()).map(([k, u]) => [k, u.value])) as never, stride: FINISH_STRIDE })
    else material.onBeforeCompile = patchWindowLights
  }
  return material
}
