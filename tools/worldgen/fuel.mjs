/**
 * The petrol stations of Rosario where they stand: OpenStreetMap (ODbL), with the canopies and shops it has mapped.
 *   curl -A worldgen/1.0 https://overpass-api.de/api/interpreter --data-urlencode 'data=[out:json][timeout:90];
 *     area["name"="Rosario"]["admin_level"="8"]->.a;nwr["amenity"="fuel"](-33.03,-60.80,-32.85,-60.60)->.f;(.f;way(around.f:45)["building"];
 *     way(around.f:45)["shop"];node(around.f:45)["shop"];);out tags geom;' -o cache/city/fuel.json
 *   node tools/worldgen/fuel.mjs   → client/src/game/world/fuel.json
 * Each: brand, whether it sells gas (GNC), outlines of the canopies, pumps [x, z, yaw], shop [x, z, yaw, width, depth] with +z towards them, the
 * totem [x, z, yaw], and the generated buildings they take the place of.
 */
import fs from 'node:fs'
const CHUNKS = new URL('../../client/public/world/chunks/', import.meta.url)
const OUT = new URL('../../client/src/game/world/fuel.json', import.meta.url)
const { elements } = JSON.parse(fs.readFileSync(new URL('./cache/city/fuel.json', import.meta.url), 'utf8'))
const X = (lon) => (lon + 60.630465) * 93491
const Z = (lat) => -(lat + 32.947713) * 110908
const chunks = new Map()
const chunk = (id) => {
  if (!chunks.has(id)) {
    const f = new URL(id + '.json', CHUNKS)
    chunks.set(id, fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null)
  }
  return chunks.get(id)
}
const near = (x, z) => [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => chunk(`${Math.floor(x / 250) + i}_${Math.floor(z / 250) + j}`))).filter(Boolean)
const inRing = (r, x, z) => {
  let o = false
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) o = !o
  return o
}
const area = (r) => {
  let a = 0
  for (let i = 0; i < r.length; i += 2) a += r[i] * r[(i + 3) % r.length] - r[(i + 2) % r.length] * r[i + 1]
  return Math.abs(a) / 2
}
const mid = (r) => {
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (let i = 0; i < r.length; i += 2) [x0, z0, x1, z1] = [Math.min(x0, r[i]), Math.min(z0, r[i + 1]), Math.max(x1, r[i]), Math.max(z1, r[i + 1])]
  return [(x0 + x1) / 2, (z0 + z1) / 2]
}
/** Smallest rectangle around a ring: middle, direction of its longer side, half sides. */
const box = (r) => {
  let best = null
  for (let i = 0; i < r.length; i += 2) {
    const [dx, dz] = [r[(i + 2) % r.length] - r[i], r[(i + 3) % r.length] - r[i + 1]]
    const l = Math.hypot(dx, dz)
    if (l < 0.5) continue
    const [ux, uz] = [dx / l, dz / l]
    let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (let k = 0; k < r.length; k += 2) {
      const [a, b] = [r[k] * ux + r[k + 1] * uz, -r[k] * uz + r[k + 1] * ux]
      ;[a0, a1, b0, b1] = [Math.min(a0, a), Math.max(a1, a), Math.min(b0, b), Math.max(b1, b)]
    }
    const s = (a1 - a0) * (b1 - b0)
    if (best && s >= best.s) continue
    const [a, b] = [(a0 + a1) / 2, (b0 + b1) / 2]
    best = { s, x: a * ux - b * uz, z: a * uz + b * ux, ux, uz, hu: (a1 - a0) / 2, hv: (b1 - b0) / 2 }
  }
  return best
}
/** The same rectangle seen from the street at (tx, tz): [x, z, yaw, width, depth]; +z local is the side nearest to it. */
const facing = (b, tx, tz) => {
  const sides = [[b.ux, b.uz, b.hv, b.hu], [-b.ux, -b.uz, b.hv, b.hu], [-b.uz, b.ux, b.hu, b.hv], [b.uz, -b.ux, b.hu, b.hv]]
  const l = Math.hypot(tx - b.x, tz - b.z) || 1
  const [nx, nz, w, d] = sides.reduce((p, q) => (q[0] * (tx - b.x) + q[1] * (tz - b.z) > p[0] * (tx - b.x) + p[1] * (tz - b.z) + l * 0.01 ? q : p))
  return [b.x, b.z, Math.atan2(nx, nz), w * 2, d * 2]
}
const corners = ([x, z, yaw, w, d], grow = 0) => {
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)]
  return [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([i, j]) => {
    const [a, b] = [i * (w / 2 + grow), j * (d / 2 + grow)]
    return [x + a * c + b * s, z - a * s + b * c]
  })
}
/** Points over a rectangle, about every 2 m. */
const points = ([x, z, yaw, w, d], grow = 0) => {
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)]
  const [n, m] = [Math.ceil(w / 2) + 1, Math.ceil(d / 2) + 1]
  return Array.from({ length: n * m }, (_, k) => {
    const [a, b] = [((k % n) / (n - 1) - 0.5) * (w + grow * 2), (Math.floor(k / n) / (m - 1) - 0.5) * (d + grow * 2)]
    return [x + a * c + b * s, z - a * s + b * c]
  })
}
const share = (rect, ring) => {
  const p = points(rect)
  return p.filter(([x, z]) => inRing(ring, x, z)).length / p.length
}
const STREETS = new Set(['primary', 'secondary', 'residential'])
const flat = (g) => g.slice(0, -1).flatMap((p) => [X(p.lon), Z(p.lat)])
const mapped = elements.filter((e) => e.type === 'way' && e.geometry && e.tags.amenity !== 'fuel').map((e) => ({ tags: e.tags, ring: flat(e.geometry), id: `w${e.id}` }))
const BRANDS = [[/ypf/i, 'YPF'], [/shell/i, 'SHELL'], [/axion|esso/i, 'AXION'], [/puma/i, 'PUMA'], [/gulf/i, 'GULF'], [/dapsa/i, 'DAPSA'], [/pdv/i, 'PDV SUR'], [/oyrsa/i, 'OYRSA']]
const used = new Set()
const out = []
const how = { mapped: 0, guessed: 0, placed: 0, shops: 0, none: 0, totem: 0 }
for (const e of elements.filter((q) => q.tags?.amenity === 'fuel')) {
  const outline = e.geometry ? flat(e.geometry) : null
  const [px, pz] = outline ? mid(outline) : e.bounds ? [(X(e.bounds.minlon) + X(e.bounds.maxlon)) / 2, (Z(e.bounds.minlat) + Z(e.bounds.maxlat)) / 2] : [X(e.lon), Z(e.lat)]
  if (out.some((o) => o.canopies.some((c) => Math.hypot(mid(c)[0] - px, mid(c)[1] - pz) < 28))) continue
  const here = near(px, pz)
  const lines = here.flatMap((c) => c.roads).filter((r) => STREETS.has(r.kind) && !r.heights && !r.motorway).flatMap((r) => Array.from({ length: r.points.length / 2 - 1 }, (_, i) => ({ s: r.points.slice(i * 2, i * 2 + 4), half: r.width / 2, main: r.kind !== 'residential' }))).filter(({ s: [ax, az, bx, bz] }) => Math.min(ax, bx) < px + 90 && Math.max(ax, bx) > px - 90 && Math.min(az, bz) < pz + 90 && Math.max(az, bz) > pz - 90)
  const toStreet = (x, z) => {
    let best = null
    for (const { s: [ax, az, bx, bz], half, main } of lines) {
      const l2 = (bx - ax) ** 2 + (bz - az) ** 2
      const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2)) : 0
      const [qx, qz] = [ax + (bx - ax) * t, az + (bz - az) * t]
      const d = Math.hypot(qx - x, qz - z) - half
      if (!best || d - (main ? 6 : 0) < best.d - (best.main ? 6 : 0)) best = { d, x: qx, z: qz, half, main, yaw: Math.atan2(bx - ax, bz - az) }
    }
    return best
  }
  const gap = (x, z) => Math.min(...lines.map(({ s: [ax, az, bx, bz], half }) => {
    const l2 = (bx - ax) ** 2 + (bz - az) ** 2
    const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2)) : 0
    return Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z) - half
  }))
  const street = toStreet(px, pz)
  if (!street || street.d > 60) {
    console.log('off the map', e.id, e.tags.name, px | 0, pz | 0, here.length)
    how.none++
    continue
  }
  const walls = here.flatMap((c) => c.buildings).filter((b) => b.footprint.some((v, i) => i % 2 === 0 && Math.abs(v - px) < 70 && Math.abs(b.footprint[i + 1] - pz) < 70))
  const reach = outline && !e.tags.building ? Math.sqrt(area(outline)) * 0.7 + 6 : 26
  const roofs = mapped
    .filter((b) => (b.tags.building === 'roof' || b.tags.building === 'carport') && !used.has(b.id) && area(b.ring) > 35 && area(b.ring) < 900)
    .map((b) => ({ ...b, m: mid(b.ring) }))
    .filter((b) => Math.hypot(b.m[0] - px, b.m[1] - pz) < reach)
    .sort((a, b) => Math.hypot(a.m[0] - px, a.m[1] - pz) - Math.hypot(b.m[0] - px, b.m[1] - pz))
    .slice(0, 3)
  roofs.forEach((b) => used.add(b.id))
  let rects = roofs.map((b) => ({ ...box(b.ring), ring: b.ring }))
  if (e.tags.building === 'roof' && !rects.length) rects = [{ ...box(outline), ring: outline }]
  const clear = (rect, off, room) => points(rect, 0.6).every(([x, z]) => gap(x, z) > off && !(room && walls.some((b) => inRing(b.footprint, x, z))))
  if (rects.length) how.mapped++
  else {
    // The aerial footprints have most canopies too: a clean rectangle right where the station is.
    const g = walls
      .map((b) => ({ a: area(b.footprint), m: mid(b.footprint), k: box(b.footprint) }))
      .filter((b) => b.a > 60 && b.a < 420 && b.a / b.k.s > 0.86 && Math.min(b.k.hu, b.k.hv) > 3 && Math.hypot(b.m[0] - px, b.m[1] - pz) < 13)
      .sort((a, b) => Math.hypot(a.m[0] - px, a.m[1] - pz) - Math.hypot(b.m[0] - px, b.m[1] - pz))[0]
    if (g) {
      rects = [g.k]
      how.guessed++
    } else {
      // The free spot closest to it, along the street.
      let best = null
      for (const [w, d] of [[15, 9], [11, 7]])
        for (let i = -12; i <= 12; i++)
          for (let j = -12; j <= 12; j++) {
            if (best && best.w > w) continue
            const [x, z] = [px + i * 1.5, pz + j * 1.5]
            const dist = Math.hypot(i, j)
            if (best && best.w === w && dist >= best.dist) continue
            if (clear([x, z, street.yaw + Math.PI / 2, w, d], 2.4, true)) best = { x, z, w, d, dist }
          }
      const under = walls
        .map((b) => ({ a: area(b.footprint), m: mid(b.footprint), k: { ...box(b.footprint), ring: b.footprint } }))
        .filter((b) => b.a > 50 && b.a < 1000 && Math.hypot(b.m[0] - px, b.m[1] - pz) < 28)
        .sort((a, b) => Math.hypot(a.m[0] - px, a.m[1] - pz) - Math.hypot(b.m[0] - px, b.m[1] - pz))[0]
      if (!best && under) {
        // Under a roof of its own: the hall it is in.
        rects = [under.k]
        how.placed++
      } else if (!best) {
        console.log('no room', e.id, e.tags.name, px | 0, pz | 0)
        how.none++
        continue
      }
      if (best) {
        const u = [Math.sin(street.yaw), Math.cos(street.yaw)]
        rects = [{ x: best.x, z: best.z, ux: u[0], uz: u[1], hu: best.w / 2, hv: best.d / 2 }]
        how.placed++
      }
    }
  }
  const canopies = rects.map((b) => {
    const s = toStreet(b.x, b.z)
    return facing(b, s.x, s.z)
  })
  const hide = new Set(walls.filter((b) => canopies.some((c) => share(c, b.footprint) > 0.25 || inRing(corners(c), ...mid(b.footprint)))).filter((b) => area(b.footprint) < 1300).map((b) => b.id))
  const c0 = canopies[0]
  // The shop: what stands next to the pumps and is about its size.
  const inside = (x, z) => !outline || e.tags.building || inRing(outline, x, z)
  const shopLike = walls
    .filter((b) => !hide.has(b.id))
    .map((b) => ({ b, a: area(b.footprint), k: box(b.footprint) }))
    .filter(({ a, k }) => a > 28 && a < 330 && a / k.s > 0.72 && Math.min(k.hu, k.hv) > 1.8)
    .map((q) => ({ ...q, d: Math.min(...points(c0).map(([x, z]) => Math.min(...points([q.k.x, q.k.z, Math.atan2(-q.k.uz, q.k.ux), q.k.hu * 2, q.k.hv * 2]).map(([u, v]) => Math.hypot(u - x, v - z))))) }))
    .filter((q) => q.d < 11 && inside(q.k.x, q.k.z))
    .sort((a, b) => a.d - b.d)[0]
  let shop = null
  if (shopLike) {
    shop = facing(shopLike.k, c0[0], c0[1])
    hide.add(shopLike.b.id)
  } else {
    // Behind the pumps if there is room.
    const [s, c] = [Math.sin(c0[2]), Math.cos(c0[2])]
    for (const [a, b, turn] of [[0, -(c0[4] / 2 + 6.5), 0], [c0[3] / 2 + 6.5, 0, -Math.PI / 2], [-(c0[3] / 2 + 6.5), 0, Math.PI / 2]]) {
      const t = [c0[0] + a * c + b * s, c0[1] - a * s + b * c, c0[2] + turn, 9, 5]
      if (!shop && clear(t, 2.4, true)) shop = t
    }
  }
  if (shop) how.shops++
  // The totem by the kerb of the street in front, at one end of the canopy, looking along it.
  const s0 = toStreet(c0[0], c0[1])
  const u = [Math.sin(s0.yaw), Math.cos(s0.yaw)]
  const l = Math.hypot(c0[0] - s0.x, c0[1] - s0.z) || 1
  const n = [(c0[0] - s0.x) / l, (c0[1] - s0.z) / l]
  let totem = null
  for (const back of [3, 2, 4.5, 6])
    for (const along of [1, -1, 0.6, -0.6, 1.5, -1.5, 0]) {
      if (totem) continue
      const off = Math.max(c0[3], c0[4]) / 2 + 1.5
      const p = [s0.x + n[0] * (s0.half + back) + u[0] * along * off, s0.z + n[1] * (s0.half + back) + u[1] * along * off]
      const r = [...p, s0.yaw, 1.6, 0.6]
      if (points(r, 0.4).every(([x, z]) => gap(x, z) > 1.1 && !walls.some((b) => !hide.has(b.id) && inRing(b.footprint, x, z)) && !canopies.some((k) => inRing(corners(k, 0.4), x, z)))) totem = [...p, s0.yaw]
    }
  if (totem) how.totem++
  // Pumps in rows along the canopy, where a car fits on both sides.
  const pumps = canopies.flatMap(([x, z, yaw, w, d], i) => {
    const ring = rects[i].ring ?? corners(canopies[i])
    const [along, a, b] = w >= d ? [yaw, w, d] : [yaw + Math.PI / 2, d, w]
    const [s, c] = [Math.sin(along), Math.cos(along)]
    const [rows, n] = [Math.max(1, Math.floor(b / 8)), Math.max(1, Math.floor(a / 7.5))]
    const spots = []
    for (let j = 0; j < rows; j++)
      for (let k = 0; k < n; k++) {
        const [p, q] = [((k + 0.5) / n - 0.5) * a, ((j + 0.5) / rows - 0.5) * b]
        const [u, v] = [x + p * c + q * s, z - p * s + q * c]
        if ([[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].every(([g, h]) => inRing(ring, u + g, v + h)) && !walls.some((o) => !hide.has(o.id) && inRing(o.footprint, u, v))) spots.push([u, v, along])
      }
    return spots.slice(0, 8)
  })
  how.pumps = (how.pumps ?? 0) + pumps.length
  const t = `${e.tags.brand ?? ''} ${e.tags.name ?? ''} ${e.tags.operator ?? ''}`
  const r = (v, i) => Math.round(v * (i === 2 ? 1000 : 10)) / (i === 2 ? 1000 : 10)
  out.push({ brand: BRANDS.find(([re]) => re.test(t))?.[1] ?? 'BLANCA', gas: e.tags['fuel:cng'] === 'yes', canopies: canopies.map((c, i) => (rects[i].ring ?? corners(c)).map((v) => r(v))), pumps: pumps.map((p) => p.map(r)), shop: shop && shop.map(r), totem: totem && totem.map(r), hide: [...hide] })
}
fs.writeFileSync(OUT, '[\n' + out.map((o) => JSON.stringify(o)).join(',\n') + '\n]\n')
console.log(out.length, how, out.reduce((c, o) => ({ ...c, [o.brand]: (c[o.brand] ?? 0) + 1 }), {}))
console.log('canopy over a street', out.filter((o) => o.canopies.some((c) => near(c[0], c[1]).flatMap((k) => k.roads).some((r) => STREETS.has(r.kind) && !r.heights && r.points.some((_, i) => i % 2 === 0 && inRing(c, r.points[i], r.points[i + 1]))))).length)
