import { useRapier, type RapierCollider } from '@react-three/rapier'
import { useLayoutEffect } from 'react'
import { playerRig } from '../player/rig'

export type Post = [x:number,z:number,radius:number,height:number]

/** Parentless fixed colliders. Retain handles across updates and release on chunk eviction. */
export function StreetSolids({ posts }: { posts: Post[] }) {
  const {world,rapier}=useRapier()
  useLayoutEffect(()=>{
    const active=new Map<Post,RapierCollider>()
    let lastX=Infinity,lastZ=Infinity
    const refresh=()=>{
      const {x,z}=playerRig.position
      if(Math.hypot(lastX-x,lastZ-z)<10)return
      lastX=x
      lastZ=z
      for(const post of posts){
        const [px,pz,r,h]=post
        const distance=(px-x)**2+(pz-z)**2
        const existing=active.get(post)
        if(existing && distance>260**2){
          world.removeCollider(existing,false)
          active.delete(post)
        } else if(!existing && distance<240**2){
          active.set(post,world.createCollider(rapier.ColliderDesc.cylinder(h/2,r).setTranslation(px,h/2,pz)))
        }
      }
    }
    refresh()
    const id=window.setInterval(refresh,200)
    return ()=>{
      window.clearInterval(id)
      for(const collider of active.values())world.removeCollider(collider,false)
    }
  },[world,rapier,posts])
  return null
}
