import { MaterialBlending, UnsignedByteType, type Camera, type Scene } from 'three'
import { BlendMode, RenderPipeline, type NodeBuilder, type WebGPURenderer } from 'three/webgpu'
import { Fn, diffuseColor, metalness, mix, mrt, normalView, output, packNormalToRGB, pass, roughness, sample, saturation, screenUV, smoothstep, unpackRGBToNormal, vec3, vec4, velocity } from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { ssgi } from 'three/addons/tsl/display/SSGINode.js'
import { ssr } from 'three/addons/tsl/display/SSRNode.js'
import { traa } from 'three/addons/tsl/display/TRAANode.js'

/* eslint-disable @typescript-eslint/no-explicit-any -- TSL's typings are looser than its runtime; nodes are composed as `any`. */
type N = any

/** Share of the screen-space colour bounce that is added (see below). */
const BOUNCE = 0.1

/**
 * `?fx=gi,ssr,taa,bloom` picks the stages (all by default) to compare them or find a slow one; `?fx=view-albedo`,
 * `view-normal`, `view-ao` and `view-gi` show one buffer.
 */
const STAGES = new Set((new URLSearchParams(window.location.search).get('fx') ?? 'gi,ssr,taa,bloom').split(','))

/**
 * Transparent surfaces (lamp light pools, decals, the player's blob shadow) are blended into the colour, but they must not
 * overwrite the albedo and normal the GI and SSR passes read. Those attachments blend like the material, and transparent
 * materials write them with zero alpha, which leaves them as they were.
 */
const opaqueOnly = (node: N): N => Fn((builder: NodeBuilder) => (builder.material?.transparent ? vec4(0) : node))()

export function buildPipeline(renderer: WebGPURenderer, scene: Scene, camera: Camera): RenderPipeline {
  const show = (node: N): RenderPipeline => new RenderPipeline(renderer, node)
  const scenePass = pass(scene, camera)
  // WebGPU allows 32 bytes of colour attachments per pixel: the SSR strength and roughness ride in the alpha channels.
  const gBuffer: N = mrt({
    output,
    diffuseColor: opaqueOnly(vec4(diffuseColor.rgb, roughness)),
    normal: opaqueOnly(vec4(packNormalToRGB(normalView), metalness.mul(0.6))),
    velocity,
  })
  for (const name of ['diffuseColor', 'normal']) gBuffer.setBlendMode(name, new BlendMode(MaterialBlending))
  scenePass.setMRT(gBuffer)
  for (const name of ['diffuseColor', 'normal']) scenePass.getTexture(name).type = UnsignedByteType

  const color = scenePass.getTextureNode('output')
  const depth = scenePass.getTextureNode('depth')
  const albedo = scenePass.getTextureNode('diffuseColor')
  const motion = scenePass.getTextureNode('velocity')
  const packedNormal = scenePass.getTextureNode('normal')
  const normal = sample((coord: N) => unpackRGBToNormal(packedNormal.sample(coord).rgb))
  if (STAGES.has('view-albedo')) return show(vec4(albedo.rgb, 1))
  if (STAGES.has('view-normal')) return show(vec4(packedNormal.rgb, 1))

  // Screen-space global illumination: contact occlusion plus colour bounce from sunlit walls and lit shop windows.
  let lit: N = color
  if (STAGES.has('gi')) {
    const gi = ssgi(color, depth, normal, camera as never)
    gi.sliceCount.value = 2
    gi.stepCount.value = 8
    gi.radius.value = 6
    if (STAGES.has('view-ao')) return show(vec4(vec3(gi.a), 1))
    if (STAGES.has('view-gi')) return show(vec4(gi.rgb, 1))
    // Rays that leave the screen see the sky and return near-white light, which the hemisphere light already provides,
    // so only a fraction of the bounce is added: enough to tint shaded walls without washing out the dusk.
    lit = vec4(color.rgb.mul(gi.a).add(albedo.rgb.mul(gi.rgb).mul(BOUNCE)), color.a)
  }

  // Screen-space reflections on the river, wet asphalt and window glass.
  let reflected: N = lit
  if (STAGES.has('ssr')) {
    const mirror = ssr(color, depth, normal, { metalnessNode: packedNormal.a, roughnessNode: albedo.a, camera, reflectNonMetals: false } as never)
    mirror.resolutionScale = 0.5
    mirror.maxDistance.value = 60
    mirror.thickness.value = 0.4
    // The reflection comes back already weighted by the surface's strength; its alpha is the hit distance.
    reflected = vec4(lit.rgb.add(mirror.rgb), lit.a)
  }

  // Temporal anti-aliasing (it also resolves the GI noise), then a light bloom and the warm grade of the WebGL path.
  const resolved: N = STAGES.has('taa') ? traa(reflected, depth, motion, camera as never) : reflected
  const graded = saturation(STAGES.has('bloom') ? resolved.add(bloom(resolved, 0.17, 0.35, 1.1)).rgb : resolved.rgb, 1.08)
  const vignette = mix(0.7, 1, smoothstep(0.85, 0.3, screenUV.sub(0.5).length()))
  const key = graded.dot(vec3(.2126, .7152, .0722))
  const tint = mix(vec3(.945, 1.01, 1.065), vec3(1.045, 1, .94), smoothstep(.04, .68, key))
  return show(vec4(graded.mul(tint).mul(vignette), 1))
}

