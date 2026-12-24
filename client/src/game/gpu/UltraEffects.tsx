import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import type { WebGPURenderer } from 'three/webgpu'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { buildPipeline } from './pipeline'

/** Ultra post-processing: the node pipeline renders the scene itself each frame (see `buildPipeline`). */
export function UltraEffects() {
  const gl = useThree((s) => s.gl) as unknown as WebGPURenderer
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const pipeline = useMemo(() => buildPipeline(gl, scene, camera), [gl, scene, camera])
  useDisposeOnUnmount(pipeline, (p) => p.dispose())
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __ultra: unknown }).__ultra = { scene, pipeline }
  }, [scene, pipeline])
  // A positive priority takes the frame from R3F: the pipeline renders the scene itself.
  useFrame(() => pipeline.render(), 1)
  return null
}
