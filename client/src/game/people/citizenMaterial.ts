import { Color, MeshDepthMaterial, RGBADepthPacking, type DataTexture, type MeshStandardMaterial } from 'three'
import { CLOTH_GLSL } from '../player/clubKit'
import { gpu } from '../gpu/registry'

/** Texels of one bone in a row of the pose texture: the first three rows of its matrix. */
export const BONE_TEXELS = 3

/** The dyes of one figure; Ultra reads the same object from `userData.dyes` of its mesh. */
export interface Dyes {
  readonly top: Color
  readonly legs: Color
  readonly hair: Color
}
export const newDyes = (): Dyes => ({ top: new Color('#7d8288'), legs: new Color('#2a3650'), hair: new Color('#241b15') })

/** How much lighter than its photograph a dyed cloth is: the photographs are mid-grey so that they keep their folds. */
export const CLOTH_GAIN = 1.75
export const HAIR_GAIN = 1.9
/** Cut-out of hair, brows and lashes. */
export const CUT = 0.4

/** Somebody drawn from the pose texture: which rows, where, how big, which way. The layout is that of people/crowd.ts. */
const POSED_VERTEX = /* glsl */ `
attribute vec4 skinIndex;
attribute vec4 skinWeight;
attribute vec4 iPlace;
attribute vec4 iForm;
attribute vec4 iTop;
uniform highp sampler2D poses;
mat4 poseBone(float bone, float row) {
  ivec2 at = ivec2(int(bone + 0.5) * ${BONE_TEXELS}, int(row + 0.5));
  vec4 a = texelFetch(poses, at, 0), b = texelFetch(poses, at + ivec2(1, 0), 0), c = texelFetch(poses, at + ivec2(2, 0), 0);
  return mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0);
}
mat4 poseRow(float row) {
  return skinWeight.x * poseBone(skinIndex.x, row) + skinWeight.y * poseBone(skinIndex.y, row)
    + skinWeight.z * poseBone(skinIndex.z, row) + skinWeight.w * poseBone(skinIndex.w, row);
}
mat4 posed() {
  mat4 m = poseRow(iForm.z);
  if (iTop.w > 0.001) m = m * (1.0 - iTop.w) + poseRow(iForm.w) * iTop.w;
  return m;
}
vec3 faced(vec3 v) {
  float s = sin(iPlace.w), c = cos(iPlace.w);
  return vec3(c * v.x + s * v.z, v.y, c * v.z - s * v.x);
}
`
const POSED_POSITION = `#include <begin_vertex>
transformed = faced((posed() * vec4(position, 1.0)).xyz * vec3(iForm.x, iForm.y, iForm.x)) + iPlace.xyz;`

/** Material of a neighbour. With `dyes`, for one skinned figure; with `poses`, for a crowd drawn from the pose texture. */
export function citizenMaterial(base: MeshStandardMaterial, from: { dyes: Dyes } | { poses: DataTexture }): MeshStandardMaterial {
  const poses = 'poses' in from ? from.poses : null
  if (gpu.kit) return gpu.kit.citizen(base, poses)
  const material = base.clone()
  material.vertexColors = false
  material.transparent = false
  material.depthWrite = true
  material.alphaTest = CUT
  material.customProgramCacheKey = () => (poses ? 'citizen-crowd' : 'citizen')
  material.onBeforeCompile = (shader) => {
    const varyings = 'varying vec3 vAsModelled;\nvarying vec4 vPaint;\n'
    let vertex = varyings + 'attribute vec4 color;\n'
    let begin = 'vAsModelled = position;\nvPaint = color;'
    if (poses) {
      shader.uniforms.poses = { value: poses }
      vertex += 'varying vec3 vTop, vLegs, vHair;\nattribute vec3 iLegs, iHair;\n' + POSED_VERTEX
      begin += '\nvTop = iTop.rgb;\nvLegs = iLegs;\nvHair = iHair;'
      shader.vertexShader = shader.vertexShader
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = faced(mat3(posed()) * objectNormal / vec3(iForm.x, iForm.y, iForm.x));')
        .replace('#include <begin_vertex>', POSED_POSITION + '\n' + begin)
    } else {
      const { dyes } = from as { dyes: Dyes }
      Object.assign(shader.uniforms, { vTop: { value: dyes.top }, vLegs: { value: dyes.legs }, vHair: { value: dyes.hair } })
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + begin)
    }
    shader.vertexShader = vertex + shader.vertexShader
    shader.fragmentShader =
      varyings +
      `${poses ? 'varying' : 'uniform'} vec3 vTop, vLegs, vHair;\n` +
      CLOTH_GLSL +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          {
            vec3 cloth = clubCloth(vTop, vAsModelled);
            vec3 photo = diffuseColor.rgb;
            diffuseColor.rgb = mix(diffuseColor.rgb, min(photo * ${CLOTH_GAIN.toFixed(2)}, vec3(1.0)) * cloth, vPaint.r);
            diffuseColor.rgb = mix(diffuseColor.rgb, min(photo * ${CLOTH_GAIN.toFixed(2)}, vec3(1.0)) * vLegs, vPaint.g);
            diffuseColor.rgb = mix(diffuseColor.rgb, photo * ${HAIR_GAIN.toFixed(2)} * vHair, vPaint.b);
            // The sleeves of a hooded top reach the wrists.
            float out_ = abs(vAsModelled.x);
            if (vPaint.r + vPaint.g + vPaint.b < 0.5 && out_ > 0.3 && out_ < 0.72 && clubHood(vTop)) diffuseColor.rgb = cloth * 0.75;
          }`,
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vPaint.a;')
  }
  return material
}

/** Shadows of a crowd: the same poses, cut out like the picture. */
export function crowdDepth(base: MeshStandardMaterial, poses: DataTexture): MeshDepthMaterial {
  const material = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map: base.map, alphaTest: CUT })
  material.customProgramCacheKey = () => 'citizen-crowd-depth'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.poses = { value: poses }
    shader.vertexShader = POSED_VERTEX + shader.vertexShader.replace('#include <begin_vertex>', POSED_POSITION)
  }
  return material
}
