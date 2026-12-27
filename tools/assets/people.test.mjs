import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { test } from 'node:test'

const file = (path) => new URL('../../client/public/' + path, import.meta.url)
const read = (path) => {
  const data = readFileSync(file(path))
  return JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)))
}
/** Material name -> primitive of every mesh in the file. */
const parts = (gltf) => Object.fromEntries(gltf.meshes.flatMap((m) => m.primitives.map((p) => [gltf.materials[p.material].name, p])))
const triangles = (gltf) => gltf.meshes.flatMap((m) => m.primitives).reduce((n, p) => n + gltf.accessors[p.indices].count / 3, 0)
const skeleton = new Set(read('park/walker.glb').nodes.map((n) => n.name).filter((n) => n?.startsWith('DEF-')))

for (const name of ['logo', 'chori', 'thug', 'cop', 'chorro']) {
  test(`${name} is skinned to the bones of the shared clips and stays light`, () => {
    const gltf = read(`people/${name}.glb`)
    assert.equal(gltf.skins.length, 1)
    const bones = new Set(gltf.nodes.map((n) => n.name))
    for (const bone of ['DEF-hips', 'DEF-spine.002', 'DEF-spine.003', 'DEF-hand.R', 'DEF-f_middle.01.R']) assert.ok(bones.has(bone) && skeleton.has(bone), bone)
    const found = parts(gltf)
    for (const part of ['Skin', 'Shirt', 'Legs', 'Shoes', 'Eyes', 'Brows']) assert.ok(found[part]?.attributes.JOINTS_0 !== undefined, part)
    // Heroes can take the shirt off; the rest cannot.
    const extra = name !== 'logo' && name !== 'chori'
    assert.equal('Torso' in found, !extra)
    if (name === 'chorro' || name === 'cop') assert.ok(found.Cap, 'always with a cap')
    assert.ok(triangles(gltf) < (extra ? 12000 : 34000), String(triangles(gltf)))
    assert.ok(statSync(file(`people/${name}.glb`)).size < 1.3e6)
  })
}

test('every playable character has both portraits', () => {
  for (const name of ['logo', 'chori']) for (const tag of ['', '-bare']) assert.ok(statSync(file(`people/${name}${tag}.webp`)).size > 5000)
})

test('the 4x4 keeps its vertices in the car frame, with the wheel centred on its axle', () => {
  const gltf = read('models/offroad.glb')
  const found = parts(gltf)
  assert.deepEqual(Object.keys(found).sort(), ['DoorTrim', 'Doors', 'Front', 'Glass', 'Paint', 'Rear', 'TopGlass', 'Trim', 'Wheel'])
  for (const node of gltf.nodes) assert.ok(!node.matrix && !node.translation && !node.rotation && !node.scale)
  const box = (part) => gltf.accessors[found[part].attributes.POSITION]
  assert.ok(box('Paint').min[1] > 0.4 && box('Paint').max[2] > 1.9 && box('Paint').min[2] < -2)
  for (const axis of [1, 2]) assert.ok(Math.abs(box('Wheel').max[axis] - 0.44) < 0.02 && Math.abs(box('Wheel').min[axis] + 0.44) < 0.02)
})

test('both guns point along +z', () => {
  for (const name of ['revolver', 'pistol']) {
    const gltf = read(`models/${name}.glb`)
    assert.deepEqual(Object.keys(parts(gltf)), ['Gun'])
    assert.ok(gltf.meshes[0].primitives[0].attributes.COLOR_0 !== undefined)
  }
})

test('every car has all its parts, measures what its specification says and stays light', () => {
  const gltf = read('models/cars.glb')
  const specs = JSON.parse(readFileSync(file('../src/game/vehicle/carSpecs.json'), 'utf8'))
  const cars = {}
  for (const node of gltf.nodes) {
    if (node.mesh === undefined) continue
    const [p] = gltf.meshes[node.mesh].primitives
    const [car, part] = gltf.materials[p.material].name.split('.')
    const box = gltf.accessors[p.attributes.POSITION]
    const at = (v) => v.map((n, i) => n * (node.scale?.[i] ?? 1) + (node.translation?.[i] ?? 0))
    cars[car] = { ...cars[car], [part]: { min: at(box.min), max: at(box.max), triangles: gltf.accessors[p.indices].count / 3, colour: 'COLOR_0' in p.attributes } }
  }
  assert.deepEqual(Object.keys(cars).sort(), Object.keys(specs).sort())
  assert.ok(Object.keys(cars).length >= 21)
  for (const [name, car] of Object.entries(cars)) {
    const { size, wheelRadius } = specs[name]
    assert.deepEqual(Object.keys(car).sort(), ['Cabin', 'DoorGlass', 'DoorPaint', 'DoorTrim', 'Front', 'Glass', 'Paint', 'Rear', 'Trim', 'Wheel'], name)
    assert.ok(Math.abs(car.Paint.max[2] - size[2]) < 0.06 && Math.abs(car.Paint.min[2] + size[2]) < 0.06, name + ' length')
    assert.ok(Math.abs(Math.max(car.Paint.max[1], car.Trim.max[1]) - 2 * size[1]) < 0.35, name + ' height')
    assert.ok(Math.abs(car.Wheel.max[1] - wheelRadius) < 0.01 && Math.abs(car.Wheel.min[1] + wheelRadius) < 0.01, name + ' wheel')
    assert.ok(car.Trim.colour && car.DoorTrim.colour && car.Wheel.colour && car.Cabin.colour, name + ' colours')
    // The cabin is only drawn from close by.
    const { Cabin, ...shell } = car
    assert.ok(Object.values(shell).reduce((n, p) => n + p.triangles, 0) < 18000, name)
    assert.ok(Cabin.triangles > 2500 && Cabin.triangles < 8000, `${name} cabin ${Cabin.triangles}`)
  }
  assert.ok(statSync(file('models/cars.glb')).size < 3.2e6)
})

test('every motorbike has all its parts and stays light', () => {
  const gltf = read('models/motos.glb')
  const specs = JSON.parse(readFileSync(file('../src/game/vehicle/motoSpecs.json'), 'utf8'))
  const bikes = {}
  for (const node of gltf.nodes) {
    if (node.mesh === undefined) continue
    const [p] = gltf.meshes[node.mesh].primitives
    const [bike, part] = gltf.materials[p.material].name.split('.')
    bikes[bike] = { ...bikes[bike], [part]: gltf.accessors[p.indices].count / 3 }
  }
  assert.deepEqual(Object.keys(bikes).sort(), Object.keys(specs).sort())
  for (const [name, parts] of Object.entries(bikes)) {
    assert.deepEqual(Object.keys(parts).sort(), ['ForkPaint', 'ForkTrim', 'Front', 'Paint', 'Rear', 'Trim', 'Wheel'], name)
    assert.ok(Object.values(parts).reduce((n, t) => n + t, 0) < 16000, name)
  }
  assert.ok(statSync(file('models/motos.glb')).size < 3e5)
})
