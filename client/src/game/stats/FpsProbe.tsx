import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { useStatsStore } from './statsStore'

const SAMPLE_MS = 500

/**
 * Publishes FPS and render statistics twice a second (not every frame, to keep React idle).
 * Post-processing renders several passes per frame, so the renderer's automatic stats reset is turned off and the
 * counters are read and reset once per frame, before the next render starts.
 */
export function FpsProbe() {
  const sample = useRef({ frames: 0, calls: 0, triangles: 0 })

  useEffect(() => {
    let last = performance.now()
    const timer = window.setInterval(() => {
      const now = performance.now()
      const { frames, calls, triangles } = sample.current
      useStatsStore.getState().update(Math.round((frames * 1000) / (now - last)), calls, triangles)
      sample.current.frames = 0
      last = now
    }, SAMPLE_MS)
    return () => window.clearInterval(timer)
  }, [])

  useFrame(({ gl }) => {
    gl.info.autoReset = false
    // The counters now hold the whole previous frame (all passes).
    // WebGPU's Info keeps `calls` as a running total and counts the frame's draws in `drawCalls`.
    const render = gl.info.render as typeof gl.info.render & { drawCalls?: number }
    sample.current.calls = render.drawCalls ?? render.calls
    sample.current.triangles = gl.info.render.triangles
    sample.current.frames++
    gl.info.reset()
  })

  return null
}
