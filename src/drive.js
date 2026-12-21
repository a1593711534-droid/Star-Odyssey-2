import {V,clamp,minus} from './system.js'

// Kilometres, seconds. Above 1 km/s the assisted drive couples to a fictional
// field. Its acceleration budget is fixed at the start of a speed change.
export const G0=.00980665
// Fictional continuous gravity trim. Guided flight and emergency station
// keeping have a separate power supply. Free flight uses neither.
export const TRIM=.8*G0
export function authority(speed,damaged=false){
 return (damaged?.55:1)*(speed<=1?G0:Math.max(G0,(speed-1)/(4+Math.log10(speed)*.46)))
}

// Newtonian point masses in the translating, non-rotating observation frame.
// Subtract acceleration of the frame, including its parent for orbiting markers.
export function gravity(sources,pos,ref){
 const a=V()
 for(const b of sources){
  const d=minus(b.p,pos)
  a.addScaledVector(d,b.gm/Math.max(b.r,d.length())**3)
  if(b!==ref&&(!ref.region||ref.id==='ice'||ref.id==='L4'||ref.id==='L5')){
   d.copy(b.p).sub(ref.p)
   a.addScaledVector(d,-b.gm/Math.max(b.r,d.length())**3)
  }
 }
 return a
}

// Resolve a bounded three-axis correction. Integrate a partial final burn and
// coast for the remainder of the step so even low-speed taps stop at the mark.
export function correct(v,desired,acc,dt){
 const dv=minus(desired,v)
 const burn=Math.min(dt,dv.length()/acc)
 dv.clampLength(0,acc*dt)
 const displacement=v.clone().multiplyScalar(dt).addScaledVector(dv,dt-burn*.5)
 v.add(dv)
 if(burn<dt)v.copy(desired)
 return displacement
}

// Fastest straight leg with constant acceleration, cruise cap and zero
// terminal speed. Split a tick exactly at the peak and brake boundaries.
export function profile(distance,speed,cap,a,dt=0){
 let used=0,ds=0,eta=0,v=speed
 const segment=(time,rate)=>{
  if(time<=0)return
  const t=clamp(dt-used,0,time)
  ds+=(v+rate*t*.5)*t
  v+=rate*t
  used+=t;eta+=time
 }
 const stop=speed*speed/(2*a)
 if(stop>=distance||!cap){
  segment(speed/a,-a)
  return {ds,v:Math.max(0,v),eta:cap&&stop-distance<.001?eta:Infinity,braking:true}
 }
 const peak=Math.min(cap,Math.sqrt(a*distance+speed*speed*.5))
 const up=Math.abs(peak-speed)/a
 const cruise=Math.max(0,(distance-(peak+speed)*up*.5-peak*peak/(2*a))/peak)
 segment(up,Math.sign(peak-speed)*a)
 segment(cruise,0)
 segment(peak/a,-a)
 return {ds,v:used<dt?0:Math.max(0,v),eta,braking:speed>peak||dt>up+cruise}
}

// Round off the final field-drive burn. A constant deceleration would still
// cross several km in the last video frame at 5 c. Join it to d=k*t^4,
// matching position, speed and acceleration at t=T. Low-speed flight keeps
// the exact 1 g profile. Replan on every tick for moving targets and detours.
export function approachProfile(d,speed,cap,a,dt=0){
 if(a<=G0||cap<=1)return profile(d,speed,cap,a,dt)
 const T=Math.min(4.2,3*cap/a),D=a*T*T/12
 if(d>D){
  const plan=profile(d-D/3,speed,cap,a,dt)
  plan.eta+=T*2/3
  return plan
 }
 const t=T*Math.pow(d/D,.25)
 const run=Math.max(0,t-dt),v=4*D/T*(run/T)**3
 const next=clamp(v,Math.max(0,speed-a*dt),Math.min(cap,speed+a*dt))
 // Once the curve is reachable, integrate its distance exactly. Keeping a
 // trapezoid here makes a per-tick error accumulate into a late full stop.
 const onCurve=next===v&&Math.abs(speed-4*D/T*(t/T)**3)<=a*dt*.5
 const ds=onCurve?d-D*(run/T)**4:(speed+next)*dt/2
 return {ds,v:next,eta:t,braking:next<=speed}
}
