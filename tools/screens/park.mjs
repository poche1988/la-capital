import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { createServer } from '../../client/node_modules/vite/dist/node/index.js'
const stage = process.argv[2] || 'despues'
const before = stage === 'antes'
const port = before ? 5181 : 5182
const root = resolve('../../client')
const original = new Map()
if (before) {
  for (const filename of execFileSync('git', ['diff', '--name-only', '9f757b3', '--', '../../client/src'], { encoding: 'utf8' })
    .trim()
    .split('\n')) {
    if (filename)
      original.set(
        resolve('../..', filename).replaceAll('\\', '/'),
        execFileSync('git', ['show', '9f757b3:' + filename], { encoding: 'utf8' }),
      )
  }
}
const server = await createServer({
  root,
  cacheDir: resolve('../worldgen/cache/park/vite-' + stage),
  server: { port, host: '127.0.0.1', hmr: false },
  plugins: [
    {
      name: 'park-reference',
      enforce: 'pre',
      load(id) {
        return original.get(id.split('?')[0])
      },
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
const spotsLabel = process.argv[3] ? 'preview' : '8'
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
  await page.goto('http://127.0.0.1:' + port + '/')
  await page.waitForFunction(() => window.__lc?.playerRig?.body, null, { timeout: 100000 })
  await page.waitForFunction(
    () =>
      document.querySelector('.hud-stats')?.textContent?.includes('llamadas') &&
      !document.querySelector('.hud-stats')?.textContent?.startsWith('0 FPS'),
    null,
    { timeout: 45000 },
  )
  await page.addStyleTag({ content: '.hud,.minimap{visibility:hidden!important}' })
  for (const spot of [
    ['aerial', -2740, 1180, 0, 1.52, 530],
    ['costa', -2594, 1019, -1.59, 0.06, 4],
    ['bar', -2630, 900, 0.16, 0.125, 17],
    ['hipodromo', -2910, 1316, 0.52, 1.36, 470],
    ['orono', -2441, 1006, -0.16, 0.12, 12],
    ['coloso', -2876, 1029, 0, 0.26, 43],
    ['senderos', -2595, 792, 1.65, 0.11, 7],
    ['cruce', -2482, 1184, 0.6, 0.57, 36],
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
    await page.waitForTimeout(6800)
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
    await page.waitForTimeout(1200)
    const record = await page.evaluate(async () => {
      const { useStatsStore } = await import('/src/game/stats/statsStore.ts')
      const { drawCalls, triangles, chunkMs } = useStatsStore.getState()
      return { drawCalls, triangles, chunkMs, position: window.__lc.playerRig.body.translation() }
    })
    stats.push({ name, ...record })
    writeFileSync(path + '/stats-' + spotsLabel + '.json', JSON.stringify(stats))
    console.log(name, record.drawCalls, record.triangles, record.chunkMs)
    await page.screenshot({ path: path + '/' + name + '.png', timeout: 60000 })
  }
} finally {
  await b.close()
  await server.close()
  console.log(errors.slice(0, 4))
}
