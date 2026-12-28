import { useLayoutEffect, useMemo, useRef } from 'react'
import { CanvasTexture, InstancedMesh, Matrix4, SRGBColorSpace, PlaneGeometry } from 'three'
import type { Atlas } from './useFlightAtlas'
import { aerial } from './flightRange'
import type { ChunkData } from './types'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'

function facade() {
  const canvas = document.createElement('canvas')
  canvas.width = 32
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#b6a999'
  ctx.fillRect(0,0,32,64)
  for (let y=2;y<64;y+=8) {
    ctx.fillStyle = '#545a5b'
    for (let x=2;x<32;x+=8) ctx.fillRect(x,y,5,4)
    ctx.fillStyle = '#dfd6c6'
    ctx.fillRect(0,y+4,32,1)
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

export function FlightCity({ atlas, chunks }: { atlas: Atlas; chunks: readonly ChunkData[] }) {
  const { x0, z0, width, depth, size, towers, map } = atlas
  const buildings = useRef<InstancedMesh>(null)
  const windows = useMemo(() => facade(), [])
  const terrain = useMemo(() => {
    const plane = new PlaneGeometry(width,depth,width/size*10,depth/size*10)
    return { plane, original: plane.index!.array.slice() }
  }, [width,depth,size])
  useDisposeOnUnmount(terrain, t => t.plane.dispose())
  useDisposeOnUnmount(windows, t => t.dispose())
  useLayoutEffect(() => {
    aerial.ready = true
    return () => { aerial.ready = false }
  }, [])
  useLayoutEffect(() => {
    const mesh = buildings.current!
    const near = new Set(chunks.map(c => c.cx*10000+c.cz))
    // Cut out the detailed tiles so the coarse relief cannot cover their streets.
    const index = terrain.plane.index!
    index.array.set(terrain.original)
    for (const {cx,cz} of chunks) {
      const col = cx - x0/size, row = cz - z0/size
      if (col<0 || row<0 || col>=width/size || row>=depth/size) continue
      for (let j=0;j<10;j++) {
        const start = ((row*10+j)*width/size+col)*60
        index.array.fill(0,start,start+60)
      }
    }
    index.needsUpdate = true
    const m = new Matrix4()
    mesh.count = 0
    for (let i=0;i<towers.length;i+=4) {
      const x=towers[i]!, z=towers[i+1]!, side=towers[i+2]!, h=towers[i+3]!
      if (near.has(Math.floor(x/size)*10000+Math.floor(z/size))) continue
      mesh.setMatrixAt(mesh.count++,m.makeScale(side,h+3,side).setPosition(x,(h-3)/2,z))
    }
    mesh.instanceMatrix.needsUpdate = true
  }, [chunks, towers, size, terrain, width, depth, x0, z0])
  return (
    <>
      <mesh position={[x0+width/2,-4,z0+depth/2]} rotation={[-Math.PI/2,0,0]} frustumCulled={false}>
        <planeGeometry args={[60000,60000,64,64]} />
        <meshLambertMaterial color="#616f47" />
      </mesh>
      <mesh geometry={terrain.plane} position={[x0+width/2,-.05,z0+depth/2]} rotation={[-Math.PI/2,0,0]} frustumCulled={false}>
        <meshLambertMaterial map={map} />
      </mesh>
      <instancedMesh ref={buildings} args={[undefined,undefined,towers.length/4]} frustumCulled={false}>
        <boxGeometry />
        <meshLambertMaterial map={windows} />
      </instancedMesh>
    </>
  )
}
