import type { Camera } from 'three'
import type { TextureNode } from 'three/webgpu'
import { Fn, OnAfterRenderPipeline, OnBeforeRenderPipeline, context, convertToTexture, exp, float, ivec2, luminance, max, mix, outputStruct, property, smoothstep, texture, uv, vec2, vec4 } from 'three/tsl'
import TAAUNode from 'three/addons/tsl/display/TAAUNode.js'
import { clipAABB, flickerReduction, sampleCurrentDepth, samplePreviousDepth } from 'three/addons/tsl/utils/TAAUtils.js'

/* eslint-disable @typescript-eslint/no-explicit-any -- TSL's typings are looser than its runtime; nodes are composed as `any`. */
type N = any

/** Pixels of motion between two frames from which the past is not trusted blindly any more. */
const STILL = 0.3
const MOVING = 1.5

/** The past seen through a Catmull-Rom filter (5 bilinear reads): a plain read blurs a little more in every frame of motion. */
const sharpHistory = Fn(([map, at, size]: N) => {
  const spot = at.mul(size)
  const middle = spot.sub(0.5).floor().add(0.5).toConst()
  const f = spot.sub(middle).toConst()
  const w0 = f.mul(f.mul(f.mul(-0.5).add(1)).sub(0.5)).toConst()
  const w1 = f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1).toConst()
  const w2 = f.mul(f.mul(f.mul(-1.5).add(2)).add(0.5)).toConst()
  const w3 = f.mul(f).mul(f.mul(0.5).sub(0.5)).toConst()
  const w12 = w1.add(w2).toConst()
  const near = middle.sub(1).div(size).toConst()
  const mid = middle.add(w2.div(w12)).div(size).toConst()
  const far = middle.add(2).div(size).toConst()
  const read = (x: N, y: N, w: N): N => vec4(map.sample(vec2(x, y)).rgb, 1).mul(w)
  const sum = read(mid.x, near.y, w12.x.mul(w0.y))
    .add(read(near.x, mid.y, w0.x.mul(w12.y)))
    .add(read(mid.x, mid.y, w12.x.mul(w12.y)))
    .add(read(far.x, mid.y, w3.x.mul(w12.y)))
    .add(read(mid.x, far.y, w12.x.mul(w3.y)))
  return vec4(sum.rgb.div(sum.a).max(0), 1)
}) as N

/**
 * three's temporal upscaling with its resolve written again for a game in which people move all the time. Its lock for
 * thin features kept the unclipped past wherever the depth had changed by less than some 30 cm, which left specks of
 * the ground on every arm and leg; here it is let go as soon as something moves.
 */
class Upscale extends TAAUNode {
  setup(builder: N): N {
    const me = this as N
    const { depthNode, velocityNode, beautyNode } = me
    depthNode.build(builder)
    velocityNode.build(builder)
    beautyNode.build(builder)
    const state = builder.context.renderPipelineState
    if (builder.renderPipeline && !state.viewOffsetOwner) {
      state.viewOffsetOwner = this
      OnBeforeRenderPipeline(() => {
        const { width, height } = (beautyNode.isRTTNode ? beautyNode.renderTarget : beautyNode.passNode.renderTarget).texture
        me.setViewOffset(width, height)
      })
      OnAfterRenderPipeline(() => me.clearViewOffset())
    }
    const before = me._previousDepthRenderTarget.depthTexture
    before.format = depthNode.value.format
    before.type = depthNode.value.type

    const history: N = texture(me._historyRenderTarget.textures[0])
    const colorOutput: N = property('vec4')
    const lockOutput: N = property('vec4')
    const outputNode = outputStruct(colorOutput, lockOutput)

    const resolve = Fn(() => {
      const here: N = uv()
      const size: N = vec2(beautyNode.size())
      const spot = here.mul(size)
      // The sample of this frame, each time a little off centre, that fell closest.
      const tapF = spot.sub(vec2(0.5).add(me._jitterOffset)).round()
      const tap = ivec2(tapF)

      const depths: N = (sampleCurrentDepth as N)(depthNode, tapF, me._cameraNearFar)
      const closest = depths.get('closestDepth')
      const offset = velocityNode.load(depths.get('closestPositionTexel')).xy.mul(vec2(0.5, -0.5))
      const then = here.sub(offset).toConst()
      const previous = (samplePreviousDepth as N)(me._previousDepthNode, then, me._previousCameraProjectionMatrixInverse, me._previousCameraWorldMatrix, me._cameraWorldMatrixInverse, me._cameraNearFar, me.camera)
      const inside = then.greaterThanEqual(0).all().and(then.lessThanEqual(1).all())
      const edge = depths.get('farthestDepth').sub(closest).greaterThan(me.edgeDepthDiff)
      const uncovered = closest.sub(previous).greaterThan(me.depthThreshold)
      const trusted = inside.and(edge.or(uncovered.not()))

      // This frame, rebuilt from the 3×3 samples around, and how much they vary.
      const sum: N = vec4(0).toVar()
      const weight: N = float(0).toVar()
      const [first, second]: N[] = [vec4(0).toVar(), vec4(0).toVar()]
      for (let y = -1; y <= 1; y++)
        for (let x = -1; x <= 1; x++) {
          const at = tap.add(ivec2(x, y))
          const d = spot.sub(vec2(at).add(vec2(0.5).add(me._jitterOffset)))
          const w = exp(d.dot(d).mul(-2.29))
          const c = beautyNode.load(at).max(0)
          sum.addAssign(c.mul(w))
          weight.addAssign(w)
          first.addAssign(c)
          second.addAssign(c.mul(c))
        }
      const now = sum.div(weight.max(1e-5))
      const mean = first.div(9).toConst()
      const pixels = here.sub(then).mul(size).length().toConst()
      const motion = pixels.div(me.maxVelocityLength).saturate()
      const spread = second.div(9).sub(mean.mul(mean)).max(0).sqrt().mul(mix(0.5, 1, motion.oneMinus().pow2()))
      const [low, high] = [mean.sub(spread), mean.add(spread)]

      const past = sharpHistory(history, then, vec2(history.size()))
      const clipped = (clipAABB as N)(mean, past, low, high)

      const light = luminance(mean.rgb).toConst()
      const thin = smoothstep(0, 0.2, luminance(now.rgb).sub(light).abs().div(light.max(1e-4)))
      const steady = closest.sub(previous).abs().lessThanEqual(me.depthThreshold)
      const lock = inside.and(steady).select(thin.mul(smoothstep(STILL, MOVING, pixels).oneMinus()), float(0))

      const share = trusted.select(float(me.currentFrameWeight).add(motion).saturate(), 1)
      colorOutput.assign((flickerReduction as N)(now, mix(clipped, past, max(lock, 0)), share))
      lockOutput.assign(lock)
      return vec4(0)
    })

    const shared = context(builder.getSharedContext())
    Object.assign(me._resolveMaterial, { contextNode: shared, colorNode: resolve(), outputNode })
    const seed = Fn(() => {
      colorOutput.assign(beautyNode.sample(uv()))
      lockOutput.assign(0)
      return vec4(0)
    })
    Object.assign(me._seedMaterial, { contextNode: shared, colorNode: seed(), outputNode })
    return me._textureNode
  }
}

export const upscale = (beauty: N, depth: TextureNode, motion: TextureNode, camera: Camera): N => new Upscale(convertToTexture(beauty) as N, depth as N, motion as N, camera as N)
