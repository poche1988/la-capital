import { useEffect, useMemo, useState } from 'react'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { CanvasTexture, SRGBColorSpace } from 'three'
import { Instances } from '../world/Instances'
import { createRng } from '../world/rng'
import type { Box } from '../world/types'
import { flowerDate } from './flowerDate'

// Projected axis of way 511137517. The high end faces the colonnade.
const centre = [-2467.4, 1.82, 915.4] as const
const slope = .20
const yaw = 2.125
const hedges: Box[] = []
const hedgeRandom = createRng(511137517)
for (const side of [-1,1]) {
  for (let i=0;i<46;i++) {
    const z = i*.315-6.5
    const radius = .39+hedgeRandom()*.12
    hedges.push({position:[side*5.73,.2,z],scale:[radius,.38+hedgeRandom()*.1,.41],color:hedgeRandom()>.5?'#476622':'#52702d'})
  }
}
const getDate = () => flowerDate(new Date()).join('|')

function planting(date: string) {
  const random = createRng(717)
  const canvas = document.createElement('canvas')
  canvas.width=768
  canvas.height=1024
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='#526934'
  ctx.fillRect(0,0,768,1024)
  const rows=date.split('|')
  const flowers:Box[]=[]
  // Rasterise glyphs once a day. Each occupied sample becomes an instanced flower.
  const mask=document.createElement('canvas')
  mask.width=128
  mask.height=170
  const pen=mask.getContext('2d')!
  pen.textAlign='center'
  pen.textBaseline='middle'
  rows.forEach((line,i)=>{
    const width=[606,698,445,545][i]!
    ctx.fillStyle=i%2?'#70513a':'#71543e'
    ctx.fillRect((768-width)/2,64+217*i,width,199)
    pen.font='900 '+[21,26,33,24][i]+'px Arial'
    pen.fillText(line,64,(163+i*217)/6,width/6-5)
  })
  for(let i=0;i<115000;i++){
    ctx.fillStyle=random()<.5?'#d5cb7330':'#15290c40'
    ctx.fillRect(random()*768,random()*1024,1+random()*6,2+random()*4)
  }
  const data=pen.getImageData(0,0,128,170).data
  for(let z=0;z<170;z++)for(let x=0;x<128;x++){
    const border=(z>155 || (z>75 && Math.abs(x-64)>51)) && random()<.49
    if(!border && data[(z*128+x)*4+3]!<90)continue
    const r=.087+random()*.038
    flowers.push({position:[(x-64)*.094+random()*.025,.062+random()*.033,(z-85)*.094+random()*.025],
      scale:[r,r*.91,r], color:border && random()<.48?'#345c26':random()<.68?'#fffdf2':'#ede5c7'})
  }
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=8
  return {map,flowers}
}

export function FlowerCalendar(){
  const [date,setDate]=useState(getDate)
  useEffect(()=>{
    const refresh=()=>setDate(getDate())
    const id=window.setInterval(refresh,15000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(id);document.removeEventListener('visibilitychange',refresh)}
  },[])
  const bed=useMemo(()=>planting(date),[date])
  useEffect(()=>()=>bed.map.dispose(),[bed])
  return <group position={centre} rotation={[slope,yaw,0,'YXZ']}>
    <mesh position-y={-1.81} receiveShadow>
      <boxGeometry args={[12,3.61,16]}/>
      <meshStandardMaterial color="#435b2b"/>
    </mesh>
    <mesh rotation-x={-Math.PI/2} receiveShadow>
      <planeGeometry args={[12,16]}/>
      <meshStandardMaterial map={bed.map} roughness={1}/>
    </mesh>
    <Instances items={hedges} castShadow receiveShadow><icosahedronGeometry args={[1,1]}/><meshStandardMaterial roughness={.94}/></Instances>
    <Instances items={bed.flowers}><icosahedronGeometry args={[.56,0]}/><meshStandardMaterial roughness={.9}/></Instances>
    <RigidBody type="fixed" colliders={false}>
      <CuboidCollider args={[6,1.8,8]} position={[0,-1.81,0]}/>
    </RigidBody>
  </group>
}
