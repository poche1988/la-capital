import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServer } from '../../client/node_modules/vite/dist/node/index.js'

/** Opens the game on its own Vite server (5186) with a player that walks in a stadium's ground frame [centre x, centre z, sin, cos]. */
export async function openWalker(name, [cx, cz, s, c], hour = 11) {
  const quality = process.argv[2] || 'medium'
  const out = resolve('../worldgen/cache/park/views/' + name)
  mkdirSync(out, { recursive: true })
  const server = await createServer({ root: resolve('../../client'), cacheDir: resolve('../worldgen/cache/park/vite-views-' + name), server: { port: 5186, host: '127.0.0.1', hmr: false } })
  await server.listen()
  const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => { if (e.type() === 'error') errors.push(e.text().slice(0, 300)) })
  await page.addInitScript((q) => localStorage.setItem('la-capital.quality', q), quality)
  const world = (e, n) => [cx + e * c - n * s, cz - e * s - n * c]
  const local = ([x, y, z]) => { const [dx, dz] = [x - cx, z - cz]; return [dx * c - dz * s, y, -dx * s - dz * c].map((v) => Math.round(v * 10) / 10) }
  const pos = async () => local(await page.evaluate(() => { const p = window.__lc.playerRig.position; return [p.x, p.y, p.z] }))
  const put = (e, n, y) => page.evaluate(([x, z, y]) => { const b = window.__lc.playerRig.body; b.setTranslation({ x, y, z }, true); b.setNextKinematicTranslation({ x, y, z }) }, [...world(e, n), y])
  /** Walks towards a point until close or stuck. */
  const walk = async (e, n, close = 0.45) => {
    const start = Date.now()
    await page.keyboard.down('KeyW')
    for (;;) {
      const [pe, , pn] = await pos()
      if (Math.hypot(pe - e, pn - n) < close || Date.now() - start > 9000) break
      const [tx, tz] = world(e, n); const [px, pz] = world(pe, pn)
      await page.evaluate((yaw) => { window.__lc.cameraRig.yaw = yaw }, Math.atan2(px - tx, pz - tz))
      await page.waitForTimeout(30)
    }
    await page.keyboard.up('KeyW')
    return pos()
  }
  const shot = async (name, ve, vn, pitch, dist) => {
    const [ax, az] = world(0, 0); const [bx, bz] = world(ve, vn)
    await page.evaluate(([yaw, pitch, distance]) => Object.assign(window.__lc.cameraRig, { yaw, pitch, distance }), [Math.atan2(ax - bx, az - bz), pitch, dist])
    await page.waitForTimeout(1800)
    await page.screenshot({ path: `${out}/${name}.png` })
  }
  let failed = 0
  const check = (name, ok, detail) => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, JSON.stringify(detail)) }
  await page.goto('http://127.0.0.1:5186/?jugador=logo&clima=despejado&hora=' + hour)
  await page.waitForFunction(() => window.__lc?.playerRig?.body, null, { timeout: 90000 })
  await page.waitForSelector('.boot', { state: 'detached', timeout: 90000 })
  const close = async () => {
    await browser.close()
    await server.close()
    console.log('errors', [...new Set(errors)].slice(0, 5), failed ? failed + ' FAILED' : 'all passed')
    if (failed) process.exitCode = 1
  }
  return { page, put, walk, pos, shot, check, close }
}
