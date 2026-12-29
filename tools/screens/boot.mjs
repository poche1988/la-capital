// Loading screen: first paint, progress, hand-over to the game, and switching to Ultra. Needs the dev server on 5180.
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
const url = process.argv[2] || 'http://localhost:5180/?jugador=logo'
const out = '../worldgen/cache/park/views/boot'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-unsafe-webgpu'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()) })
const follow = async (name) => {
  const start = Date.now()
  let shots = 0
  let text = ''
  while (Date.now() - start < 120000) {
    const now = await page.evaluate(() => document.querySelector('.boot')?.innerText.replace(/\n+/g, ' ') ?? null).catch(() => 'navigating')
    if (now === null) break
    if (now !== text) {
      text = now
      console.log(name, ((Date.now() - start) / 1000).toFixed(1) + 's', now)
      if (shots < 5) await page.screenshot({ path: `${out}/${name}-${shots++}.png` }).catch(() => {})
    }
    await page.waitForTimeout(80)
  }
  console.log(name, 'game visible after', ((Date.now() - start) / 1000).toFixed(1) + 's')
  await page.screenshot({ path: `${out}/${name}-game.png`, timeout: 90000 })
}
try {
  await page.goto(url, { waitUntil: 'commit' })
  await follow('start')
  if (process.argv[3] !== 'only') {
    if (await page.evaluate(() => 'gpu' in navigator)) {
      await page.locator('.hud-menu').click()
      await page.getByRole('tab', { name: 'Ajustes' }).click()
      await page.getByRole('button', { name: 'Ultra', exact: true }).click()
      await follow('ultra')
    } else console.log('no WebGPU in this browser')
  }
} finally {
  await browser.close()
  console.log('errors', [...new Set(errors)].slice(0, 6))
}
