import { it, expect } from 'vitest'
import { buildChunk } from './chunkBuild'
import { clearStreets } from './streetClearance'

const building={id:'lot',height:8,kind:'house',footprint:[-12,-12,12,-12,12,12,-12,12]}
const road={id:'street',kind:'primary' as const,width:8,points:[0,-20,0,20]}
it('splits footprints cut by a street and keeps roof, wall and collider clear',()=>{
  const parts=clearStreets([building],[road])
  expect(parts.length).toBe(2)
  const built=buildChunk({id:'0_0',cx:0,cz:0,roads:[],areas:[],trees:[],buildings:[building],overture:'test'},
    {chunkSize:250,exclusions:[],adjacentRoads:[road]})
  // Cornices may stand 30 cm out of the wall; balconies are left out where they would hang over the roadway.
  for(const [positions,clear] of [[built.collider.vertices,4.2],[built.facades.position,3.9],[built.decks.position,4.2]] as const){
    expect(positions.length).toBeGreaterThan(0)
    for(let i=0;i<positions.length;i+=3)expect(Math.abs(positions[i]!)).toBeGreaterThan(clear)
  }
})
it('keeps buildings near a diagonal when only the bounding boxes overlap',()=>{
  const lot={...building,footprint:[-9,5,-5,5,-5,9,-9,9]}
  expect(clearStreets([lot],[{...road,points:[-10,-10,10,10]}])).toHaveLength(1)
})
