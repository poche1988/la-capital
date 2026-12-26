/**
 * Visual check of the running game (npm run dev in client/, default http://localhost:5180).
 *
 *   node shot.mjs <outDir> '<json [[x, z, yaw, pitch, distance], ...]>' [--spawn] [--map] [--native] [--hour 19] [--quality medium] [--wait 12] [--settle 8] [--url http://localhost:5180/]
 *
 * For each spot it teleports the player (world metres: x east, z south; the Monumento a la Bandera is 0,0), sets the
 * orbit camera (yaw radians, pitch radians, distance metres), waits for chunks/workers and saves <outDir>/shot<i>.png.
 * Uses the DEV-only hook window.__lc = { playerRig, cameraRig, locomotionDebug, timeOfDay }.
 * Software rendering (SwiftShader): about 10 s per shot and 0-1 fps; never read performance from these runs.
 */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : fallback
}
const [out, spotsJson] = args
if (!out || !spotsJson) {
  console.error("usage: node shot.mjs <outDir> '[[x,z,yaw,pitch,dist],...]' [--hour 19] [--quality medium] [--url ...]")
  process.exit(1)
}
const spots = JSON.parse(spotsJson)
const hour = Number(flag('--hour', '19'))
const quality = flag('--quality', 'medium')
const url = flag('--url', 'http://localhost:5180/?jugador=logo')
/** Seconds to wait after each teleport (chunk fetch + worker build + colliders) and once after the first load. */
const wait = Number(flag('--wait', '12'))
const settle = Number(flag('--settle', '8'))
mkdirSync(out, { recursive: true })

const browser = await chromium.launch(args.includes('--native')
  ? { channel: 'chromium', args: ['--enable-gpu'] }
  : { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => m.type() === 'error' && errors.push(`${m.location().url} ${m.text()}`))
await page.addInitScript((q) => localStorage.setItem('la-capital.quality', q), quality)
await page.goto(url)
await page.waitForFunction(() => Boolean(window.__lc?.playerRig?.body), null, { timeout: 120000 })
await page.evaluate((h) => {
  window.__lc.timeOfDay.hour = h
}, hour)
await page.waitForTimeout(settle * 1000)
if (args.includes('--spawn')) {
  await page.waitForFunction(() => window.__lc.playerRig.body.translation().y < 1.1 && document.querySelector('.hud-stats')?.textContent.includes('ms por sector'), null, { timeout: 120000 })
  console.log('spawn', await page.evaluate(() => {
    const { x, y, z } = window.__lc.playerRig.body.translation()
    return { x, y, z }
  }))
  await page.screenshot({ path: `${out}/spawn.png`, timeout: 120000 })
}
if (args.includes('--map')) {
  await page.keyboard.press('m')
  await page.locator('.fullmap canvas').waitFor({ state: 'visible' })
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${out}/map.png`, timeout: 120000 })
  await page.keyboard.press('m')
  await page.locator('.fullmap').waitFor({ state: 'detached' })
}
for (const [i, [x, z, yaw, pitch, dist]] of spots.entries()) {
  await page.evaluate(
    ([x, z, yaw, pitch, dist]) => {
      window.__lc.playerRig.body.setTranslation({ x, y: 1.5, z }, true)
      window.__lc.playerRig.body.setNextKinematicTranslation({ x, y: 1.5, z })
      Object.assign(window.__lc.cameraRig, { yaw, pitch, distance: dist })
    },
    [x, z, yaw, pitch, dist],
  )
  await page.waitForTimeout(wait * 1000)
  await page.screenshot({ path: `${out}/shot${i}.png`, timeout: 120000 })
  console.log(`saved ${out}/shot${i}.png`)
}
console.log('errors', errors)
await browser.close()
if (errors.length) process.exitCode = 1
