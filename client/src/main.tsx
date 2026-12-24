import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { gpu } from './game/gpu/registry'
import { ULTRA, useQualityStore } from './game/quality/quality'
import './index.css'

/**
 * Ultra needs a WebGPU adapter and the node-material chunk before the first material is built. If either is missing,
 * the game falls back to the High preset on WebGL. The game modules load afterwards because some of them build their
 * materials at import time.
 */
async function loadUltra(): Promise<void> {
  if (!ULTRA) return
  try {
    const adapter = await (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu?.requestAdapter()
    if (!adapter) throw new Error('No WebGPU adapter')
    gpu.kit = (await import('./game/gpu/ultra')).kit
  } catch (error) {
    console.warn('Ultra unavailable, using High:', error)
    useQualityStore.getState().setLevel('high')
  }
}

void loadUltra()
  .then(() => import('./App.tsx'))
  .then(({ App }) =>
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  )
