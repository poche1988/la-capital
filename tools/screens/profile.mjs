// CPU profile and GPU frame cost at one spot of the running game (dev server on 5180 or 5186).
// node profile.mjs [x z yaw pitch distance] [quality]
import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { createServer } from '../../client/node_modules/vite/dist/node/index.js'

const [x = -2630, z = 900, yaw = 0.16, pitch = 0.125, distance = 17] = process.argv.slice(2, 7).map(Number)
const quality = process.argv[7] || 'medium'
const server = await createServer({ root: process.env.VIEWS_ROOT || resolve('../../client'), cacheDir: resolve('../worldgen/cache/park/vite-profile' + (process.env.VIEWS_ROOT ? '-base' : '')), server: { port: 5186, host: '127.0.0.1', hmr: false } })
await server.listen()
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
await page.addInitScript((q) => localStorage.setItem('la-capital.quality', q), quality)
try {
  await page.goto('http://127.0.0.1:5186/?jugador=logo&hora=16.5&clima=despejado')
  await page.waitForFunction(() => window.__lc?.playerRig?.body, null, { timeout: 120000 })
  await page.evaluate(([x, z, yaw, pitch, distance]) => {
    const h = window.__lc
    const p = { x, z, y: 1.1 }
    h.playerRig.body.setTranslation(p, true)
    h.playerRig.body.setNextKinematicTranslation(p, true)
    Object.assign(h.cameraRig, { yaw, pitch, distance })
  }, [x, z, yaw, pitch, distance])
  await page.waitForTimeout(25000)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Profiler.enable')
  await cdp.send('Profiler.setSamplingInterval', { interval: 500 })
  await cdp.send('Profiler.start')
  const frames = await page.evaluate(() => new Promise((done) => {
    const out = []
    let last = performance.now()
    const start = last
    const tick = (now) => { out.push(Math.round(now - last)); last = now; if (now - start < 6000) requestAnimationFrame(tick); else done(out.slice(1)) }
    requestAnimationFrame(tick)
  }))
  const { profile } = await cdp.send('Profiler.stop')
  const sorted = [...frames].sort((a, b) => a - b)
  console.log('frames', frames.length, 'median ms', sorted[sorted.length >> 1], 'p95 ms', sorted[Math.floor(sorted.length * .95)])
  const byId = new Map(profile.nodes.map((n) => [n.id, n]))
  const self = new Map()
  profile.samples.forEach((id, i) => {
    const f = byId.get(id).callFrame
    const key = `${f.functionName || '(anon)'} ${f.url.split('/').slice(-2).join('/').split('?')[0]}:${f.lineNumber}`
    self.set(key, (self.get(key) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000)
  })
  console.log([...self].sort((a, b) => b[1] - a[1]).slice(0, 22).map(([k, v]) => `${Math.round(v)}ms ${k}`).join('\n'))
} finally {
  await browser.close()
  await server.close()
}
