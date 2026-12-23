import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = name => readFileSync(new URL('../../client/public/park/' + name, import.meta.url))
const layout = JSON.parse(read('layout.json'))

function covers(layer, x, z) {
  for (let i = 0; i < layer.length; i += 6) {
    const [a,b,c,d,e,f] = layer.slice(i,i+6)
    const side = (u,v,w,h) => (w-u)*(z-v)-(h-v)*(x-u)
    const area = (c-a)*(f-b)-(d-b)*(e-a)
    if (area && [side(a,b,c,d),side(c,d,e,f),side(e,f,a,b)].every(s=>s*area>=0)) return true
  }
  return false
}

test('the fountain and all boats sit in water with no lawn underneath', () => {
  const { water, grass } = layout.layers
  for (const items of [layout.models.Jets,layout.models.Boat]) {
    assert.ok(items.length)
    for (let i=0;i<items.length;i+=4) {
      assert.ok(covers(water,items[i],items[i+1]))
      assert.ok(!covers(grass,items[i],items[i+1]))
    }
  }
  assert.ok(!covers(water,-2594,1019))
})

test('the game pack includes the named models used by the layout and the animated skeleton',()=>{
  function glb(name) {
    const file=read(name+'.glb')
    const doc=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)).toString())
    assert.ok(doc.extensionsUsed.includes('EXT_meshopt_compression'))
    return doc
  }
  const names=glb('park').nodes.map(node=>node.name)
  for (const key of Object.keys(layout.models)) {
    if (!['Lamp','Hedge'].includes(key)) assert.ok(names.includes(key),key)
  }
  assert.ok(names.includes('Stand186905810'))
  const person=glb('walker')
  assert.equal(person.skins.length,1)
  assert.deepEqual(person.animations.map(a=>a.name).sort(),['Idle_Loop','Jog_Fwd_Loop','Jump_Loop','Sprint_Loop','Walk_Loop'])
})

test('distant pedestrians share eight distinct textured steps with consistent height',()=>{
  const file=read('stride.glb')
  const doc=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)).toString())
  assert.equal(doc.nodes.length,8)
  const reach=new Set()
  for(let i=0;i<8;i++){
    const obj=doc.nodes.find(n=>n.name==='Stride'+i)
    const draw=doc.meshes[obj.mesh].primitives[0]
    const box=doc.accessors[draw.attributes.POSITION]
    assert.ok(box.max[1]>1.7 && box.max[1]<1.9)
    assert.ok(Math.abs(box.min[1])<.05)
    assert.ok(draw.attributes.TEXCOORD_0!==undefined)
    assert.ok(doc.accessors[draw.indices].count/3<4500)
    reach.add(box.max[2])
  }
  assert.equal(reach.size,8)
})
