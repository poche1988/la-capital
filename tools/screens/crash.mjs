import { chromium } from 'playwright'
const browser=await chromium.launch({channel:'chromium',args:['--enable-gpu']})
try {
 const page=await browser.newPage({viewport:{width:1024,height:576}})
 page.on('pageerror',e=>{console.error(e.message);process.exitCode=1})
 page.on('console',m=>{if(m.type()==='error') console.error(m.text().slice(0,400))})
 await page.goto('http://localhost:5180/?jugador=logo&hora=15&clima=despejado')
 await page.waitForFunction(()=>window.__lc?.playerRig?.body,null,{timeout:90000})
 await page.addStyleTag({content:'.hud,.minimap{visibility:hidden!important}'})
 await page.evaluate(()=>{
   const h=window.__lc
   const p={x:-2630,z:900,y:1.1}
   h.playerRig.body.setTranslation(p,true)
   h.playerRig.body.setNextKinematicTranslation(p,true)
   Object.assign(h.cameraRig,{yaw:-2.41,pitch:.27,distance:14})
 })
 await page.waitForTimeout(9500)
 const capture=name=>page.screenshot({path:'../worldgen/cache/park/'+process.argv[2]+name+'.png'})
 await capture('-lake')
 const walk=await page.evaluate(async()=>{
   const h=window.__lc
   const reset=(x,z)=>{const p={x,z,y:1};h.playerRig.body.setTranslation(p,true);h.playerRig.body.setNextKinematicTranslation(p,true)}
   reset(-2628.5,899.43)
   h.cameraRig.yaw=-Math.PI/2
   h.input.keys.add('KeyW')
   for(let i=0;i<64;i++)await new Promise(requestAnimationFrame)
   h.input.keys.delete('KeyW')
   const end=h.playerRig.body.translation()
   reset(-2630,900)
   return end
 })
 console.log('walk',walk)
 if(walk.x < -2627.4 || walk.x > -2626.85)process.exitCode=1
 const id=await page.evaluate(async()=>{
   const source=performance.getEntriesByType('resource').find(e=>e.name.includes('/src/game/vehicle/fleet.ts'))
   const {useFleet}=await import(source.name)
   Object.assign(window.__lc.cameraRig,{yaw:-1.58,pitch:.36,distance:7.6})
   return useFleet.getState().add({role:'traffic',kind:'gol',paint:'#bc4535',yaw:0,x:-2626.51,z:890,route:{points:[-2626.51,867,-2626.51,925],start:23,lane:0,speed:19}})
 })
 await page.waitForFunction(id=>window.__lc.fleet.live.has(id),id)
 await page.evaluate(id=>{window.__lc.fleet.live.get(id).car.speed=19},id)
 await page.waitForTimeout(2300)
 const result=await page.evaluate(id=>{
   const c=window.__lc.fleet.live.get(id)
   return {x:c.x,z:c.z,damage:c.damage,speed:c.car.speed}
 },id)
 console.log(JSON.stringify(result))
 await capture('-crash')
 if(result.damage.severity<.32 || result.damage.dents.length!==1 || result.z>897.4)process.exitCode=1
 const crash=await page.evaluate(async id=>{
   const source=performance.getEntriesByType('resource').find(e=>e.name.includes('/src/game/vehicle/fleet.ts'))
   const {useFleet}=await import(source.name)
   const {add,remove}=useFleet.getState()
   remove(id)
   const {fleet}=window.__lc
   const a=add({role:'parked',kind:'hilux',paint:'#b3b8bb',yaw:Math.PI/2,x:-2627,z:896})
   const b=add({role:'traffic',kind:'gol',paint:'#434f94',yaw:0,x:-2627,z:889,route:{points:[-2627,860,-2627,915],start:29,lane:0,speed:20}})
   for(let i=0;i<80 && !fleet.live.has(b);i++)await new Promise(requestAnimationFrame)
   const driver=fleet.live.get(b)
   driver.car.speed=22
   for(let i=0;i<65;i++)await new Promise(requestAnimationFrame)
   return {front:driver.damage.severity,side:fleet.live.get(a).damage.severity,z:driver.z}
 },id)
 console.log('two cars',crash)
 if(!crash.front || !crash.side)process.exitCode=1
 await capture('-pair')
 const column=await page.evaluate(async()=>{
   const h=window.__lc
   const p={x:-2476,z:949.54,y:1}
   h.playerRig.body.setTranslation(p,true)
   h.playerRig.body.setNextKinematicTranslation(p,true)
   Object.assign(h.cameraRig,{yaw:-Math.PI/2,pitch:.08,distance:5})
   await new Promise(r=>setTimeout(r,4500))
   h.input.keys.add('KeyW')
   for(let i=0;i<70;i++)await new Promise(requestAnimationFrame)
   h.input.keys.delete('KeyW')
   return h.playerRig.body.translation()
 })
 console.log('column',column)
 if(column.x < -2475 || column.x > -2474.05)process.exitCode=1
 await capture('-columns')
} finally {await browser.close()}
