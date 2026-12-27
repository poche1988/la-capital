// Walks El Coloso like a player: out through the corner doors, and up the stairs of every upper tier. Checks positions, takes pictures.
// node coloso.mjs [quality] [corners|messi|maradona|maxi|visera]   (every part by default; own Vite server on 5186)
import { openWalker } from './walker.mjs'

const only = process.argv[3]
const { page, put, walk, pos, shot, check, close } = await openWalker('coloso-walk', [-2899.85, 923.8, 0.0286, 0.99959])
let first = true
const start = async (e, n, y = 1.2) => {
  await put(e, n, y)
  await page.waitForTimeout(first ? 8000 : 1200)
  await put(e, n, y)
  await page.waitForTimeout(600)
  first = false
}
/** Dog-leg stairs: `at(b, a)` gives the ground point b metres behind the gallery and a metres along the stand. */
const climb = async (at, flights) => {
  let p
  for (let i = 0; i < flights; i++) {
    const [lane, next] = i % 2 ? [1.35, 3.65] : [3.65, 1.35]
    const end = i % 2 ? -3.5 : 3.5
    p = await walk(...at(lane, end))
    if (i < flights - 1) p = await walk(...at(next, end))
  }
  // Out onto the gallery, clear of the railing.
  return walk(...at(-1.5, flights % 2 ? 3.5 : -3.5))
}
const parts = {
  async corners() {
    const ways = {
      noroeste: [[-38, 50], [-39.7, 57], [-52.9, 58.5], [-64, 73.5]],
      suroeste: [[-38, -50], [-39.7, -57.1], [-51, -59.5], [-58.5, -71]],
      noreste: [[39, 50], [40.8, 53.4], [46.5, 57], [58, 69]],
      sureste: [[38, -50], [40, -55.2], [45.5, -57.4], [49.4, -58.5], [58.3, -66.2]],
    }
    for (const [name, [from, ...way]] of Object.entries(ways)) {
      await start(...from)
      let p
      for (const q of way) p = await walk(...q)
      check('out by the ' + name + ' corner', Math.hypot(p[0] - way.at(-1)[0], p[2] - way.at(-1)[1]) < 1.2, p)
    }
  },
  async messi() {
    // Stair 7A from the yard to the second floor, then the flight inside, one bay towards the centre.
    await start(-38.6, 113)
    let p = await walk(-38.6, 98)
    p = await walk(-38.6, 84)
    check('stair 7A reaches the second floor', Math.abs(p[1] - 8.3) < 0.4, p)
    await shot('messi-stair', 0, 1, 0.15, 5)
    p = await walk(-37.5, 80.2)
    p = await walk(-33.5, 80.2)
    p = await walk(-24.6, 80.2)
    check('the inner flight reaches the Messi gallery', Math.abs(p[1] - 12.66) < 0.4, p)
    p = await walk(-23, 79.6)
    await shot('messi-gallery', 0.2, -1, 0.05, 4)
    p = await walk(-23, 71)
    check('through a Messi vomitory', p[2] < 72.5 && p[1] > 11, p)
    await shot('messi', 0.2, -1, 0.1, 4)
  },
  async maradona() {
    const at = (b, a) => [36.3 - 26.8 - a, -68.8 - 11.5 - b]
    await start(...at(3.65, -4.6))
    let p = await climb(at, 6)
    check('stairs reach the Maradona gallery', Math.abs(p[1] - 10.1) < 0.5, p)
    await walk(14.2, -78)
    p = await walk(12.7, -78)
    p = await walk(12.7, -71.2)
    check('through a Maradona vomitory', p[2] > -72.5 && p[1] > 8.8, p)
    await shot('maradona', -0.2, 1, 0.1, 4)
  },
  async maxi() {
    const at = (b, a) => [58 + 15.6 + b, 46.1 - 5.2 - a]
    await start(...at(3.65, -4.6))
    let p = await climb(at, 8)
    check('stairs reach the Maxi gallery', Math.abs(p[1] - 14.65) < 0.5, p)
    await walk(72.4, 36)
    p = await walk(72.4, 27.9)
    p = await walk(65.5, 27.9)
    check('through a Maxi vomitory', p[0] < 66.8 && p[1] > 13, p)
    await shot('maxi', -1, -0.2, 0.12, 4)
  },
  async visera() {
    await start(-75.9, 29.5)
    await walk(-75.9, 16.9)
    let p = await walk(-75.9, 15.2)
    check('stairs reach the booth of the Visera', Math.abs(p[1] - 6.9) < 0.6, p)
    p = await walk(-70.2, 15.2)
    check('through to the seats of the Visera', p[0] > -71.5 && p[1] > 6, p)
    await shot('visera', 1, -0.3, 0.02, 1.5)
    await start(-60, 0, 5)
    p = await pos()
    check('stands on the seats of the Visera', p[1] > 2, p)
    await start(-12, 65, 7)
    p = await pos()
    check('stands on the Palomar', p[1] > 2, p)
    await shot('palomar', 0.3, -1, 0.12, 4)
  },
}
try {
  for (const [name, run] of Object.entries(parts)) if (!only || only === name) await run()
} finally {
  await close()
}
