// Plays the start screen: picks an address behind the selector, enters, and checks where the player stands.
// node place.mjs <out dir>   (starts its own Vite server on 5186)
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServer } from '../../client/node_modules/vite/dist/node/index.js'

const out = resolve(process.argv[2] || '../worldgen/cache/park/views/place')
mkdirSync(out, { recursive: true })
const server = await createServer({ root: resolve('../../client'), cacheDir: resolve('../worldgen/cache/park/vite-views-place'), server: { port: 5186, host: '127.0.0.1', hmr: false } })
await server.listen()
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (e) => { if (e.type() === 'error') errors.push(e.text().slice(0, 300)) })
const at = () => page.evaluate(() => { const p = window.__lc.playerRig.position; const b = window.__lc.playerRig.body.translation(); return [p.x, p.y, p.z, b.x, b.z].map((v) => Math.round(v * 10) / 10) })
const entered = async (name) => {
  await page.waitForSelector('.boot', { state: 'detached', timeout: 90000 })
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `${out}/${name}.png` })
  console.log(name, JSON.stringify(await at()), errors.length ? errors : 'no errors')
}
try {
  await page.goto('http://127.0.0.1:5186/?hora=16&clima=despejado')
  await page.waitForFunction(() => window.__lc?.playerRig?.body, null, { timeout: 90000 })
  await page.fill('.place input', 'pellegrini 1500')
  await page.waitForSelector('.place li[role=option]')
  await page.screenshot({ path: `${out}/search.png` })
  await page.keyboard.press('m')
  if (await page.locator('.fullmap').count()) errors.push('typing opened the map')
  await page.fill('.place input', 'pellegrini 1500')
  await page.keyboard.press('Enter')
  console.log(await page.locator('.place p').first().innerText())
  await page.screenshot({ path: `${out}/chosen.png` })
  await page.locator('.cast-card').first().click()
  await entered('address')
  // Travelling in the middle of a game.
  await page.evaluate(() => window.__lc.cast.getState().setOpen(true))
  await Promise.all([page.waitForEvent('load'), page.locator('.place-spots button', { hasText: 'Centro' }).click()])
  await page.waitForFunction(() => window.__lc?.playerRig?.body, null, { timeout: 90000 })
  await entered('centre')
  await page.evaluate(() => window.__lc.cast.getState().setOpen(true))
  for (const [name, width, height] of [['phone', 390, 844], ['landscape', 844, 390]]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(500)
    await page.screenshot({ path: `${out}/${name}.png` })
  }
} finally {
  await browser.close()
  await server.close()
}
