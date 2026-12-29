import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { WebGPURenderer } from 'three/webgpu'
import { shaderGate } from '../ShaderGate'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { buildPipeline } from './pipeline'
import { FIRST_STEP, newTuner, SCALES, tune, WINDOW } from './sharpness'
import { detail } from './detail'
import { packing } from './pack'
import { settle } from './places'
import { revealNew, type Reveal } from './warm'

const STORAGE_KEY = 'la-capital.nitidez'
/** `?nitidez=0.67` holds the scale, to compare pictures. */
const HELD = Number(new URLSearchParams(window.location.search).get('nitidez')) || 0

function remembered(): number {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved === null ? FIRST_STEP : Number(saved)
  } catch {
    return FIRST_STEP
  }
}
function remember(step: number): void {
  try {
    localStorage.setItem(STORAGE_KEY, String(step))
  } catch {
    // Private mode: it finds its way again next time.
  }
}
/** Longer than this is a stop (another tab, a sector arriving), not the pace. */
const STOP = 250

/** Ultra post-processing: the node pipeline renders the scene itself each frame (see `buildPipeline`). */
export function UltraEffects() {
  const gl = useThree((s) => s.gl) as unknown as WebGPURenderer
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const ultra = useMemo(() => buildPipeline(gl, scene, camera), [gl, scene, camera])
  const { pipeline } = ultra
  const tuner = useRef(newTuner(remembered()))
  const times = useRef<number[]>([])
  const warming = useRef<{ compiling: boolean; reveal: Reveal | null }>({ compiling: false, reveal: null })
  useEffect(() => {
    const scale = HELD || SCALES[tuner.current.step]!
    ultra.setScale(scale)
    detail.value = Math.log2(scale)
  }, [ultra])
  useDisposeOnUnmount(pipeline, (p) => p.dispose())
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __ultra: unknown }).__ultra = { scene, pipeline }
  }, [scene, pipeline])
  // A positive priority takes the frame from R3F: the pipeline renders the scene itself.
  useFrame((_, delta) => {
    // Behind the loading screen: compile what is new, then draw it once, which also gets its shadow ready.
    const w = warming.current
    if (w.compiling || !(shaderGate.assembled || shaderGate.open)) {
      shaderGate.drawn = false
      return
    }
    if (!w.reveal && !shaderGate.open && (w.reveal = revealNew(scene))) {
      shaderGate.drawn = false
      w.compiling = true
      w.reveal.show()
      settle(scene)
      void ultra.compile().catch(() => {}).finally(() => (w.compiling = false))
      w.reveal.hide()
      return
    }
    w.reveal?.show()
    settle(scene)
    try {
      pipeline.render()
    } finally {
      w.reveal?.hide()
    }
    shaderGate.drawn = !w.reveal && !packing.left
    w.reveal = null
    const list = times.current
    if (HELD || !shaderGate.open || document.hidden || delta * 1000 > STOP) return
    list.push(delta * 1000)
    if (list.length < 30 || list.reduce((a, b) => a + b, 0) < WINDOW * 1000) return
    const median = list.sort((a, b) => a - b)[list.length >> 1]!
    list.length = 0
    if (!tune(tuner.current, median)) return
    const scale = SCALES[tuner.current.step]!
    ultra.setScale(scale)
    detail.value = Math.log2(scale)
    remember(tuner.current.step)
  }, 1)
  return null
}
