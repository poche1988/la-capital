// Spawns and removes cars over and over and prints heap, geometries, textures and programs: they must level off.
// node leak.mjs [quality]
import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { createServer } from '../../client/node_modules/vite/dist/node/index.js'

const quality = process.argv[2] ?? 'medium'
const port = Number(process.env.PORT || 5187)
const server = await createServer({ root: resolve('../../client'), cacheDir: resolve('../worldgen/cache/park/vite-play-' + port), server: { port, host: '127.0.0.1', hmr: false }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-unsafe-webgpu', '--js-flags=--expose-gc', '--enable-precise-memory-info'] })
try {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 } })
  await page.addInitScript((q) => localStorage.setItem('la-capital.quality', q), quality)
  await page.goto(`http://127.0.0.1:${port}/?hora=16.5&clima=despejado&jugador=logo`)
  await page.waitForFunction(() => window.__lc?.playerRig?.body, null, { timeout: 90000 })
  await page.waitForSelector('.boot', { state: 'detached', timeout: 90000 })
  await page.waitForTimeout(2500)
  for (let round = 0; round < 8; round++) {
    const s = await page.evaluate(async () => {
      const { useFleet } = await import('/src/game/vehicle/fleet.ts')
      const { VEHICLES } = await import('/src/game/vehicle/kinds.ts')
      const { x, z } = window.__lc.playerRig.position
      const ids = Object.keys(VEHICLES).slice(0, 8).map((kind, i) => useFleet.getState().add({ role: 'parked', kind, paint: '#eceeee', x: x + 12 + (i % 4) * 3, z: z + 10 + (i >> 2) * 7, yaw: 0 }))
      await new Promise((r) => setTimeout(r, 1300))
      ids.forEach((id) => useFleet.getState().remove(id))
      await new Promise((r) => setTimeout(r, 700))
      globalThis.gc?.()
      const memory = window.__lc.gl?.info
      return { heap: Math.round(performance.memory.usedJSHeapSize / 1e6), geometries: memory?.memory.geometries, textures: memory?.memory.textures, programs: memory?.programs?.length }
    })
    console.log(round, JSON.stringify(s))
  }
} finally {
  await browser.close()
  await server.close()
}
