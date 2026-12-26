import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServer } from '../../client/node_modules/vite/dist/node/index.js'
const stage = process.argv[2] || 'despues'
const port=5186
const root=resolve('../../client')
const server = await createServer({
  root,
  cacheDir: resolve('../worldgen/cache/park/vite-' + stage),
  server: { port, host: '127.0.0.1', hmr: false },
  plugins: [
    {
      name: 'park-reference',
      enforce: 'pre',
      transform(code, id) {
        if (id.endsWith('/Atmosphere.tsx'))
          return code.replace('fogDensity(fogFar, state.haze', 'fogDensity(camera.position.y>140?1500:fogFar, state.haze')
        if (id.endsWith('/camera/FollowCamera.tsx'))
          return code.replace(
            'camera.position.copy(focus).addScaledVector(dir, s.distance)',
            'camera.position.copy(focus).addScaledVector(dir, s.distance); const near = camera.position.y > 140 ? 12 : .1; if (camera.near !== near) {camera.near = near; camera.updateProjectionMatrix()}',
          )
        if (id.endsWith('/App.tsx')) return code.replace(/far:\s*600/, 'far: 1800')
      },
    },
  ],
})
await server.listen()
const spotsLabel='showcase'
const path = '../worldgen/cache/park/' + stage
mkdirSync(path, { recursive: true })
const b = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu'] })
const page = await b.newPage({ viewport: { width: 1024, height: 576 } })
const errors = [],
  stats = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (e) => {
  if (e.type() === 'error') errors.push(e.text().slice(0, 300))
})
try {
  const start=Date.now()
  await page.goto('http://127.0.0.1:' + port + '/?jugador=logo&hora=17&clima=despejado')
  await page.waitForFunction(() => window.__lc?.playerRig?.body, null, { timeout: 100000 })
  await page.waitForFunction(
    () =>
      document.querySelector('.hud-stats')?.textContent?.includes('llamadas') &&
      !document.querySelector('.hud-stats')?.textContent?.startsWith('0 FPS'),
    null,
    { timeout: 45000 },
  )
  const loadMs=Date.now()-start
  await page.addStyleTag({ content: '.hud,.minimap{visibility:hidden!important}' })
  for (const spot of [
    ['bar', -2630, 900, .16, .125, 17],
    ['lago',-2630,900,-2.41,.27,14],
    ['calle',-2420,592,1.2,.11,10],
    ['coloso',-2970,872,.45,.91,98],
    ['hipodromo', -2910,1316,.52,1.36,470],
    ['cruce',-2482,1184,.6,.57,36],
  ]) {
    if (process.argv[3] && !process.argv.slice(3).includes(spot[0])) continue
    const [name, x, z, yaw, pitch, distance] = spot
    await page.evaluate(async ([, x, z, yaw, pitch, distance]) => {
      const h = window.__lc
      h.timeOfDay.hour = 16.5
      h.timeOfDay.running = false
      const p = { x, z, y: 1.1 }
      h.playerRig.body.setTranslation(p, true)
      h.playerRig.body.setNextKinematicTranslation(p, true)
      Object.assign(h.cameraRig, { yaw, pitch, distance })
    }, spot)
    await page.waitForTimeout(3800)
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
    await page.waitForTimeout(1200)
    const record = await page.evaluate(async () => {
      const { useStatsStore } = await import('/src/game/stats/statsStore.ts')
      const { drawCalls, triangles, chunkMs, fps } = useStatsStore.getState()
      return { drawCalls, triangles, chunkMs, fps, heapMB: performance.memory?.usedJSHeapSize/1048576, position: window.__lc.playerRig.body.translation() }
    })
    stats.push({ name,loadMs, ...record })
    writeFileSync(path + '/stats-' + spotsLabel + '.json', JSON.stringify(stats))
    console.log(name, record.drawCalls, record.triangles, record.chunkMs)
    await page.screenshot({ path: path + '/' + name + '.png', timeout: 60000 })
  }
} finally {
  await b.close()
  await server.close()
  console.log(errors.slice(0, 4))
  if(errors.length)process.exitCode=1
}
