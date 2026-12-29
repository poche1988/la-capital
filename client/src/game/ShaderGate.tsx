import { useThree } from '@react-three/fiber'
import { useLayoutEffect } from 'react'
import type { Camera, Scene, WebGLRenderer } from 'three'
import { gpu } from './gpu/registry'

/**
 * Drawing with a program that is still compiling stops the page until it is done, which at start added up to most of
 * the wait. While the loading screen is up, the city is compiled in the background instead, and drawn once every
 * program is ready.
 */
export const shaderGate = {
  /** The loading screen is gone: draw as usual, whatever has to compile. */
  open: false,
  /** Everything the first view needs has been built, and will not add lights that change every shader. */
  assembled: false,
  /** The last frame showed the whole scene. */
  drawn: false,
  ready: 0,
  total: 0,
}

function pendingPrograms(gl: WebGLRenderer): number {
  const programs = (gl.info.programs ?? []) as unknown as readonly { isReady(): boolean }[]
  shaderGate.total = programs.length
  shaderGate.ready = programs.reduce((n, p) => n + (p.isReady() ? 1 : 0), 0)
  return shaderGate.total - shaderGate.ready
}

export function gateRenderer(gl: WebGLRenderer, main: Scene): () => void {
  const draw = gl.render
  // Compiling can render too (the environment map is filtered then): those calls go straight through.
  let compiling = false
  gl.render = (scene, camera: Camera) => {
    if (shaderGate.open || compiling || scene !== main) return draw.call(gl, scene, camera)
    shaderGate.drawn = false
    if (pendingPrograms(gl)) return
    compiling = true
    try {
      // With the render target the frame uses, as it is part of what a program is compiled for.
      gl.compile(scene, camera)
    } finally {
      compiling = false
    }
    if (pendingPrograms(gl)) return
    draw.call(gl, scene, camera)
    shaderGate.drawn = true
  }
  return () => {
    gl.render = draw
  }
}

export function ShaderGate() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useLayoutEffect(() => {
    if (!gpu.kit) return gateRenderer(gl, scene)
    shaderGate.drawn = true
  }, [gl, scene])
  return null
}
