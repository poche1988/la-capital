// Plays through characters, shirt, cars, 4x4, revolver, thugs and police with real input, and saves a picture of every step.
// node play.mjs [logo|chori] [quality] [desktop|touch] [step...]  (starts its own Vite server on 5187)
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServer } from '../../client/node_modules/vite/dist/node/index.js'

const [hero = 'logo', quality = 'medium', mode = 'desktop', ...only] = process.argv.slice(2)
const touch = mode === 'touch'
// SMALL=1: a smaller window for machines short of memory.
const small = !!process.env.SMALL
const port = Number(process.env.PORT || 5187)
const out = resolve('../worldgen/cache/people/play', `${hero}-${quality}${touch ? '-touch' : ''}`)
mkdirSync(out, { recursive: true })
const server = await createServer({ root: resolve('../../client'), cacheDir: resolve('../worldgen/cache/park/vite-play-' + port), server: { port, host: '127.0.0.1', hmr: false }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ channel: 'chromium', args: process.env.BLIND ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--in-process-gpu'] : ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', ...(quality === 'ultra' ? ['--enable-unsafe-webgpu'] : [])] })
// Never leaves a browser behind when the page hangs.
setTimeout(async () => {
  console.log('TIMED OUT', JSON.stringify(errors.slice(0, 5)))
  await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 4000))])
  process.exit(2)
}, Number(process.env.LIMIT || 100) * 1000).unref()
const page = await browser.newPage({ viewport: touch ? { width: 844, height: 390 } : { width: small ? 960 : 1280, height: small ? 540 : 720 }, hasTouch: touch })
await page.addInitScript((q) => localStorage.setItem('la-capital.quality', q), quality)
// Slow motion for the pictures: the game reads its time from performance.now().
await page.addInitScript(() => {
  const real = performance.now.bind(performance)
  let [k, from, base] = [1, 0, 0]
  performance.now = () => base + (real() - from) * k
  window.__slow = (next) => { base = performance.now(); from = real(); k = next }
})
const errors = []
// Without a graphics context the pictures are blank: say so and stop.
await page.exposeFunction('__lost', () => { console.log('LOST the graphics context: not enough memory?'); browser.close().finally(() => process.exit(3)) })
// BLIND=1 draws nothing: the rules and the physics can then be checked on a machine without graphics memory to spare.
const blind = !!process.env.BLIND
if (blind) await page.addInitScript(() => {
  const gl = WebGL2RenderingContext.prototype
  const source = gl.shaderSource
  gl.shaderSource = function (shader, text) {
    const fragment = this.getShaderParameter(shader, this.SHADER_TYPE) === this.FRAGMENT_SHADER
    source.call(this, shader, fragment ? '#version 300 es\nprecision mediump float; out vec4 c; void main() { c = vec4(1.0); }' : '#version 300 es\nvoid main() { gl_Position = vec4(0.0); }')
  }
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawBuffers', 'texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D', 'texStorage2D', 'texStorage3D', 'compressedTexImage2D', 'compressedTexSubImage2D', 'generateMipmap', 'bufferData', 'bufferSubData', 'renderbufferStorage', 'renderbufferStorageMultisample', 'blitFramebuffer', 'clear']) gl[name] = () => {}
})
else await page.addInitScript(() => addEventListener('webglcontextlost', () => window.__lost(), true))
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (e) => { if (e.type() === 'error') errors.push(e.text().slice(0, 500)) })
page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()) })
// LIGHT=1 keeps the streets, vehicles and people but no buildings, trees or surface textures, to take pictures with little memory.
if (process.env.LIGHT) {
  await page.route(/\/world\/.*\.json/, async (route) => {
    const response = await route.fetch()
    const json = await response.json().catch(() => null)
    if (!json?.roads) return route.fulfill({ response })
    return route.fulfill({ json: { ...json, buildings: [], trees: [], areas: [], overture: 'none' } })
  })
  // Plain grey instead of the photographed surfaces.
  await page.route(/\/(textures|park)\/.*\.(jpg|jpeg|png|webp)/, (route) => route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAE0lEQVR4nGPs6WhigAEmOAsvBwBQWgGehQt5SAAAAABJRU5ErkJggg==', 'base64') }))
}
const shot = async (name) => blind || page.screenshot({ path: `${out}/${name}.png`, timeout: 60000 })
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
  /** Looks at a vehicle from close by, `side` metres to its left and `ahead` in front, wherever the player is; null goes back. */
  const watch = (id, side = 3, ahead = 1.5, up = 1.5) => lc(([id, side, ahead, up]) => {
    const h = window.__lc
    const frozen = id === null ? null : h.fleet.live.get(id)?.car.yaw
    h.scene.onBeforeRender = id === null ? () => {} : (_r, _s, camera) => {
      const v = h.fleet.live.get(id)
      if (!v || !camera.isPerspectiveCamera) return
      const [s, c] = [Math.sin(frozen), Math.cos(frozen)]
      camera.position.set(v.x + c * side + s * ahead, up, v.z - s * side + c * ahead)
      camera.lookAt(v.x, 0.75, v.z)
      camera.updateMatrixWorld()
    }
  }, [id, side, ahead, up])
  /** Degrees between a vehicle as drawn and upright. */
  const tilt = (id) => lc((id) => {
    const seat = window.__lc.fleet.live.get(id)?.seat
    if (!seat?.parent) return null
    seat.parent.updateWorldMatrix(true, false)
    const e = seat.parent.matrixWorld.elements
    return Math.round((Math.acos(Math.min(1, e[5] / Math.hypot(e[4], e[5], e[6]))) * 180) / Math.PI)
  }, id)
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
  const park = (kinds, ahead = 9, turn = 0.5, alone = false) => page.evaluate(async ([kinds, ahead, turn, alone]) => {
    const { useFleet } = await import('/src/game/vehicle/fleet.ts')
    const { VEHICLES } = await import('/src/game/vehicle/kinds.ts')
    const h = window.__lc
    const { x, z } = h.playerRig.position
    const yaw = h.cameraRig.yaw + Math.PI
    for (const e of useFleet.getState().entries) if (e.id !== h.fleet.playerCarId || kinds.length > 1 || alone) useFleet.getState().remove(e.id)
    return kinds.map((kind, i) => {
      const side = (i - (kinds.length - 1) / 2) * 3.1
      const paints = VEHICLES[kind].paints
      return useFleet.getState().add({ role: 'parked', kind, paint: paints[(i * 3 + 1) % paints.length], x: x + Math.sin(yaw) * ahead + Math.cos(yaw) * side, z: z + Math.cos(yaw) * ahead - Math.sin(yaw) * side, yaw: yaw + Math.PI + turn })
    })
  }, [kinds, ahead, turn, alone])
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
  /** Puts the player at a point of the frame of a vehicle. */
  const beside = (id, side, ahead) => lc(([id, side, ahead]) => {
    const h = window.__lc
    const v = h.fleet.live.get(id)
    const [s, c] = [Math.sin(v.car.yaw), Math.cos(v.car.yaw)]
    const p = { x: v.x + side * c + ahead * s, y: 0.95, z: v.z - side * s + ahead * c }
    h.playerRig.body.setTranslation(p, true)
    h.playerRig.body.setNextKinematicTranslation(p, true)
    return v.car.yaw
  }, [id, side, ahead])
  /** Records the camera and the player every frame from now on; `stop` returns the worst jumps and, of the walk, how deep it went into the car. */
  const trace = async (id) => {
    await lc((id) => {
      const h = window.__lc
      const T = (window.__trace = { frames: 0, camera: 0, turn: 0, inside: 0, phases: [], on: true, at: '' })
      const last = { p: null, d: null }
      const tick = () => {
        if (!T.on) return
        const p = h.camera.position.toArray()
        const d = h.camera.getWorldDirection(h.camera.position.clone()).toArray()
        if (last.p) {
          const jump = Math.hypot(p[0] - last.p[0], p[1] - last.p[1], p[2] - last.p[2])
          if (jump > T.camera) [T.camera, T.at] = [jump, h.boarding.phase]
          T.turn = Math.max(T.turn, Math.acos(Math.min(1, d[0] * last.d[0] + d[1] * last.d[1] + d[2] * last.d[2])))
        }
        Object.assign(last, { p, d })
        const v = h.fleet.live.get(id)
        if (h.boarding.phase !== T.phases.at(-1)) T.phases.push(h.boarding.phase)
        if (v && h.boarding.phase === 'approach') {
          const [dx, dz] = [h.boarding.x - v.x, h.boarding.z - v.z]
          const [s, c] = [Math.sin(v.car.yaw), Math.cos(v.car.yaw)]
          const [hx, , hz] = v.spec.collider.halfExtents
          T.inside = Math.max(T.inside, Math.min(hx - Math.abs(dx * c - dz * s), hz - Math.abs(dx * s + dz * c)))
        }
        T.frames++
        requestAnimationFrame(tick)
      }
      tick()
    }, id)
    return () => lc(() => { window.__trace.on = false; const { on, ...t } = window.__trace; return t })
  }
  /** Takes a picture the first time each phase of getting in or out gets to a moment. */
  const film = async (tag, moments, until, limit = 12000) => {
    const left = { ...moments }
    const t0 = Date.now()
    while (Date.now() - t0 < limit) {
      const b = await lc(() => ({ phase: window.__lc.boarding.phase, t: window.__lc.boarding.t }))
      for (const [key, [phase, t]] of Object.entries(left)) if (b.phase === phase && b.t >= t) { delete left[key]; await shot(`${tag}-${key}`) }
      if (b.phase === until) return
      await wait(15)
    }
    throw new Error(tag + ' never got to ' + until)
  }
  const slow = (k) => lc((k) => window.__slow(k), k)

  await run('board', async () => {
    // From the wrong side of a car with somebody at the wheel.
    const [id] = await park(['corolla'], 6, 1.2, true)
    await wait(700)
    await lc((id) => { window.__lc.fleet.live.get(id).occupant = 'npc' }, id)
    const yaw = await beside(id, -1.9, 0.3)
    await look(yaw + 0.95, 0.2, 4.2)
    await wait(700)
    await slow(0.4)
    const stop = await trace(id)
    await page.keyboard.press('KeyE')
    await film('board', { round: ['approach', 0.5], open: ['open', 0.45], grab: ['pull', 0.3], drag: ['pull', 0.62], swing: ['pull', 0.88], thrown: ['pull', 1.12], sit: ['sit', 0.4], legs: ['swing', 0.2] }, 'driving', 40000)
    await wait(500)
    await shot('board-seated')
    console.log('board', JSON.stringify(await stop()))
    const back = await trace(id)
    await page.keyboard.press('KeyE')
    await film('leave', { door: ['exitOpen', 0.3], legs: ['swingOut', 0.2], stand: ['stand', 0.3], shut: ['leave', 0.3] }, 'none', 20000)
    await slow(1)
    await wait(900)
    await shot('leave-done')
    console.log('leave', JSON.stringify(await back()), JSON.stringify(await lc(() => window.__lc.combat.downed.length + ' down')))
    await lc(() => { window.__lc.wanted.heat = 0; window.__lc.combat.player.health = 100 })
  })
  await run('aerial', async () => {
    const id = await lc(() => window.__lc.fleet.playerCarId)
    const yaw = await beside(id, 1.7, 0)
    await look(yaw + 0.6, 0.2, 6)
    await wait(500)
    await page.keyboard.press('KeyE')
    await film('aerial', {}, 'driving')
    await page.keyboard.down('KeyW')
    await wait(900)
    if (touch) await page.getByRole('button', { name: /cámara aérea/ }).dispatchEvent('pointerdown')
    else await page.keyboard.press('KeyV')
    await wait(500)
    await shot('aerial-rising')
    await wait(1800)
    await shot('aerial')
    const height = await lc(() => window.__lc.camera.position.y - window.__lc.playerRig.position.y)
    await page.keyboard.up('KeyW')
    if (touch) await page.getByRole('button', { name: /cámara aérea/ }).dispatchEvent('pointerdown')
    else await page.keyboard.press('KeyV')
    await wait(1800)
    await shot('aerial-back')
    console.log('aerial', JSON.stringify({ height, back: await lc(() => window.__lc.camera.position.y - window.__lc.playerRig.position.y) }))
    if (height < 18) throw new Error('not above the street')
  })
  // On the road, where the 4x4 was.
  const parkMoto = async () => {
    const id = await lc(async () => {
      const { useFleet } = await import('/src/game/vehicle/fleet.ts')
      const h = window.__lc
      const { x, z, car } = (window.__spot ??= (({ x, z, car }) => ({ x, z, car: { yaw: car.yaw } }))(h.fleet.live.get(h.fleet.playerCarId)))
      for (const e of useFleet.getState().entries) useFleet.getState().remove(e.id)
      return useFleet.getState().add({ role: 'parked', kind: 'moto110', paint: '#1d4f9c', x, z, yaw: car.yaw })
    })
    await wait(700)
    const yaw = await beside(id, 1.3, -0.4)
    await look(yaw + 0.9, 0.16, 3.4)
    await wait(700)
    return id
  }
  await run('moto', async () => {
    const id = await parkMoto()
    await shot('moto-parked')
    await slow(0.4)
    await page.keyboard.press('KeyE')
    await film('moto', { leg: ['mount', 0.32], down: ['mount', 0.55] }, 'driving', 20000)
    await slow(1)
    await wait(500)
    await shot('moto-seated')
    await page.keyboard.down('KeyW')
    const speeds = []
    for (let i = 0; i < 11; i++) { await wait(100); speeds.push(await lc(() => Math.round(window.__lc.drive.car.speed * 10) / 10)) }
    console.log('speeds', speeds.join(' '))
    await page.keyboard.down('KeyA')
    await wait(330)
    await shot('moto-lean')
    const lean = await lc((id) => window.__lc.fleet.live.get(id).car.roll, id)
    await page.keyboard.up('KeyA')
    console.log('lean', lean)
    await page.keyboard.up('KeyW')
    await page.keyboard.down('KeyS')
    for (let i = 0; i < 40 && (await lc(() => window.__lc.drive.car.speed > 0.3)); i++) await wait(50)
    await page.keyboard.up('KeyS')
    await wait(300)
    await page.keyboard.press('KeyE')
    await film('moto-off', { leg: ['dismount', 0.3] }, 'none', 6000)
  })
  await run('crash', async () => {
    const id = await parkMoto()
    await page.keyboard.press('KeyE')
    for (let i = 0; i < 100 && (await lc(() => window.__lc.boarding.phase !== 'driving')); i++) await wait(60)
    await page.keyboard.down('KeyW')
    await wait(500)
    // A car across the way: over the bars.
    await lc(async (id) => {
      const { useFleet } = await import('/src/game/vehicle/fleet.ts')
      const v = window.__lc.fleet.live.get(id)
      const [s, c] = [Math.sin(v.car.yaw), Math.cos(v.car.yaw)]
      Object.assign(v.car, { speed: 13, steer: 0, slip: 0 })
      useFleet.getState().add({ role: 'parked', kind: 'gol', paint: '#eceeee', x: v.x + s * 15, z: v.z + c * 15, yaw: v.car.yaw + 1.5 })
    }, id)
    const run = []
    for (let i = 0; i < 60 && !(await lc(() => window.__lc.combat.player.fall)); i++) { await wait(50); run.push(await lc(() => Math.round(window.__lc.drive.car.speed * 10) / 10)) }
    console.log('to the crash', run.join(' '))
    await slow(0.3)
    for (const k of [0, 1, 2]) { await wait(260); await shot('moto-crash-' + k) }
    const fell = await lc((id) => ({ fall: !!window.__lc.combat.player.fall, down: window.__lc.fleet.live.get(id)?.down, health: Math.round(window.__lc.combat.player.health) }), id)
    await page.keyboard.up('KeyW')
    for (let i = 0; i < 260 && (await lc(() => window.__lc.combat.player.fall && !window.__lc.combat.player.fall.stand)); i++) await wait(60)
    for (const k of [0, 1, 2]) { await wait(500); await shot('moto-rise-' + k) }
    await slow(1)
    await wait(1500)
    await shot('moto-up')
    console.log('moto', JSON.stringify({ ...fell, over: await lc(() => window.__lc.combat.player.fall === null) }))
    if (!fell.down) throw new Error('the bike did not go down')
    // Stand it up and ride it again.
    const y2 = await beside(id, 1.2, -0.3)
    await look(y2 + 0.9, 0.2, 3.4)
    await wait(500)
    await page.keyboard.press('KeyE')
    await film('moto-lift', { up: ['lift', 0.6] }, 'driving', 9000)
    await wait(400)
    await shot('moto-again')
    await lc(() => { window.__lc.wanted.heat = 0; window.__lc.combat.player.health = 100 })
  })
  await run('traffic', async () => {
    // Every car on the streets for a while: does it turn back, leave the street, get stuck or appear in sight?
    await lc(() => {
      const h = window.__lc
      const T = (window.__traffic = { cars: new Map(), born: [], gone: [], start: performance.now() })
      const frustum = (v) => {
        const p = h.camera.position.clone().set(v.x, 1, v.z).project(h.camera)
        return Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1
      }
      const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
      T.timer = setInterval(() => {
        const t = (performance.now() - T.start) / 1000
        const { x, z } = h.playerRig.position
        for (const v of h.fleet.live.values()) {
          if (v.role !== 'traffic') continue
          const d = Math.hypot(v.x - x, v.z - z)
          let c = T.cars.get(v.id)
          if (!c) {
            T.cars.set(v.id, (c = { log: [], way: 0, still: 0, stillest: 0, uturn: 0, off: 0 }))
            if (t > 1) T.born.push({ d: Math.round(d), inFrame: frustum(v) })
          }
          const last = c.log.at(-1)
          if (last) {
            const step = Math.hypot(v.x - last.x, v.z - last.z)
            c.way += step
            c.still = step < 0.05 ? c.still + t - last.t : 0
            c.stillest = Math.max(c.stillest, c.still)
          }
          const old = c.log.find((l) => c.way - l.way < 16)
          if (old && Math.abs(wrap(v.car.yaw - old.yaw)) > 2.6) c.uturn++
          c.log.push({ t, x: v.x, z: v.z, yaw: v.car.yaw, way: c.way })
          const s = v.path && (() => { let m = Infinity; for (let i = 1; i < v.path.xs.length; i++) { const [ax, az] = [v.path.xs[i - 1], v.path.zs[i - 1]]; const [dx, dz] = [v.path.xs[i] - ax, v.path.zs[i] - az]; const k = Math.max(0, Math.min(1, ((v.x - ax) * dx + (v.z - az) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(ax + dx * k - v.x, az + dz * k - v.z)) } return m })()
          if (s > 1.5 && v.reversing <= 0) c.off++
        }
      }, 200)
    })
    // The second half on the move, at the pace of a car.
    const move = () => lc(async () => {
      const h = window.__lc
      const { extendTrip, placesOn, startTrip } = await import('/src/game/vehicle/roadGraph.ts')
      const { pathPose } = await import('/src/game/vehicle/traffic.ts')
      const { x, z } = h.playerRig.position
      const at = [...placesOn(h.fleet.streets, x, z, 0, 90)][0]
      const trip = startTrip(h.fleet.streets, at.exit, at.distance)
      let d = 0
      let last = performance.now()
      window.__ride = setInterval(() => {
        const now = performance.now()
        d += ((now - last) / 1000) * 14
        last = now
        extendTrip(h.fleet.streets, trip, d + 60)
        const p = pathPose(trip, Math.min(d, trip.length), 5)
        h.playerRig.body.setTranslation({ x: p.x, y: 1.2, z: p.z }, true)
        h.cameraRig.yaw = p.yaw + Math.PI
      }, 50)
    })
    for (let i = 0; i < 5; i++) { if (i === 2) await move(); await wait(7000); if (i === 1 || i === 3) await shot('traffic-' + i) }
    const r = await lc(() => {
      const T = window.__traffic
      clearInterval(T.timer)
      clearInterval(window.__ride)
      const cars = [...T.cars.values()].filter((c) => c.log.length > 10)
      return { cars: cars.length, now: [...window.__lc.fleet.live.values()].filter((v) => v.role === 'traffic').length, uturns: cars.filter((c) => c.uturn).length, off: cars.filter((c) => c.off > 2).length, stuck: cars.filter((c) => c.stillest > 12).length, metres: Math.round(cars.reduce((s, c) => s + c.way, 0) / cars.length), born: T.born.length, nearest: Math.min(...T.born.map((b) => b.d)), inFrameUnder200: T.born.filter((b) => b.inFrame && b.d < 200).length }
    })
    console.log('traffic', JSON.stringify(r))
    if (r.uturns || r.off) throw new Error('cars leave their street')
  })
  await run('livery', async () => {
    const id = await lc(async () => {
      const { useFleet } = await import('/src/game/vehicle/fleet.ts')
      const { x, z } = window.__lc.playerRig.position
      return useFleet.getState().add({ role: 'parked', kind: 'police', paint: '#ffffff', x: x + 8, z, yaw: 0.4 })
    })
    await wait(500)
    for (const [k, side] of [['left', 4], ['right', -4]]) { await watch(id, side, 0.5, 1.2); await wait(200); await shot('livery-' + k) }
    await watch(null)
  })
  await run('spill', async () => {
    // Knocked over at several speeds: how it goes down and where it ends.
    for (const speed of [0, 5, 12]) {
      const id = await parkMoto()
      await lc(([id, speed]) => { const v = window.__lc.fleet.live.get(id); v.fall = { vx: Math.sin(v.car.yaw) * speed, vy: 0.5, vz: Math.cos(v.car.yaw) * speed, spin: 0.5 } }, [id, speed])
      const angles = []
      for (let i = 0; i < 14; i++) { await wait(140); angles.push(await tilt(id)) }
      console.log('spill at', speed, 'tilt', angles.join(' '))
      await watch(id, 2.6, 1.4)
      await wait(200)
      await shot('spill-' + speed)
      await watch(null)
      if (!(angles.at(-1) > 55)) throw new Error('the bike does not lie down')
    }
  })
  await run('chorros', async () => {
    const ride = (dist, side) => lc(async ([dist, side]) => {
      const { useFleet } = await import('/src/game/vehicle/fleet.ts')
      const h = window.__lc
      for (const e of useFleet.getState().entries) if (e.id !== h.fleet.playerCarId) useFleet.getState().remove(e.id)
      const { x, z } = h.playerRig.position
      const yaw = h.cameraRig.yaw + Math.PI
      const [s, c] = [Math.sin(yaw), Math.cos(yaw)]
      // Along the view, coming towards the player on their left.
      const at = (d) => [x + s * d + c * side, z + c * d - s * side]
      const points = [...at(dist), ...at(-60)]
      return useFleet.getState().add({ role: 'traffic', gang: true, kind: 'moto110', paint: '#1d4f9c', x: points[0], z: points[1], yaw: yaw + Math.PI, route: { speed: 9, trip: { graph: null, xs: [points[0], points[2]], zs: [points[1], points[3]], cum: [0, dist + 60], length: dist + 60, at: { street: { width: 8 }, dir: 1 }, drawn: 0, ended: true } } })
    }, [dist, side])
    // Looking up the street from beside the 4x4.
    const car = await lc(() => { const h = window.__lc; const v = h.fleet.live.get(h.fleet.playerCarId); return { id: h.fleet.playerCarId, yaw: v.car.yaw } })
    await beside(car.id, 2, 1)
    await look(car.yaw + Math.PI, 0.1, 2.6)
    await wait(300)
    await lc(() => { window.__lc.combat.player.health = 100; window.__lc.wanted.heat = 0 })
    let id = await ride(12, 1.7)
    await wait(350)
    await slow(0.06)
    for (const [k, side, ahead] of [[0, 2.2, 1.6], [1, -2.3, 0.3], [2, 1.6, -2]]) { await watch(id, side, ahead); await wait(500); await shot('chorros-near-' + k) }
    await watch(null)
    await slow(1)
    await lc(() => { window.__lc.combat.player.health = 100 })
    id = await ride(26, 2.6)
    await wait(500)
    await lc((id) => { window.__lc.fleet.live.get(id).gang.calm = 0 }, id)
    let least = 100
    for (let i = 0; i < 11; i++) {
      await wait(280)
      if (i === 2 || i === 5 || i === 8) await shot('chorros-' + i)
      least = Math.min(least, await lc(() => window.__lc.combat.player.health))
    }
    console.log('chorros', JSON.stringify(await lc((id) => { const v = window.__lc.fleet.live.get(id); return v && { ...v.gang, speed: v.car.speed } }, id)), 'lowest health', Math.round(least))
    // Shoot the passenger, then the driver.
    for (const [seat, tag] of [[1, 'passenger'], [0, 'driver']]) {
      await lc(() => { window.__lc.combat.player.health = 100; for (const a of window.__lc.combat.actors) a.health = 0 })
      id = await ride(13, 1.8)
      await wait(700)
      await slow(0.25)
      await watch(id, 3.4, 2.2)
      await lc(async ([id, seat]) => {
        const h = window.__lc
        const v = h.fleet.live.get(id)
        const p = h.playerRig.position
        // From the front the driver covers the passenger: that one is shot from behind.
        const o = seat ? { x: v.x - Math.sin(v.car.yaw) * 6, y: p.y + 1.45, z: v.z - Math.cos(v.car.yaw) * 6 } : { x: p.x, y: p.y + 1.45, z: p.z }
        const t = v.riders[seat].bone('DEF-spine003', v.riders[seat].model.position.clone())
        const d = Math.hypot(t.x - o.x, t.y - o.y, t.z - o.z)
        h.gun.shots.push({ ...o, dx: (t.x - o.x) / d, dy: (t.y - o.y) / d, dz: (t.z - o.z) / d })
      }, [id, seat])
      for (const k of [0, 1, 2]) { await wait(k ? 380 : 170); await shot(`chorros-${tag}-${k}`) }
      if (tag === 'driver' && !(await lc((id) => window.__lc.fleet.live.get(id)?.down, id))) throw new Error('the bike did not go down')
      console.log('chorros', tag, JSON.stringify(await lc((id) => { const v = window.__lc.fleet.live.get(id); return { down: v?.down, passenger: v?.gang?.passenger, onTheGround: window.__lc.combat.downed.length } }, id)))
      await slow(1)
    }
    await wait(4200)
    await shot('chorros-after')
    console.log('bike lies at', await tilt(id), 'degrees')
    await watch(null)
    console.log('chorros after', JSON.stringify(await lc(() => window.__lc.combat.actors.map((a) => ({ mode: a.mode, armed: a.armed, health: Math.round(a.health) })))))
    await lc(() => { window.__lc.wanted.heat = 0; window.__lc.combat.player.health = 100 })
  })
  await run('knock', async () => {
    // The player's car against a motorbike with somebody on it.
    const id = await lc(() => window.__lc.fleet.playerCarId)
    const yaw = await beside(id, 1.7, 0)
    await look(yaw + Math.PI + 0.5, 0.2, 6)
    await wait(400)
    await page.keyboard.press('KeyE')
    await film('knock', {}, 'driving')
    const bike = await lc(async (id) => {
      const { useFleet } = await import('/src/game/vehicle/fleet.ts')
      const v = window.__lc.fleet.live.get(id)
      for (const e of useFleet.getState().entries) if (e.id !== id) useFleet.getState().remove(e.id)
      const [s, c] = [Math.sin(v.car.yaw), Math.cos(v.car.yaw)]
      return useFleet.getState().add({ role: 'parked', kind: 'moto150', paint: '#b3232a', x: v.x + s * 9, z: v.z + c * 9, yaw: v.car.yaw + 1.2 })
    }, id)
    await wait(500)
    await lc(([id, bike]) => { window.__lc.fleet.live.get(bike).occupant = 'npc'; window.__lc.fleet.live.get(id).car.speed = 13 }, [id, bike])
    await page.keyboard.down('KeyW')
    for (let i = 0; i < 80 && !(await lc((b) => window.__lc.fleet.live.get(b)?.down, bike)); i++) await wait(25)
    await slow(0.3)
    await watch(bike, 4.5, 1)
    for (const k of [0, 1, 2]) { await wait(450); await shot('knock-' + k) }
    await watch(null)
    await slow(1)
    await page.keyboard.up('KeyW')
    console.log('knock', JSON.stringify(await lc((b) => ({ down: window.__lc.fleet.live.get(b)?.down, onTheGround: window.__lc.combat.downed.length }), bike)))
    await lc(() => { window.__lc.wanted.heat = 0 })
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
    await page.locator('.touch-tool').click()
    await page.locator('.tool').nth(1).click()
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
