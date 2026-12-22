import {V,up,minus,clamp,deg,C} from './system.js'
import {axes,radius,altitude,targetHeight,surfaceNormal} from './environment.js'
import {authority} from './drive.js'
import {orbitHeight} from './landing.js'

export const wrapLon=l=>((l+180)%360+360)%360-180
export function coordinates(n){
 if(Math.hypot(n.x,n.z)<1e-7)return {lat:n.y>0?90:-90,lon:0}
 return {lat:Math.asin(clamp(n.y,-1,1))/deg,lon:wrapLon(Math.atan2(-n.z,n.x)/deg)}
}
export const underShip=(b,pos)=>minus(pos,b.p).normalize().applyQuaternion(b.rotation.clone().invert())
export function geoLabel({lat,lon}){
 if(Math.abs(lat)>89.99999)return lat>0?'北極':'南極'
 // Survey longitudes use 0–360°. Show the same label as the rotating
 // ground coordinates, including at the equator and the map seam.
 const y=Math.round(lat*10)/10,x=wrapLon(Math.round(lon*10)/10)
 return Math.abs(y).toFixed(1)+'°'+(y<0?'S':'N')+'  '+Math.abs(x).toFixed(1)+'°'+(x<0?'W':'E')
}
export function relativePoint(point,key){
 const {lat,lon}=point
 if(key==='north'||key==='south')return {lat:key==='north'?90:-90,lon}
 if(key==='opposite')return {lat:-lat,lon:wrapLon(lon+180)}
 if(key==='up'||key==='down')return {lat:clamp(lat+(key==='up'?30:-30),-90,90),lon}
 // A 30° arc heading east/west still moves away from the pole. Use
 // the prime meridian as the reference heading at exactly ±90°.
 const east=V(-Math.sin(lon*deg),0,-Math.cos(lon*deg))
 return coordinates(surfaceNormal(point).multiplyScalar(Math.cos(30*deg)).addScaledVector(east,key==='east'?.5:-.5))
}
export function mapPoint(x,y){
 return {lat:90-180*clamp(y),lon:360*clamp(x)-180}
}

// In the rotating body frame the nominal flight consists of radial legs
// and great-circle arcs. The radius used on each arc bounds ALL latitudes.
function safeRadius(b){
 const shape=axes(b).multiplyScalar(b.r)
 const relief=b.dem?({Earth:6.4,Moon:11,Mars:28}[b.id]||0):0
 const rock=!b.map&&!b.shape&&b.r<230?1.72*b.r:0
 return Math.max(shape.x,shape.y,shape.z,b.r+relief,rock)+.22
}
const normalHeight=(b,n)=>radius(b,n.clone().applyQuaternion(b.rotation))
export function localPlan(b,pos,point,level='keep',drive='field',damaged=false){
 const slow=drive!=='field'
 const from=underShip(b,pos),to=surfaceNormal(point)
 const start=pos.distanceTo(b.p),ground=normalHeight(b,to),safe=safeRadius(b)
 const fixed=level==='overhead'||level==='surface'
 if(fixed&&!orbitHeight(b))return null
 const requested=fixed?orbitHeight(b):level==='wide'?Math.max(targetHeight(b,'wide'),2.25*b.r):
  level==='near'?targetHeight(b,'near'):typeof level==='number'?level:altitude(b,pos)
 let h=targetHeight(b,requested)
 const ring=b.rings
 // A station whose hull would touch the ring plane is moved just inside
 // the inner edge. The reservation exceeds the ship's 150 m half-length.
 const belt=r=>ring&&r>=ring[0]-.35&&r<=ring[1]+.35
 if(belt(ground+h)&&Math.abs(to.y*(ground+h))<.35)h=ring[0]-.5-ground
 const end=ground+h
 let cruise=Math.max(safe,Math.min(start,end))
 // Depart the atmosphere before crossing to the selected meridian.
 // Avoid a climb to the global terrain ceiling on purely vertical legs.
 if(fixed||orbitHeight(b)&&h>=orbitHeight(b))cruise=Math.max(cruise,end)
 if(!ring&&from.distanceTo(to)<1e-10)cruise=start
 // Stay on the same side of an annulus where possible. If a change of
 // radius must cross it, make that radial burn well above/below the plane.
 if(belt(cruise))cruise=ring[0]-.5
 let current=from.clone(),r=start
 const legs=[]
 function add(next,dest,axis,angle=0){
  const distance=axis?r*angle:Math.abs(dest-r)
  if(distance>.000001)legs.push({n:current,r,axis,angle,dr:dest-r,distance})
  current=next;r=dest
 }
 function arc(next){
  const axis=V().crossVectors(current,next)
  const angle=current.angleTo(next)
  if(axis.lengthSq()<1e-16)axis.crossVectors(current,Math.abs(current.y)<.95?up:V(1,0,0))
  add(next,r,axis.normalize(),angle)
 }
 const climb=dest=>add(current,dest,null)
 const elevated=n=>n.clone().addScaledVector(up,n.y<0?-.15:.15).normalize()
 function needsTurn(n,a,c){
  return ring&&Math.max(a,c)>=ring[0]-.35&&Math.min(a,c)<=ring[1]+.35&&
   Math.abs(n.y)*ring[0]<.36&&Math.abs(a-c)>.000001
 }
 if(needsTurn(from,start,cruise)){
  if(belt(start)&&Math.abs(start*from.y)<.2)return null
  if(start<safe)climb(safe)
  arc(elevated(from))
 }
 climb(cruise)
 if(needsTurn(to,cruise,end)){
  const bridge=Math.max(safe,end)
  arc(elevated(to))
  climb(bridge)
 }
 arc(to)
 climb(end)
 // Quintic easing has peak derivative 1.875 and second derivative < 5.78.
 // Include centripetal acceleration v²/r on arcs and reserve half the
 // budget for a controlled stop. Gravity is trimmed by the assisted drive.
 const distance=legs.reduce((s,l)=>s+l.distance,0)
 const cap=slow?1:clamp(distance*1.65,2,5*C)
 const accel=authority(cap,damaged)
 let duration=0,peak=0,playback=0
 for(const leg of legs){
  const k=5.78+1.875**2*leg.angle
  leg.duration=Math.max(1.2,leg.angle*3.9,1.875*leg.distance/cap,Math.sqrt(2*leg.distance*k/accel))
  leg.peak=leg.distance*1.875/leg.duration
  // Compress the clock only. The trajectory, speed and acceleration at
  // any given simulated second are identical to the real-time 1 g run.
  const screenSeconds=Math.max(1.8,leg.angle*4.4,11*leg.distance/distance)
  leg.scale=drive==='timelapse'?clamp(leg.duration/screenSeconds,1,3600):1
  playback+=leg.duration/leg.scale
  peak=Math.max(peak,leg.peak)
  duration+=leg.duration
 }
 return {legs,from,to,h,point,drive,descend:level==='surface',slow,distance,duration,playback,peak,accel,adjusted:Math.abs(requested-h)>.001}
}

// Parallel transport the horizontal heading through the poles. There is no
// unique "east" at 90 degrees and no need to steer the bow at the ground.
export function localMotion(plan,initialUp){
 let index=0,t=0,elapsed=0,stopping=null
 const north=initialUp.clone().projectOnPlane(plan.from)
 if(north.lengthSq()<1e-6)north.copy(Math.abs(plan.from.y)<.95?up:V(1,0,0)).projectOnPlane(plan.from)
 north.normalize()
 function stop(){
  const leg=plan.legs[index]
  if(stopping||!leg)return
  const u=t/leg.duration,speed=leg.distance*30*u*u*(1-u)**2/leg.duration
  stopping={age:0,duration:Math.max(.12,Math.min(2*leg.peak,4*speed)/plan.accel)}
 }
 function step(dt){
  const l=plan.legs[index]
  if(!l)return {done:true}
  let rate=1
  if(stopping){
   const prev=1-stopping.age/stopping.duration
   dt=Math.min(dt,stopping.duration-stopping.age)
   stopping.age+=dt
   rate=clamp(1-stopping.age/stopping.duration)
   dt*=(prev+rate)/2
  }
  t=Math.min(l.duration,t+dt)
  const u=t/l.duration,s=u**3*(10+u*(-15+6*u)),v=l.distance*30*u*u*(1-u)**2/l.duration*rate
  const n=l.n.clone(),sky=north.clone()
  if(l.axis){
   n.applyAxisAngle(l.axis,s*l.angle)
   sky.applyAxisAngle(l.axis,s*l.angle)
  }
  const dir=l.axis?V().crossVectors(l.axis,n):n.clone().multiplyScalar(Math.sign(l.dr))
  const p=n.clone().multiplyScalar(l.r+l.dr*s)
  const phase=stopping?'沿航線煞停':l.axis?'繞行天體':l.dr>0?'提升高度':'下降至觀測點'
  const reached=t>=l.duration-1e-8
  if(reached){north.copy(sky);elapsed+=l.duration;t=0;index++}
  return {p,sky,dir,v,phase,done:index>=plan.legs.length,
   cancelled:!!stopping&&(rate<=1e-9||reached)}
 }
 return {step,stop,sky:north.clone(),
  get scale(){return plan.legs[index]?.scale||1},
  get left(){return stopping?stopping.duration-stopping.age:(plan.legs[index]?.duration||0)-t},
  get wait(){
   if(stopping)return this.left/this.scale
   return plan.legs.slice(index+1).reduce((s,l)=>s+l.duration/l.scale,this.left/this.scale)
  },
  get eta(){return stopping?stopping.duration-stopping.age:plan.duration-elapsed-t}}
}
