import {Quaternion,Matrix4} from 'three'
import {V,C,AU,deg,up,clamp,smooth,minus} from './system.js'
export const gears=[0,500/3600,1,10,100,1000,.01*C,.1*C,.5*C,C,2*C,3*C,4*C,5*C]
export function throttle(g){
 let n=Math.floor(g),p=g-n
 return p?gears[n]+p*(gears[n+1]-gears[n]):gears[n]
}
export function look(v,y=up){
 return new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(V(),v,y))
}
const back=V(0,0,1),right=V(1,0,0)
function overlook(b){
 let pole=b.axis,sun=b.p.clone().negate().normalize()
 if(!sun.lengthSq())sun=back.clone()
 let cross=V().crossVectors(pole,sun).normalize()
 let v=sun.clone().multiplyScalar(.56).addScaledVector(cross,.82).addScaledVector(pole,b.rings?.59:-.16).normalize()
 if(b.rings&&Math.abs(v.dot(pole))<.24)v.addScaledVector(pole,.52).normalize()
 return v.multiplyScalar(Math.max(.09,b.r*(b.rings?4.6:2.76)))
}
function standOff(b,pos){
 if(b.region)return V()
 let v=overlook(b)
 if(pos.distanceTo(b.p)<v.length()*1.18){
  v=minus(pos,b.p).normalize().applyAxisAngle(b.axis,.48).multiplyScalar(Math.max(.075,b.r*(b.rings?3.6:1.92)))
 }
 return v
}
// Closest hazards first, with a lateral waypoint outside the limb.
// Every sub-step is swept, even when an entire moon fits between frames.
function intersect(origin,dir,len,b,r){
 let dx=b.p.x-origin.x,dy=b.p.y-origin.y,dz=b.p.z-origin.z
 let t=dx*dir.x+dy*dir.y+dz*dir.z
 if(t<=0||t>len+r)return Infinity
 let h=(dx-dir.x*t)**2+(dy-dir.y*t)**2+(dz-dir.z*t)**2
 if(h>=r*r)return Infinity
 let entry=t-Math.sqrt(r*r-h)
 return entry>len?Infinity:Math.max(0,entry)
}
export function flight(sys,event=()=>{}){
 let target=sys.lookup.Earth
 let pos=overlook(target).add(target.p)
 let att=look(minus(target.p,pos)),mode='manual',ref=target,goal=V(),elapsed=0
 let trip=0,travel=0,overdrive=0,shock=0,bank=0,hull=100,vel=0,gear=0,cap=13
 let phase='',stop=null,detour=null,cooldown=0,impact=V(),stage=0,total=0
 let time=Date.now(),frame=0,routeProgress=0,stopped=false
 function compose(v){
  att.copy(look(v)).multiply(new Quaternion().setFromAxisAngle(up,.308)).multiply(new Quaternion().setFromAxisAngle(right,-.095))
 }
 compose(minus(target.p,pos))
 function manual(){
  mode='manual';phase='';gear=0;stop=null;detour=null;overdrive=0;stage=0
 }
 function set(n){
  if(!hull)return
  if(mode=='warp')brake()
  if(mode=='auto'){
   cap=clamp(n,0,13)
   if(!cap)brake()
  }else{
   gear=clamp(n,0,13)
   let to=throttle(gear)
   stop={start:vel,to,age:0,dt:clamp(.48+Math.log10(1+Math.abs(vel-to))*.57,.55,4.5)}
   if(Math.abs(vel-to)>.01)event('engine',to>vel)
  }
 }
 function brake(){
  if(!ref)ref=target
  if(mode=='warp')vel=Math.min(vel,C*.03)
  manual()
  stop={start:vel,to:0,age:0,dt:.36}
  event('brake')
 }
 function select(b){
  if(mode!='manual')brake()
  target=b
 }
 function start(kind){
  if(!hull)return
  if(mode==kind){brake();return}
  if(kind=='auto'&&!cap)cap=13
  if(target.region&&pos.distanceTo(target.p)<.1){event('arrive',target);return}
  mode=kind;ref=null;elapsed=travel=vel=gear=routeProgress=overdrive=stage=0
  impact.set(0,0,0);stop=null;detour=null;goal=standOff(target,pos)
  trip=pos.distanceTo(target.p.clone().add(goal))
  total=kind=='warp'?5.4+clamp(Math.log10(trip/1e7),0,3)*.6:0
  phase=kind=='warp'?'曲率場充能':'航向校準'
  event(kind,target)
 }
 function rotate(dx,dy,roll=0){
  if(mode!='manual'||!hull)return
  att.multiply(new Quaternion().setFromAxisAngle(up,-dx)).multiply(new Quaternion().setFromAxisAngle(right,dy)).multiply(new Quaternion().setFromAxisAngle(back,roll)).normalize()
  bank=clamp(bank-dx*.8,-.34,.34)
 }
 function steer(end){
  if(detour&&pos.distanceTo(detour)<.001)detour=null
  let to=detour||end,dir=minus(to,pos),len=dir.length()
  dir.normalize()
  let first=len,ob=null,margin=0
  for(let b of sys.bodies){
   if(!b.r)continue
   let r=Math.min((b.rings&&target.id!='cassini'&&target.parent!==b?b.rings[1]*1.06:b.r*1.18+.019),pos.distanceTo(b.p)*.99999,to.distanceTo(b.p)*.99999)
   let hit=intersect(pos,dir,len,b,r)
   if(hit<first){first=hit;ob=b;margin=r}
  }
  if(ob){
   let side=minus(pos,ob.p)
   side.addScaledVector(dir,-side.dot(dir))
   if(side.length()<margin*.02)side.crossVectors(dir,Math.abs(dir.y)<.95?up:right)
   side.normalize()
   let from=minus(pos,ob.p)
   if(from.length()<margin*2.25)side.addScaledVector(from.normalize(),1.55).normalize()
   detour=ob.p.clone().addScaledVector(side,Math.max(ob.r*1.55+.03,margin*1.68))
   to=detour
  }
  return to
 }
 function advance(dir,len,auto){
  let first=len,ob=null
  for(let b of sys.bodies){
   if(!b.r)continue
   let hit=intersect(pos,dir,len,b,b.r+.012)
   if(hit<first){ob=b;first=hit}
  }
  pos.addScaledVector(dir,first)
  travel+=first
  if(!ob)return
  let normal=minus(pos,ob.p).normalize()
  pos.copy(ob.p).addScaledVector(normal,ob.r*1.021+.02)
  if(auto){
   detour=ob.p.clone().addScaledVector(normal,ob.r*1.75+.15)
   return
  }
  let vn=dir.dot(normal)
  impact.copy(dir).addScaledVector(normal,-1.5*vn).multiplyScalar(Math.min(vel*.68,ob.r*.18+2))
  ref=ob;vel=gear=0;stop=null
  if(cooldown<=0){
   shock=1;cooldown=.6
   hull=Math.max(0,hull-Math.ceil(10+Math.min(27,4*Math.log10(1+len*100))*Math.abs(vn)))
   event('hit',ob)
  }
 }
 function done(){
  let v=minus(target.p,pos)
  ref=target;manual();vel=0;stage=0;routeProgress=1
  if(v.length()>.01)compose(v)
  event('arrive',target)
 }
 function step(dt){
  shock*=Math.exp(-dt*3.8);cooldown-=dt;bank*=Math.exp(-dt*3)
  if(!hull)return
  if(mode=='manual'){
   if(stop){
    stop.age+=dt
    vel=stop.start+(stop.to-stop.start)*smooth(stop.age/stop.dt)
    if(stop.age>=stop.dt){vel=stop.to;stop=null}
   }
   if(impact.lengthSq()>.000001){
    pos.addScaledVector(impact,dt)
    impact.multiplyScalar(Math.exp(-dt*1.5))
   }
   if(vel>0)advance(V(0,0,-1).applyQuaternion(att),vel*dt,false)
   return
  }
  let warp=mode=='warp',charge=warp?1.85:1.2
  elapsed+=dt
  let end=target.p.clone().add(goal),remaining=pos.distanceTo(end)
  if(remaining<.0005){done();return}
  let to=steer(end),dir=minus(to,pos),leg=dir.length()
  dir.normalize()
  let cameraDir=dir.clone()
  if(remaining<Math.max(.1,goal.length()*1.4)&&!detour&&!target.region)cameraDir.lerp(minus(target.p,pos).normalize(),1-clamp(remaining/(goal.length()*1.4)))
  let rotation=look(cameraDir.normalize())
  let settle=1-smooth(remaining/Math.max(.1,goal.length()*.8))
  if(!target.region&&settle>0)rotation=look(minus(target.p,pos)).multiply(new Quaternion().setFromAxisAngle(up,.308*settle)).multiply(new Quaternion().setFromAxisAngle(right,-.095*settle))
  att.slerp(rotation,1-Math.exp(-dt*4))
  if(elapsed<charge){stage=elapsed/charge;overdrive=warp?stage*.22:0;return}
  let ds=0,t=elapsed-charge
  if(warp){
   let x=clamp(t/total)
   let progress=x**7/(x**7+(1-x)**7)
   overdrive=(.22+.78*smooth(x*4))*(1-smooth((x-.54)*2.2))
   phase=detour?'曲線避障':x<.32?'進入曲率場':x<.57?'星際穿梭':'退出曲率場'
   // Integrate the remaining segment. A detour never teleports the ship across a solid body.
   ds=remaining*clamp((progress-routeProgress)/Math.max(1e-15,1-routeProgress))
   if(x>.998)ds=remaining
   routeProgress=progress
   vel=ds/dt
  }else{
   let vmax=throttle(cap)
   let cruise=Math.min(vmax,Math.max(.01,trip*.52))
   let limit=Math.min(cruise,Math.max(remaining*1.8,.002),Math.max(leg*2.6,.02))
   let desired=limit*smooth(t/2.4)
   if(vel>desired&&vel>vmax)vel=Math.max(desired,vel*Math.exp(-dt*3))
   else vel=desired
   ds=dt*vel
   phase=detour?'自動避障':limit<cruise?'進場減速':t<2.4?'推進器加速':'自動巡航'
   routeProgress=clamp(1-remaining/trip)
   if(remaining<Math.max(.002,Math.min(goal.length()*.002,1))&&remaining<vmax*dt)ds=remaining
  }
  ds=Math.min(leg,ds)
  if(ds>0)advance(dir,ds,true)
  if(!detour&&pos.distanceTo(end)<.00051)done()
 }
 function tick(dt){
  // Compute the displacement in the local frame before moving the active vessel.
  let anchor=ref||(mode!='manual'?target:null)
  let old=anchor?.p.clone()
  time+=dt*1000
  sys.update(time)
  if(anchor)pos.add(minus(anchor.p,old))
  for(let t=dt;t>1e-8;t-=1/40)step(Math.min(t,1/40))
  frame++
 }
 function repair(){
  if(hull)return
  hull=100;impact.set(0,0,0)
  manual();vel=0;ref=ref||target
  pos.copy(ref.p).add(overlook(ref))
  compose(minus(ref.p,pos));event('repair')
 }
 function aim(){
  if(!hull)return
  if(mode!='manual')brake()
  if(pos.distanceTo(target.p)>.0001)att.copy(look(minus(target.p,pos)))
 }
 return {pos,att,tick,select,start,set,brake,rotate,repair,aim,
  get mode(){return mode},get target(){return target},get phase(){return phase},get warp(){return overdrive},get progress(){return routeProgress},get shock(){return shock},get bank(){return bank},get hull(){return hull},get speed(){return vel},get gear(){return mode=='auto'?cap:gear},get ref(){return ref},get time(){return time},get stage(){return stage},get remaining(){return pos.distanceTo(target.p.clone().add(goal))},get eta(){
   if(mode=='warp')return Math.max(0,total+1.85-elapsed)
   const max=throttle(cap),cruise=Math.min(max,Math.max(.01,trip*.52))
   const slow=cruise/1.8,stop=Math.min(max/60,Math.max(.002,Math.min(goal.length()*.002,1)))
   const ramp=clamp((elapsed-1.2)/2.4)
   const delay=Math.max(0,1.2-elapsed)+2.4*(.5-ramp+ramp**3-.5*ramp**4)
   return delay+Math.max(0,(this.remaining-slow)/cruise)+Math.max(0,Math.log(Math.min(this.remaining,slow)/stop)/1.8)
  }}
}
