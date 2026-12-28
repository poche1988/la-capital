import { gpu } from '../gpu/registry'
import { nightUniform } from '../timeOfDay'
import { wetUniform } from '../weather/weather'
import { LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture } from 'three'

/**
 * PBR material whose albedo, normal and roughness maps are projected from world space on the three axes (triplanar).
 * Works on any mesh without UVs, including non-uniformly scaled instanced boxes, so one material serves walls, stands and ground.
 */
export interface TriplanarOptions {
  /** Base name under /textures: `<name>_diff.jpg`, `<name>_nor.jpg`, `<name>_rough.jpg`. */
  readonly name: string
  /** Metres covered by one texture repeat. */
  readonly tileSize: number
  /** Multiplier on the albedo (textures are mid-grey; vertex/instance colours tint them). */
  readonly brightness?: number
  readonly normalStrength?: number
  readonly vertexColors?: boolean
  readonly roughness?: number
  /** Asphalt: darkens and turns glossy with the live street wetness; in Ultra it also enters the reflection pass. */
  readonly reflect?: number
  /** Monument floodlighting: share of the surface colour given back at night, fading with height. */
  readonly flood?: number
  /** For the chunk buildings, whose vertices carry the level they stand at. */
  readonly level?: boolean
}

const loader = new TextureLoader()
const cache = new Map<string, Texture>()

function load(url: string, srgb: boolean): Texture {
  const hit = cache.get(url)
  if (hit) return hit
  const t = loader.load(url)
  t.wrapS = t.wrapT = RepeatWrapping
  t.anisotropy = 8
  t.minFilter = LinearMipmapLinearFilter
  if (srgb) t.colorSpace = SRGBColorSpace
  cache.set(url, t)
  return t
}

export function makeTriplanarMaterial(o: TriplanarOptions): MeshStandardMaterial {
  const prefix = `${import.meta.env.BASE_URL}textures/${o.name}`
  const diff = load(`${prefix}_diff.jpg`, true)
  const nor = load(`${prefix}_nor.jpg`, false)
  const rough = load(`${prefix}_rough.jpg`, false)
  if (gpu.kit) {
    const node = gpu.kit.triplanar(
      { tileSize: o.tileSize, brightness: o.brightness ?? 1.6, normalStrength: o.normalStrength ?? 1, roughness: o.roughness ?? 1, vertexColors: o.vertexColors ?? false, reflect: o.reflect ?? 0, flood: o.flood ?? 0, level: o.level ?? false, matte: o.name === 'lawn' },
      { diff, nor, rough },
    )
    if (o.name === 'lawn') node.envMapIntensity = 0.3
    return node
  }
  const mat = new MeshStandardMaterial({ roughness: o.roughness ?? 1, metalness: 0, vertexColors: o.vertexColors ?? false })
  if (o.level) mat.defines = { ...mat.defines, RELIEF_LEVEL: '' }
  const inv = 1 / o.tileSize
  // Turf barely mirrors the sky; without this it turns milky at grazing angles.
  if (o.name === 'lawn') mat.envMapIntensity = 0.35
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.tpDiff = { value: diff }
    shader.uniforms.tpNor = { value: nor }
    shader.uniforms.tpRough = { value: rough }
    shader.uniforms.tpScale = { value: inv }
    shader.uniforms.tpBright = { value: o.brightness ?? 1.6 }
    shader.uniforms.tpNormal = { value: o.normalStrength ?? 1 }
    shader.uniforms.tpNight = nightUniform
    shader.uniforms.tpFlood = { value: o.flood ?? 0 }
    shader.uniforms.tpWet = o.reflect ? wetUniform : { value: 0 }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTpPos;\nvarying vec3 vTpNrm;\nvarying vec2 vTpTilt;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 tpLocal = vec4(transformed, 1.0);
        vec3 tpN = objectNormal;
        #ifdef USE_INSTANCING
          tpLocal = instanceMatrix * tpLocal;
          tpN = mat3(instanceMatrix) * tpN;
        #endif
        vTpPos = (modelMatrix * tpLocal).xyz;
        vTpNrm = normalize(mat3(modelMatrix) * tpN);
        // Ground leans with the hill; the texture weights keep the flat normal.
        vTpTilt = vec2(0.0);
        #if !defined(USE_INSTANCING) || defined(RELIEF_GROUND)
          #ifndef RELIEF_LEVEL
          if (vTpNrm.y > 0.6) vTpTilt = reliefSlope(vTpPos.xz);
          #endif
        #endif`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTpPos;
        varying vec3 vTpNrm;
        varying vec2 vTpTilt;
        uniform sampler2D tpDiff;
        uniform sampler2D tpNor;
        uniform sampler2D tpRough;
        uniform float tpScale;
        uniform float tpBright;
        uniform float tpNormal;
        uniform float tpWet;
        uniform float tpNight;
        uniform float tpFlood;
        float tpHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float tpNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(tpHash(i), tpHash(i + vec2(1, 0)), f.x), mix(tpHash(i + vec2(0, 1)), tpHash(i + 1.0), f.x), f.y);
        }
        vec3 tpWeights(vec3 n) { vec3 w = pow(abs(n), vec3(6.0)); return w / (w.x + w.y + w.z + 1e-5); }
        vec4 tpSample(sampler2D t, vec3 p, vec3 w) {
          return texture2D(t, p.zy * tpScale) * w.x + texture2D(t, p.xz * tpScale) * w.y + texture2D(t, p.xy * tpScale) * w.z;
        }`,
      )
      .replace('#include <map_fragment>', o.reflect ?
        `vec2 roadUV = vTpPos.xz * tpScale;
         vec2 rotated = mat2(.79,.61,-.61,.79) * roadUV * .73;
         float roadPatch = tpNoise(vTpPos.xz*.24);
         float mixRoad = smoothstep(.28,.71,roadPatch);
         vec3 aggregate = mix(texture2D(tpDiff,roadUV).rgb,texture2D(tpDiff,rotated).rgb,mixRoad);
         float basin = .66*tpNoise(vTpPos.xz*.53)+.34*tpNoise(vTpPos.xz*2.12);
         float pooled = tpWet*smoothstep(.79-.37*tpWet,.87-.37*tpWet,basin);
         float moisture = .46*tpWet+.54*pooled;
         diffuseColor.rgb *= aggregate*tpBright*vec3(.86,.94,1.03)
           *(.83+.34*roadPatch)*(1.-.46*moisture);`
        : o.name === 'lawn' ?
        `vec2 field = vTpPos.xz * tpScale;
         vec3 fine = texture2D(tpDiff,field).rgb;
         vec3 broad = texture2D(tpDiff,mat2(.11,.17,-.17,.11)*field).rgb;
         float macro = tpNoise(vTpPos.xz*.055)*.65 + tpNoise(vTpPos.xz*.23)*.35;
         vec3 turf = mix(fine, broad, .35) * (.55 + 2.6 * dot(broad, vec3(.3,.6,.1)));
         turf *= mix(vec3(.66,.86,.62), vec3(1.34,1.13,.72), smoothstep(.34,.76,macro));
         diffuseColor.rgb *= turf*tpBright*(1.-.35*tpWet);`
        : o.name === 'aerial_grass_rock' ?
        `vec2 field = vTpPos.xz * tpScale;
         vec3 fine = texture2D(tpDiff,field).rgb;
         vec3 broad = texture2D(tpDiff,mat2(.14,.23,-.23,.14)*field).rgb;
         float variation = sin(.19*vTpPos.x + sin(.21*vTpPos.z))*sin(.135*vTpPos.z);
         diffuseColor.rgb *= mix(fine,broad,.32+.13*variation)*tpBright*(1.-.35*tpWet)
           *mix(vec3(.63,.86,.76),vec3(.96,1.,.97),.5+.5*variation);`
        : 'diffuseColor.rgb *= tpSample(tpDiff, vTpPos, tpWeights(vTpNrm)).rgb * tpBright * (1.0 - 0.35 * tpWet);')
      .replace('#include <roughnessmap_fragment>', `
        #ifdef RELIEF_GROUND
          // Nobody paves a ravine: bare ground greens over where it gets steep.
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16,.21,.075) * (.6 + 2.2 * dot(diffuseColor.rgb, vec3(.33))) * (.75 + .5 * tpNoise(vTpPos.xz * .4)), smoothstep(.09, .22, length(vTpTilt)));
        #endif
        #include <roughnessmap_fragment>`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.78, 0.5) * tpFlood * tpNight * (0.25 + 0.75 * exp(-max(vTpPos.y, 0.0) / 14.0)) * (1.0 - 0.7 * abs(normalize(vTpNrm).y));`)
      .replace('#include <roughnessmap_fragment>', o.reflect ?
        `float grit = mix(texture2D(tpRough,roadUV).g,texture2D(tpRough,rotated).g,mixRoad);
         float roughnessFactor = mix(clamp(roughness*grit,.36,.96),.09,moisture);`
        : o.name === 'lawn' ? 'float roughnessFactor = mix(.97, .35, tpWet);' : 'float roughnessFactor = mix(clamp(roughness * tpSample(tpRough, vTpPos, tpWeights(vTpNrm)).g, 0.32, 1.0), 0.12, tpWet * 0.85);')
      .replace(
        '#include <normal_fragment_maps>',
        o.reflect ? `{
          vec2 a = texture2D(tpNor,roadUV).xy*2.-1.;
          vec2 b = mat2(.79,-.61,.61,.79)*(texture2D(tpNor,rotated).xy*2.-1.);
          vec2 slope = mix(a,b,mixRoad)*tpNormal*(1.-.94*pooled)-vTpTilt;
          normal = normalize(mat3(viewMatrix)*vec3(slope.x,1.,slope.y));
        }` :
        `{
          vec3 wn = normalize(vTpNrm);
          vec3 w = tpWeights(wn);
          vec3 tx = (texture2D(tpNor, vTpPos.zy * tpScale).xyz * 2.0 - 1.0); tx.xy *= tpNormal;
          vec3 ty = (texture2D(tpNor, vTpPos.xz * tpScale).xyz * 2.0 - 1.0); ty.xy *= tpNormal;
          vec3 tz = (texture2D(tpNor, vTpPos.xy * tpScale).xyz * 2.0 - 1.0); tz.xy *= tpNormal;
          tx = vec3(tx.xy + wn.zy, abs(tx.z) * wn.x);
          ty = vec3(ty.xy + wn.xz, abs(ty.z) * wn.y);
          tz = vec3(tz.xy + wn.xy, abs(tz.z) * wn.z);
          vec3 pn = normalize(tx.zyx * w.x + ty.xzy * w.y + tz.xyz * w.z);
          pn = normalize(pn - vec3(vTpTilt.x, 0.0, vTpTilt.y) * pn.y);
          normal = normalize((viewMatrix * vec4(pn, 0.0)).xyz);
        }`,
      )
  }
  mat.customProgramCacheKey = () => `tp:${o.name}:${o.tileSize}:${o.brightness ?? 1.6}:${o.normalStrength ?? 1}:${o.level ?? false}:${!!o.reflect}`
  return mat
}
