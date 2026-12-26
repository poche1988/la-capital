import { chromium } from 'playwright'
const browser=await chromium.launch({channel:'chromium',args:['--enable-gpu']})
try {
 const page=await browser.newPage({viewport:{width:1024,height:576}})
 page.on('pageerror',e=>console.error(e.message))
 page.on('console',m=>{if(m.type()==='error') console.error(m.text().slice(0,220))})
 await page.goto('http://localhost:5180/?jugador=logo&hora=15&clima=despejado')
 await page.waitForFunction(()=>window.__lc?.playerRig?.body,null,{timeout:90000})
 await page.evaluate(()=>{
   const h=window.__lc
   const p={x:-2482,z:1184,y:1.1}
   h.playerRig.body.setTranslation(p,true)
   h.playerRig.body.setNextKinematicTranslation(p,true)
   Object.assign(h.cameraRig,{yaw:.6,pitch:.57,distance:36})
 })
 await page.waitForTimeout(18000)
 const sample=async()=>page.evaluate(async()=>{
   const {fleet}=window.__lc
   const source = performance.getEntriesByType('resource').find(e=>e.name.includes('/src/game/vehicle/yield.ts'))
   const {streetPeople}=await import(source.name)
   const cars=[...fleet.live.values()].filter(c=>c.role==='traffic')
   const overlaps=cars.filter(c=>streetPeople.some(p=>{
     const a=c.car.yaw,dx=p.x-c.x,dz=p.z-c.z
     return Math.abs(dx*Math.cos(a)-dz*Math.sin(a))<c.spec.collider.halfExtents[0] && Math.abs(dx*Math.sin(a)+dz*Math.cos(a))<c.spec.collider.halfExtents[2]
   }))
   return {cars:cars.length, moving:cars.filter(c=>c.car.speed>1).length,walkers:streetPeople.length,overlaps:overlaps.length}
 })
 for(let i=0;i<6;i++){
   const result=await sample()
   console.log(result)
   if(!result.cars || !result.walkers || result.overlaps) process.exitCode=1
   await page.waitForTimeout(1200)
 }
 await page.screenshot({path:'../worldgen/cache/park/'+process.argv[2]+'.png'})
 // Put a stationary test pedestrian in the perception buffer on a straight, unobstructed stretch.
 const brake=await page.evaluate(async()=>{
   const {fleet}=window.__lc
   const source=performance.getEntriesByType('resource').find(e=>e.name.includes('/src/game/vehicle/yield.ts'))
   const {streetPeople}=await import(source.name)
   const car=[...fleet.live.values()].find(c=>{
     if(c.role!=='traffic'||c.car.speed<5||c.reversing>0)return false
     const d=c.travelled%(2*c.path.length)
     const distance=Math.min(d,2*c.path.length-d)
     const i=c.path.cum.findIndex(k=>k>distance)
     const direction=d<c.path.length ? 1 : -1
     const yaw=Math.atan2(c.path.xs[i]-c.path.xs[i-1],c.path.zs[i]-c.path.zs[i-1])
     return Math.cos(yaw-c.car.yaw)*direction>.998 && c.path.cum.every(k=>(k-distance)*direction<0 || (k-distance)*direction>11)
   })
   if(!car)return null
   const speed=car.car.speed
   const point={x:car.x+Math.sin(car.car.yaw)*9,z:car.z+Math.cos(car.car.yaw)*9}
   let closest=Infinity
   // The crowd rewrites its buffer each frame. Include the probe in every read regardless of frame order.
   streetPeople[Symbol.iterator]=function*(){
     yield* Array.prototype.values.call(this)
     yield point
   }
   for(let frame=0;frame<180;frame++){
     await new Promise(requestAnimationFrame)
     closest=Math.min(closest, Math.hypot(point.x-car.x,point.z-car.z)-car.spec.collider.halfExtents[2])
     if(car.car.speed<.25) break
   }
   delete streetPeople[Symbol.iterator]
   const stopped=car.car.speed
   for(let frame=0;frame<40;frame++)await new Promise(requestAnimationFrame)
   return {speed,closest,stopped,resumed:car.car.speed}
 })
 console.log('brake',brake)
 if(!brake || brake.closest<.35 || brake.stopped>.5 || brake.resumed<1)process.exitCode=1
} finally {await browser.close()}
