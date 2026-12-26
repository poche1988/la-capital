// Fixed cameras around the lake and streets, captured from the running game with the real GPU when available.
// node views.mjs <stage> [quality] [view...]  (starts its own Vite server on 5186)
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServer } from '../../client/node_modules/vite/dist/node/index.js'

// name, x, z, yaw, pitch, distance, hour, weather
const VIEWS = [
  ['lakeside', -2597, 953, -2.2, 0.06, 7, 16.5],
  ['cafe', -2630, 900, -2.41, 0.27, 14, 16.5],
  ['path', -2680, 930, 0.9, 0.08, 8, 16.5],
  ['columns', -2560, 1060, 2.4, 0.1, 22, 16.5],
  ['calendar', -2760, 800, 0.3, 0.5, 22, 16.5],
  ['lawn', -2630, 900, 0.16, 0.125, 17, 16.5],
  ['stadium', -2900, 1112, 0, 0.2, 24, 16.5],
  ['street', -2420, 592, 1.2, 0.11, 10, 16.5],
  ['crossing', -2482, 1184, 0.6, 0.57, 36, 16.5],
  ['aerial', -2640, 1000, 0.5, 0.75, 170, 16.5],
  ['sunset', -2630, 900, -2.41, 0.16, 16, 19.8],
  ['night', -2630, 900, -2.41, 0.16, 16, 23],
  ['rain', -2630, 900, -2.41, 0.16, 16, 15, 'lluvia'],
]

if (process.env.SPOTS) VIEWS.push(...JSON.parse(process.env.SPOTS))

const stage = process.argv[2] || 'now'
const quality = process.argv[3] || 'medium'
const only = process.argv.slice(4)
const port = 5186
const root = process.env.VIEWS_ROOT || resolve('../../client')
const server = await createServer({ root, cacheDir: resolve('../worldgen/cache/park/vite-views-' + stage), server: { port, host: '127.0.0.1', hmr: false } })
await server.listen()
const path = resolve('../worldgen/cache/park/views', stage)
mkdirSync(path, { recursive: true })
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
await page.addInitScript((q) => localStorage.setItem('la-capital.quality', q), quality)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (e) => { if (e.type() === 'error') errors.push(e.text().slice(0, 600)) })
const statsFile = path + '/stats.json'
const stats = existsSync(statsFile) ? JSON.parse(readFileSync(statsFile, 'utf8')) : {}
let loaded = ''
try {
  for (const [name, x, z, yaw, pitch, distance, hour, weather = 'despejado'] of VIEWS) {
    if (only.length && !only.includes(name)) continue
    const key = hour + weather
    if (key !== loaded) {
      loaded = key
      await page.goto(`http://127.0.0.1:${port}/?jugador=logo&hora=${hour}&clima=${weather}`)
      await page.waitForFunction(() => window.__lc?.playerRig?.body, null, { timeout: 120000 })
      await page.waitForSelector('.boot', { state: 'detached', timeout: 90000 })
      await page.addStyleTag({ content: '.hud,.minimap{visibility:hidden!important}' })
    }
    await page.evaluate(([x, z, yaw, pitch, distance]) => {
      const h = window.__lc
      const p = { x, z, y: 1.1 }
      h.playerRig.body.setTranslation(p, true)
      h.playerRig.body.setNextKinematicTranslation(p, true)
      Object.assign(h.cameraRig, { yaw, pitch, distance })
    }, [x, z, yaw, pitch, distance])
    await page.waitForTimeout(stats.warm ? 4000 : 12000); stats.warm = 1
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
    await page.waitForTimeout(3500)
    stats[name] = await page.evaluate(async () => {
      const { useStatsStore } = await import('/src/game/stats/statsStore.ts')
      const { drawCalls, triangles, chunkMs } = useStatsStore.getState()
      // Frame pacing over three seconds, as the browser delivers it.
      const times = await new Promise((done) => {
        const out = []
        let last = performance.now()
        const start = last
        const tick = (now) => { out.push(now - last); last = now; if (now - start < 3000) requestAnimationFrame(tick); else done(out.slice(1)) }
        requestAnimationFrame(tick)
      })
      times.sort((a, b) => a - b)
      const gl = document.createElement('canvas').getContext('webgl2')
      const info = gl.getExtension('WEBGL_debug_renderer_info')
      return {
        drawCalls, triangles, chunkMs,
        frameMsMedian: Math.round(times[times.length >> 1] ?? -1), frameMsP95: Math.round(times[Math.floor(times.length * 0.95)] ?? -1),
        heapMB: Math.round(performance.memory?.usedJSHeapSize / 1048576),
        renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown',
      }
    })
    writeFileSync(statsFile, JSON.stringify(stats, null, 1))
    await page.screenshot({ path: `${path}/${name}.png`, timeout: 90000 })
    console.log(name, JSON.stringify(stats[name]))
  }
} finally {
  await browser.close()
  await server.close()
  console.log([...new Set(errors)].slice(0, 6))
}
