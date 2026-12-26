// Plays through characters, shirt, cars, 4x4, revolver, thugs and police with real input, and saves a picture of every step.
// node play.mjs [logo|chori] [quality] [touch] [step...]  (starts its own Vite server on 5187)
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServer } from '../../client/node_modules/vite/dist/node/index.js'

const [hero = 'logo', quality = 'medium', mode = 'desktop', ...only] = process.argv.slice(2)
const touch = mode === 'touch'
const port = Number(process.env.PORT || 5187)
const out = resolve('../worldgen/cache/people/play', `${hero}-${quality}${touch ? '-touch' : ''}`)
mkdirSync(out, { recursive: true })
const server = await createServer({ root: resolve('../../client'), cacheDir: resolve('../worldgen/cache/park/vite-play-' + port), server: { port, host: '127.0.0.1', hmr: false }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-unsafe-webgpu'] })
const page = await browser.newPage({ viewport: touch ? { width: 844, height: 390 } : { width: 1280, height: 720 }, hasTouch: touch })
await page.addInitScript((q) => localStorage.setItem('la-capital.quality', q), quality)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (e) => { if (e.type() === 'error') errors.push(e.text().slice(0, 500)) })
page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()) })
const shot = (name) => page.screenshot({ path: `${out}/${name}.png`, timeout: 60000 })
const wait = (ms) => page.waitForTimeout(ms)
const lc = (f, a) => page.evaluate(f, a)
const run = async (name, f) => {
  if (only.length && !only.includes(name)) return
  try { await f(); console.log('ok', name) } catch (e) { console.log('FAILED', name, String(e).slice(0, 300)) }
}
try {
  const base = `http://127.0.0.1:${port}/?hora=16.5&clima=despejado${touch ? '&touch=1' : ''}`
  if (!only.length || only.includes('select')) {
    await page.goto(base)
    await run('select', async () => {
      await page.waitForSelector('.cast-card img')
      await wait(1200)
      await shot('select')
      await page.click('.cast-shirt')
      await wait(500)
      await shot('select-bare')
      await page.click('.cast-shirt')
      await page.click(`.cast-card:nth-child(${hero === 'logo' ? 1 : 2})`)
      if (await page.locator('.cast').count()) throw new Error('selector still open')
    })
  } else await page.goto(base + '&jugador=' + hero)
  await page.waitForFunction(() => window.__lc?.playerRig?.body, null, { timeout: 90000 })
  await page.waitForSelector('.boot', { state: 'detached', timeout: 90000 })
  await wait(1500)
  const look = (yaw, pitch, distance) => lc((v) => Object.assign(window.__lc.cameraRig, v), { yaw, pitch, distance })
  const facing = () => lc(() => window.__lc.combat.player.facing)
  /** Stands somebody of the crowd `d` metres in front of the player as an actor. */
  const place = (d, thug = false) => lc(([d, thug]) => {
    const h = window.__lc
    const { x, z } = h.playerRig.position
    const yaw = h.cameraRig.yaw + Math.PI
    h.combat.nearby.length = 0
    window.__placed = { id: 'test-' + Math.random(), x: x + Math.sin(yaw) * d, z: z + Math.cos(yaw) * d, heading: yaw + Math.PI, phase: 0, scale: 0.93, shirt: '#6f8fa3', club: null, thug }
    const push = h.combat.nearby.push.bind(h.combat.nearby)
    // The crowd rewrites the list every frame: keep our stand-in in it.
    if (!window.__standin) window.__standin = setInterval(() => { if (window.__placed && !h.combat.removed.has(window.__placed.id) && !h.combat.nearby.includes(window.__placed)) push(window.__placed) }, 1)
  }, [d, thug])

  await run('stand', async () => {
    await look((await facing()) + 0.35, 0.05, 3)
    await wait(1200)
    await shot('stand')
    await lc(() => window.__lc.cast.getState().toggleShirt())
    await wait(400)
    await shot('stand-bare')
    await lc(() => window.__lc.cast.getState().toggleShirt())
    await look((await facing()) + Math.PI, 0.1, 3)
    await wait(800)
    await shot('stand-back')
  })
  await run('walk', async () => {
    await page.keyboard.down('KeyW')
    await wait(900)
    await shot('walk')
    await page.keyboard.up('KeyW')
  })
  await run('gun', async () => {
    await page.keyboard.press('KeyQ')
    await wait(700)
    await look((await facing()) - 1.2, 0.05, 3)
    await wait(600)
    await shot('gun-idle')
    await lc(() => { window.__lc.input.aimHeld = true })
    await wait(900)
    await shot('gun-aim')
    await lc(() => { window.__lc.input.fireQueued = 'aimed' })
    await wait(70)
    await shot('gun-fire')
    await page.keyboard.down('KeyD')
    await wait(500)
    await shot('gun-strafe')
    await page.keyboard.up('KeyD')
    await lc(() => { window.__lc.input.aimHeld = false })
    await page.keyboard.press('KeyR')
    await wait(700)
    await shot('gun-reload')
    await wait(1400)
    console.log('gun', JSON.stringify(await lc(() => ({ rounds: window.__lc.gun.rounds, heat: window.__lc.wanted.heat }))))
  })
  await run('target', async () => {
    await lc(() => { window.__lc.gun.drawn = true; window.__lc.cameraRig.pitch = 0.03 })
    await lc(() => { window.__lc.input.aimHeld = true })
    await wait(700)
    await place(7)
    await wait(50)
    await lc(() => { window.__lc.input.fireQueued = 'auto' })
    await wait(350)
    await shot('target')
    console.log('target', JSON.stringify(await lc(() => ({ downed: window.__lc.combat.downed.length, heat: window.__lc.wanted.heat }))))
    await lc(() => { window.__lc.input.aimHeld = false; window.__lc.wanted.heat = 0 })
  })
  await run('thug', async () => {
    await lc(() => { window.__lc.gun.drawn = true; window.__lc.cameraRig.pitch = 0.05; window.__lc.combat.player.health = 100 })
    await place(6, true)
    await lc(() => { window.__lc.gun.aimT = 0.1; window.__lc.gun.shots.push({ x: 0, y: 50, z: 0, dx: 0, dy: 1, dz: 0 }) })
    await wait(900)
    await lc(() => { window.__lc.input.aimHeld = true })
    let least = 100
    for (let i = 0; i < 14; i++) {
      await wait(300)
      if (i === 1 || i === 4) await shot('thug-' + i)
      least = Math.min(least, await lc(() => window.__lc.combat.player.health))
    }
    console.log('thug', JSON.stringify(await lc(() => window.__lc.combat.actors.map((a) => ({ armed: a.armed, mode: a.mode, sight: a.sight })))), 'lowest health', least)
    await lc(() => { window.__lc.input.aimHeld = false; window.__lc.gun.drawn = false; window.__lc.wanted.heat = 0; window.__lc.combat.player.health = 100 })
  })
  await run('mouse', async () => {
    if (touch) return
    await lc(() => { window.__lc.gun.drawn = false; window.__lc.gun.rounds = 6 })
    await page.mouse.click(640, 300)
    await wait(400)
    const locked = await lc(() => document.pointerLockElement !== null)
    await page.mouse.click(640, 300)
    await wait(120)
    const punched = await lc(() => window.__lc.combat.player.punchT >= 0)
    await wait(600)
    await page.keyboard.press('KeyQ')
    await wait(200)
    await page.mouse.down({ button: 'right' })
    await wait(300)
    const aiming = await lc(() => window.__lc.gun.aiming)
    await page.mouse.down()
    await page.mouse.up()
    await wait(150)
    const rounds = await lc(() => window.__lc.gun.rounds)
    await page.mouse.up({ button: 'right' })
    await wait(1200)
    const lowered = await lc(() => !window.__lc.gun.aiming)
    await page.keyboard.press('KeyQ')
    await lc(() => { document.exitPointerLock(); window.__lc.wanted.heat = 0 })
    console.log('mouse', JSON.stringify({ locked, punched, aiming, rounds, lowered }))
  })
  await run('jeep', async () => {
    const car = await lc(() => {
      const h = window.__lc
      const v = h.fleet.live.get(h.fleet.playerCarId)
      const p = { x: v.x + Math.cos(v.car.yaw) * 1.5, y: 1.1, z: v.z - Math.sin(v.car.yaw) * 1.5 }
      h.playerRig.body.setTranslation(p, true)
      h.playerRig.body.setNextKinematicTranslation(p, true)
      return { yaw: v.car.yaw }
    })
    await look(car.yaw + 0.75, 0.16, 6.5)
    await wait(1500)
    await shot('jeep')
    await page.keyboard.press('KeyE')
    await wait(1700)
    await shot('jeep-enter')
    await wait(2200)
    await look(car.yaw + 0.9, 0.2, 5)
    await wait(500)
    await shot('jeep-seated')
    await look(car.yaw + 1.6, 0.12, 3.4)
    await wait(500)
    await shot('jeep-side')
    await page.keyboard.down('KeyW')
    await wait(2600)
    await shot('jeep-drive')
    await page.keyboard.up('KeyW')
    console.log('jeep', JSON.stringify(await lc(() => ({ phase: window.__lc.boarding.phase, speed: window.__lc.drive.car.speed }))))
  })
  /** Parks cars side by side in front of the player, noses towards them. Returns their ids. */
  const park = (kinds, ahead = 9, turn = 0.5) => page.evaluate(async ([kinds, ahead, turn]) => {
    const { useFleet } = await import('/src/game/vehicle/fleet.ts')
    const { VEHICLES } = await import('/src/game/vehicle/kinds.ts')
    const h = window.__lc
    const { x, z } = h.playerRig.position
    const yaw = h.cameraRig.yaw + Math.PI
    for (const e of useFleet.getState().entries) if (e.id !== h.fleet.playerCarId || kinds.length > 1) useFleet.getState().remove(e.id)
    return kinds.map((kind, i) => {
      const side = (i - (kinds.length - 1) / 2) * 3.1
      const paints = VEHICLES[kind].paints
      return useFleet.getState().add({ role: 'parked', kind, paint: paints[(i * 3 + 1) % paints.length], x: x + Math.sin(yaw) * ahead + Math.cos(yaw) * side, z: z + Math.cos(yaw) * ahead - Math.sin(yaw) * side, yaw: yaw + Math.PI + turn })
    })
  }, [kinds, ahead, turn])
  await run('cars', async () => {
    const rows = [['gol', 'bora', 'fox', 'polo'], ['208', 'c3', 'cronos', 'prisma'], ['corolla', 'etios', 'sandero', 'a3'], ['hilux', 'amarok', 'ranger', 'kangoo'], ['commander', 'bj30', 'ecosport', 'taxi']]
    await look((await facing()) + Math.PI, 0.16, 2.2)
    for (const [i, row] of rows.entries()) {
      for (const [tag, turn] of [['front', 0.55], ['rear', 2.6]]) {
        await park(row, 7, turn)
        await wait(900)
        await shot(`cars-${i}-${tag}`)
      }
    }
  })
  await run('door', async () => {
    const [id] = await park(['corolla', 'hilux'], 6, 1.2)
    await wait(600)
    const yaw = await lc((id) => {
      const h = window.__lc
      const v = h.fleet.live.get(id)
      const p = { x: v.x + Math.cos(v.car.yaw) * 1.7, y: 1.1, z: v.z - Math.sin(v.car.yaw) * 1.7 }
      h.playerRig.body.setTranslation(p, true)
      h.playerRig.body.setNextKinematicTranslation(p, true)
      return v.car.yaw
    }, id)
    await look(yaw + 0.8, 0.14, 5)
    await wait(700)
    await page.keyboard.press('KeyE')
    let widest = 0
    for (let i = 0; i < 40; i++) {
      const door = await lc((id) => window.__lc.fleet.live.get(id).door, id)
      if (door > 0.85 && widest <= 0.85) await shot('door-open')
      widest = Math.max(widest, door)
      if (await lc(() => window.__lc.boarding.phase === 'driving')) break
      await wait(100)
    }
    await look(yaw + 1.35, 0.1, 4)
    await wait(600)
    await shot('door-seated')
    await page.evaluate(async (id) => {
      const { dent } = await import('/src/game/vehicle/damage.ts')
      const v = window.__lc.fleet.live.get(id)
      dent(v, v.x + Math.cos(v.car.yaw) * 0.9 + Math.sin(v.car.yaw) * 0.4, v.z - Math.sin(v.car.yaw) * 0.9 + Math.cos(v.car.yaw) * 0.4, -Math.cos(v.car.yaw), Math.sin(v.car.yaw), 13)
    }, id)
    await wait(400)
    await shot('door-dented')
    console.log('door', JSON.stringify(await lc(() => ({ phase: window.__lc.boarding.phase }))), 'widest', widest.toFixed(2))
  })
  await run('police', async () => {
    await look(await facing(), 0.1, 4.5)
    await park(['police', 'corolla'], 11, 1.1)
    const shove = async (heat, tag) => {
      await lc((heat) => {
        const h = window.__lc
        h.combat.player.health = 100
        h.wanted.heat = heat
        h.wanted.quiet = 0
        const { x, z } = h.playerRig.position
        const yaw = h.cameraRig.yaw + Math.PI
        for (const side of [-1.2, 1.2]) h.combat.spawns.push({ x: x + Math.sin(yaw) * 7 + Math.cos(yaw) * side, z: z + Math.cos(yaw) * 7 - Math.sin(yaw) * side, yaw: yaw + Math.PI, shirt: '#1b2848', cop: true, start: 'fight', vx: 0, vz: 0 })
      }, heat)
      let least = 100, drawn = 0
      for (let i = 0; i < 10; i++) {
        await wait(300)
        if (i === 3 || i === 6) await shot(`police-${tag}-${i}`)
        const s = await lc(() => ({ health: window.__lc.combat.player.health, drawn: window.__lc.combat.actors.filter((a) => a.cop && a.drawn).length }))
        least = Math.min(least, s.health)
        drawn = Math.max(drawn, s.drawn)
      }
      console.log('police', tag, 'guns out', drawn, 'lowest health', Math.round(least))
    }
    await shove(12, 'one-star')
    await lc(() => { for (const a of window.__lc.combat.actors) if (a.cop) Object.assign(a, { mode: 'walkoff', target: null, t: 30 }) })
    await wait(300)
    await shove(60, 'two-stars')
    await lc(() => { window.__lc.wanted.heat = 0; window.__lc.combat.player.health = 100 })
  })
  await run('touchui', async () => {
    if (!touch) return
    await shot('touch')
    await page.locator('.touch-gun').dispatchEvent('pointerdown')
    await wait(500)
    const b = await page.locator('.touch-fire').boundingBox()
    const at = { x: b.x + b.width / 2, y: b.y + b.height / 2 }
    const client = await page.context().newCDPSession(page)
    const send = (type, dx = 0) => client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: at.x + dx, y: at.y, id: 1 }] })
    await send('touchStart'); await wait(60); await send('touchEnd'); await wait(500)
    const tapped = await lc(() => window.__lc.gun.rounds)
    await wait(1200)
    const yaw = await lc(() => window.__lc.cameraRig.yaw)
    await send('touchStart'); await wait(400); await send('touchMove', -60); await wait(300)
    await shot('touch-aim')
    const turned = (await lc(() => window.__lc.cameraRig.yaw)) - yaw
    await send('touchEnd'); await wait(400)
    console.log('touch', JSON.stringify({ tapped, held: await lc(() => window.__lc.gun.rounds), turned }))
  })
} finally {
  await browser.close()
  await server.close()
  console.log('errors', [...new Set(errors)].slice(0, 8))
}
