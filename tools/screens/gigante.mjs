// Walks the Gigante like a player: up the central stair tower to the third tier, and down the stands. Checks heights, takes pictures.
// node gigante.mjs [quality] [climb|stands]   (both parts by default; own Vite server on 5186)
import { openWalker } from './walker.mjs'

const part = process.argv[3]
const { page, put, walk, pos, shot, check, close } = await openWalker('gig-walk', [-4122.85, -3738.75, 0.03227, 0.99948])
try {
  if (part !== 'stands') {
  await put(104, -3, 1.2)
  await page.waitForTimeout(9000)
  // Outer face of the middle of the new tier: stair lanes run north-south from here.
  const back = 96.2
  await walk(back + 1.3, -4)
  let p
  for (let i = 0; i < 12; i++) {
    const lane = back + (i % 2 ? 3.6 : 1.3)
    const end = i % 2 ? -3.4 : 3.4
    p = await walk(lane, end)
    if (i < 11) p = await walk(back + (i % 2 ? 1.3 : 3.6), end)
    if (i === 5) await shot('stairs', -0.4, -1, 0.1, 7)
  }
  check('stairs reach the third tier', Math.abs(p[1] - 24.02) < 0.5, p)
  await shot('gallery', -1, 0.2, 0.1, 5)
  const mouth = 0 + (0.5 - 0.577) * -116
  await walk(back - 3, -3.4)
  await walk(back - 3, mouth)
  p = await walk(back - 12, mouth)
  check('through a vomitory', p[0] < 85.5 && p[1] > 23, p)
  await shot('third', -1, 0.1, 0.12, 5)
  }
  if (part !== 'climb') {
  await put(88, 0, 32)
  if (part) await page.waitForTimeout(8000)
  await put(88, 0, 32)
  await page.waitForTimeout(1500)
  check('stands on the third tier', (await pos())[1] > 27, await pos())
  await shot('thirdview', -1, 0, 0.3, 9)
  await put(70, 20, 19); await page.waitForTimeout(1500)
  check('stands on the upper tier', Math.abs((await pos())[1] - 16) < 2.5, await pos())
  await shot('upper', -1, -0.3, 0.2, 5)
  await put(-45, 12, 8); await page.waitForTimeout(1500)
  check('stands on Cordiviola', (await pos())[1] > 3, await pos())
  await shot('seats', -1, 0.5, 0.12, 4)
  await put(0, 62, 8); await page.waitForTimeout(1500)
  check('stands on Regatas', (await pos())[1] > 3, await pos())
  await shot('terrace', 0.3, -1, 0.15, 5)
  }
} finally {
  await close()
}
