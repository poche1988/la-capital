type Point = { x: number; z: number }
export const streetPeople: Point[] = []

/** Signed clearance from the front bumper to the nearest person in the driving corridor. */
export function pedestrianGap(car: Point, yaw:number, width:number, length:number, groups: readonly (readonly Point[])[]) {
  const sin=Math.sin(yaw), cos=Math.cos(yaw)
  let gap=Infinity
  for(const people of groups) for(const p of people) {
    const x=p.x-car.x,z=p.z-car.z
    if(Math.abs(x)>30 || Math.abs(z)>30) continue
    const ahead=x*sin+z*cos
    if(ahead>0 && Math.abs(x*cos-z*sin)<width+.53) gap=Math.min(gap,ahead-length-.36)
  }
  return gap
}

/** Sweep the vehicle box against each pedestrian, including lateral movement during passes. */
export function blockedStep(car: Point, next:Point, yaw:number, width:number, length:number, groups: readonly (readonly Point[])[]) {
  const sin=Math.sin(yaw), cos=Math.cos(yaw)
  const dx=next.x-car.x,dz=next.z-car.z
  const u=dx*cos-dz*sin,v=dx*sin+dz*cos
  const w=width+.38,h=length+.38
  const radius=w+h+Math.abs(dx)+Math.abs(dz)
  for(const people of groups) for(const p of people) {
    const x=p.x-car.x,z=p.z-car.z
    if(Math.abs(x)>radius || Math.abs(z)>radius) continue
    const a=x*cos-z*sin,b=x*sin+z*cos
    if(Math.abs(a)<=w && Math.abs(b)<=h && a*u+b*v<=0) continue
    if(!u && Math.abs(a)>w || !v && Math.abs(b)>h) continue
    const x1=u ? (a-w)/u : -Infinity, x2=u ? (a+w)/u : Infinity
    const z1=v ? (b-h)/v : -Infinity, z2=v ? (b+h)/v : Infinity
    if(Math.max(0,Math.min(x1,x2),Math.min(z1,z2))<=Math.min(1,Math.max(x1,x2),Math.max(z1,z2))) return true
  }
  return false
}
