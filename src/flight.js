import {Quaternion,Matrix4} from 'three'
import {V,C,up,clamp,smooth,minus} from './system.js'
import {altitude,radius,fluid,sample,targetHeight,ringZone} from './environment.js'
export const gears=[0,500/3600,1,10,100,1000,.01*C,.1*C,.5*C,C,2*C,3*C,4*C,5*C]
export function throttle(g){
 let n=Math.floor(g),p=g-n
 return p?gears[n]+p*(gears[n+1]-gears[n]):gears[n]
}
export function gearFor(v){
 let i=gears.findIndex(x=>x>=v)
 return i<0?13:i===0?0:i-1+(v-gears[i-1])/(gears[i]-gears[i-1])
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
 return v
}
// Swept segment/sphere test uses perpendicular distance, including grazing contacts.
function intersect(origin,dir,len,c,r){
 let dx=c.x-origin.x,dy=c.y-origin.y,dz=c.z-origin.z
 let t=dx*dir.x+dy*dir.y+dz*dir.z
 if(t<=0||t>len+r)return Infinity
 let h=(dx-dir.x*t)**2+(dy-dir.y*t)**2+(dz-dir.z*t)**2
 if(h>=r*r)return Infinity
 let entry=t-Math.sqrt(r*r-h)
 return entry>len?Infinity:Math.max(0,entry)
}
// Local metre offsets and radii for the 300 m hull, drive pods and command deck.
const zones=[
 [0,0,-133,17,'艦首'],[0,0,-98,26,'居住段'],[0,0,-55,32,'居住段'],
 [0,0,0,33,'中央艙'],[0,0,55,33,'反應爐'],[0,0,106,30,'機庫'],
 [0,26,-58,14,'艦橋'],[0,-26,20,11,'腹艙'],
 ...[-1,1].flatMap(s=>[[s*47,0,128,22,'主推進器'],[s*47,0,93,22,'引擎艙'],[s*47,0,55,21,'引擎艙'],[s*47,0,17,17,'散熱段'],[s*58,0,-18,10,'散熱翼']])
].map(([x,y,z,r,part])=>({offset:V(x,y,z).multiplyScalar(.001),r:r*.001,part}))
const rampTime=delta=>clamp(.49+Math.log10(1+delta)*.6,.55,4.5)
export function flight(sys,event=()=>{},epoch=Date.now()){
 const rings=sys.ringBodies||sys.bodies.filter(b=>b.rings)
 let target=sys.lookup.Earth,ref=target,time=epoch
 let pos=overlook(target).multiplyScalar(target.r*2.76).add(target.p)
 const att=look(minus(target.p,pos)),movement=V(0,0,-1),impact=V(),offset=V(),carry=V()
 let mode='manual',phase='',gear=0,vel=0,ramp=null,command=0,accel=0
 let elapsed=0,trip=0,stage=0,total=0,overdrive=0,progress=0,goal=V(),setting='wide'
 let shock=0,bank=0,hull=100,part='',cooldown=0,local=null,ring=null,shield=0
 let detour=null,stalls=0,lastLeg=Infinity,stuck=0,turn=0,emergency=false
 let fixedHeight=null,nearLook=false,holding=null,gate=false,iceDelay=0
 function compose(v){
  if(nearLook&&target.r){
   const radial=v.clone().normalize().negate()
   let tangent=V().crossVectors(target.axis,radial).normalize()
   if(tangent.length()<.1)tangent.crossVectors(right,radial).normalize()
   att.copy(look(tangent.addScaledVector(radial,-.19),radial))
  }else att.copy(look(v)).multiply(new Quaternion().setFromAxisAngle(up,.076)).multiply(new Quaternion().setFromAxisAngle(right,.14))
 }
 compose(minus(target.p,pos))
 movement.applyQuaternion(att)
 function burn(to,dt=rampTime(Math.abs(vel-to))){
  command=to
  if(Math.abs(vel-to)<1e-12){ramp=null;return}
  ramp={from:vel,to,dt,age:0}
 }
 function engine(dt){
  if(!ramp)return
  if(ramp.trim){
   vel+=(ramp.to-vel)*(1-Math.exp(-dt/.085))
   if(Math.abs(ramp.to-vel)<ramp.tolerance){vel=ramp.to;ramp=null}
   return
  }
  ramp.age+=dt
  vel=ramp.from+(ramp.to-ramp.from)*smooth(ramp.age/ramp.dt)
  if(ramp.age>=ramp.dt){vel=ramp.to;ramp=null}
 }
 function release(){
  mode='manual';phase='';detour=null;overdrive=stage=0
  ramp=null;command=vel;emergency=false
 }
 function brake(){
  let collapse=mode==='warp'&&overdrive>0
  release();gear=0;emergency=true
  burn(0,collapse?.52:.4);event('brake')
 }
 function set(n,input){
  if(!hull||!Number.isFinite(n))return
  if(mode==='warp')brake()
  if(n>0)holding=null
  gear=clamp(n,0,13);emergency=false
  const to=throttle(gear)
  if(input&&(!ramp||ramp.trim)&&Math.abs(vel-command)<=Math.max(.15,Math.abs(to-command)*8)){
   // A stream of small corrections tracks a moving setpoint, without resetting
   // the normal multi-second acceleration ramp on every animation frame.
   command=to
   ramp={trim:true,to,dt:.4,age:0,tolerance:Math.max(1e-7,Math.abs(vel-to)*.003)}
  }else if(input&&ramp&&!ramp.trim&&Math.sign(ramp.to-vel)===Math.sign(to-vel)){
   // Preserve the elapsed preset burn while trimming it. Starting from rest
   // on every repeated key would nearly stall a multi-second acceleration.
   if(ramp.dt-ramp.age>.12){
    const t=smooth(ramp.age/ramp.dt)
    ramp.from=(vel-to*t)/(1-t)
    ramp.to=command=to
   }else burn(to,.2)
  }else burn(to)
  if(input!=='hold'&&Math.abs(vel-command)>.01)event('engine',command>vel)
 }
 function select(b,choice='wide'){
  if(mode==='warp')brake()
  else if(mode==='auto')release()
  target=b;setting=choice
 }
 function endpoint(){
  if(target.region)return target.p.clone()
  const n=goal.clone()
  return n.multiplyScalar(radius(target,n)+fixedHeight).add(target.p)
 }
 function start(kind){
  if(!hull)return
  if(mode===kind){
   if(kind==='auto'){release();event('manual')}
   else brake()
   return
  }
  if(mode==='warp'){brake();return}
  if(target.region&&pos.distanceTo(target.p)<.001){event('arrive',target);return}
  holding=null;mode=kind;elapsed=progress=overdrive=stage=stalls=stuck=0
  emergency=false;detour=null;lastLeg=Infinity
  nearLook=setting==='near'||(typeof setting==='number'&&setting<target.r*.2)
  fixedHeight=targetHeight(target,setting)
  goal=overlook(target)
  if(target===ref&&nearLook&&!target.region)goal=minus(pos,target.p).normalize()
  gate=!!target.dem&&fixedHeight<18&&pos.distanceTo(target.p)>target.r+21
  trip=pos.distanceTo(endpoint())
  total=kind==='warp'?5.4+clamp(Math.log10(trip/1e7),0,3)*.6:0
  phase=kind==='warp'?'曲率場充能':gear?'航向校準':'待命 · 請選巡航速度'
  if(kind==='warp')burn(0,1.5)
  else if(command!==throttle(gear))burn(throttle(gear))
  event(kind,target)
 }
 function rotate(dx,dy,roll=0){
  if(mode!=='manual'||!hull)return
  att.multiply(new Quaternion().setFromAxisAngle(up,-dx)).multiply(new Quaternion().setFromAxisAngle(right,dy)).multiply(new Quaternion().setFromAxisAngle(back,roll)).normalize()
  bank=clamp(bank-dx*.8,-.34,.34)
 }
 function steer(end,dt){
  let dir=minus(end,pos),len=dir.length()
  dir.normalize()
  let first=len,ob=null,margin=0
  for(let b of sys.bodies){
   if(!b.r)continue
   let rings=b.rings&&target.id!=='cassini'&&target.parent!==b
   let r=rings?b.rings[1]*1.04:b.r*1.12+.27
   if(b===target&&fixedHeight<r-b.r)r=gate?b.r+14:radius(b,goal)+fixedHeight*.87
   let hit=intersect(pos,dir,len,b.p,r)
   if(hit<first){first=hit;ob=b;margin=r}
  }
  // Release the intermediate leg as soon as the direct corridor clears.
  if(!ob){detour=null;stuck=stalls=0;return end}
  if(!detour||detour.body!==ob){
   let from=minus(pos,ob.p),side=from.clone().addScaledVector(dir,-from.dot(dir))
   if(side.length()<margin*.025)side.crossVectors(dir,Math.abs(dir.y)<.95?up:right)
   side.normalize()
   if(from.length()<margin*2.25)side.addScaledVector(from.normalize(),1.4).normalize()
   detour={body:ob,local:side.multiplyScalar(margin*(1.65+stalls*.3))}
   lastLeg=Infinity;stuck=0
  }
  let point=minus(detour.local,pos).add(ob.p),leg=point.length()
  if(leg<lastLeg-.00001){lastLeg=leg;stuck=0}
  else if(vel>.001)stuck+=dt
  if(leg<Math.max(.003,margin*.004)||stuck>6){
   detour=null;stalls++
   if(stalls>4){brake();event('blocked',ob)}
  }
  return point.add(pos)
 }
 function hitTest(b,dir,len,auto){
  let first=Infinity,part='',normal,delta=0
  let envelope=b.dem?b.r+(b.id==='Moon'?11:6.4):b.id==='s136108'?1.54*b.r:b.r
  if(intersect(pos,dir,len,b.p,envelope+.18)===Infinity)return null
  if(auto){
   // A guided radial descent is allowed inside the DEM's global safety envelope.
   if(b===target&&b.dem&&!gate&&fixedHeight<18)envelope=radius(b,goal)
   return {first:intersect(pos,dir,len,b.p,envelope+.18)}
  }
  for(let zone of zones){
   let centre=pos.clone().add(zone.offset.clone().applyQuaternion(att))
   let t=intersect(centre,dir,len,b.p,envelope+zone.r)
   if(!Number.isFinite(t))continue
   const near=minus(centre,b.p),n=near.clone().addScaledVector(dir,t).normalize()
   let r=radius(b,n)+zone.r
   if(b.dem||b.id==='s136108'){
    // Refine along the ray with the same body-fixed radius as the drawn surface.
    for(let i=0;i<5;i++){
     t=intersect(centre,dir,len,b.p,r)
     if(!Number.isFinite(t))break
     n.copy(near).addScaledVector(dir,t).normalize()
     r=radius(b,n)+zone.r
    }
   }
   if(t<first){
    first=t;normal=n;part=zone.part
    delta=Math.max(0,r-near.addScaledVector(dir,t).length())+.0005
   }
  }
  return normal?{first,part,normal,delta}:null
 }
 function advance(dir,len,auto){
  if(len<=0)return
  let first=len,ob=null,contact=null
  for(let b of sys.bodies){
   if(!b.r)continue
   if(fluid(b)){
    const r=b.id==='Sun'?b.r-2700:b.r*(auto?.86:.89)
    const depth=intersect(pos,dir,len,b.p,r)
    if(depth<first){ob=b;first=depth;contact=null}
    continue
   }
   const hit=hitTest(b,dir,len,auto)
   if(hit&&hit.first<first){ob=b;first=hit.first;contact=hit}
  }
  if(!auto&&iceDelay<=0){
   for(const b of rings){
    const d=dir.dot(b.axis),z=minus(pos,b.p).dot(b.axis)
    if(Math.abs(d)<1e-8||Math.abs(z)>first+.05)continue
    const t=-z/d
    if(t<0||t>first)continue
    const zone=ringZone(b,pos.clone().addScaledVector(dir,t))
    if(!zone)continue
    iceDelay=.8;shield=1;shock=zone.density
    if(zone.density>.2&&vel>1){
     part='環帶防護';hull=Math.max(0,hull-Math.ceil(Math.min(12,Math.log1p(vel)*zone.density)))
     event('hit',b)
    }else event('ice',b)
   }
  }
  pos.addScaledVector(dir,first)
  if(!ob)return
  if(auto){
   detour=null
   if(++stalls>4){brake();event('blocked',ob)}
   return
  }
  ref=ob;carry.set(0,0,0)
  if(!contact){
   const out=minus(pos,ob.p).normalize()
   release();gear=vel=command=0;att.copy(look(out));movement.copy(out)
   impact.copy(out).multiplyScalar(2);shield=1
   event('depth',ob);return
  }
  const {normal,delta}=contact
  // Only remove actual overlap and a half-metre clearance.
  pos.addScaledVector(normal,delta)
  const vn=Math.max(0,-dir.dot(normal)),energy=vel*vn
  const bounce=ob.id==='Earth'?.15:ob.id==='Moon'?.36:.25
  impact.copy(dir).addScaledVector(normal,(1+bounce)*vn).multiplyScalar(Math.min(vel,2))
  turn=(vn*.4+.05)*Math.sign(normal.dot(right)||1)
  gear=vel=command=0;ramp=null
  if(cooldown<=0){
   part=contact.part;shock=clamp(.2+energy);cooldown=.55
   hull=Math.max(0,hull-Math.ceil(Math.min(39,Math.log1p(energy*12)*4.7*(part==='艦橋'?1.25:1))))
   event('hit',ob)
  }
 }
 function done(){
  let v=minus(target.p,pos)
  holding=target.region?null:fixedHeight
  ref=target;release();gear=command=vel=0;progress=1
  impact.set(0,0,0);carry.set(0,0,0)
  if(target.parent&&target.region){
   const axis=target.parent.axis
   const toward=minus(target.parent.p,pos).normalize()
   att.copy(look(toward.applyAxisAngle(axis,.41).addScaledVector(axis,-.07),axis))
  }else if(v.length()>.01)compose(v)
  event('arrive',target)
 }
 function surroundings(){
  let close=null,best=Infinity
  ring=null
  for(let b of sys.bodies){
   if(!b.r)continue
   let d=b.p.distanceTo(pos)
   if(b.rings&&d<b.rings[1]+5&&d>b.rings[0]-5){
    const zone=ringZone(b,pos)
    if(zone&&Math.abs(zone.height)<5)ring=zone
   }
   let h=d-b.r
   if(h<best&&h<Math.max(b.r*.15,100)){best=h;close=b}
  }
  local=close?sample(close,pos,movement.clone().multiplyScalar(vel),time/1000):null
 }
 function step(dt){
  shock*=Math.exp(-dt*3.8);cooldown-=dt;iceDelay-=dt;bank*=Math.exp(-dt*3)
  turn*=Math.exp(-dt*2);shield*=Math.exp(-dt*.7)
  if(!hull)return
  if(impact.lengthSq()>1e-10){
   pos.addScaledVector(impact,dt);impact.multiplyScalar(Math.exp(-dt*1.5))
   att.multiply(new Quaternion().setFromAxisAngle(back,turn*dt))
  }
  if(mode==='manual'){
   const atRest=vel===0
   engine(dt)
   let aim=V(0,0,-1).applyQuaternion(att)
   if(atRest||vel<.001)movement.copy(aim)
   else if(!emergency)movement.lerp(aim,1-Math.exp(-dt*(hull<40?3.5:9))).normalize()
   if(local?.rho>1e-7&&vel>0){
    let drag=1/(1+Math.min(120,local.rho*vel*.11)*dt)
    vel*=drag
    movement.addScaledVector(local.flow,local.buffet*dt*.035*Math.sin(time*.006)).normalize()
    if(!ramp&&command>vel)vel+=(command-vel)*(1-Math.exp(-dt*.75))
   }
   if(vel>0)advance(movement,vel*dt,false)
   return
  }
  let warp=mode==='warp',charge=warp?1.85:.8
  elapsed+=dt
  if(!warp&&!gear){
   phase=vel?'減速中':'待命 · 請選巡航速度'
   engine(dt);advance(movement,vel*dt,true);return
  }
  let end=endpoint(),remaining=pos.distanceTo(end)
  if(remaining<.0006){done();return}
  if(gate){
   const approach=target.p.clone().addScaledVector(goal,target.r+20)
   if(pos.distanceTo(approach)>.005)end=approach
   else gate=false
  }
  let to=steer(end,dt)
  if(mode==='manual')return
  let dir=minus(to,pos),leg=dir.length()
  dir.normalize()
  const settle=1-smooth(remaining/Math.max(.4,Math.min(1200,fixedHeight*.35)))
  let rotation=look(dir)
  if(!target.region&&settle>0){
   const old=att.clone();compose(minus(target.p,pos));rotation.slerp(att,settle);att.copy(old)
  }
  att.rotateTowards(rotation,dt*(warp?2.2:1.65))
  if(elapsed<charge){
   stage=elapsed/charge;overdrive=warp?stage*.22:0
   if(warp||vel>command)engine(dt)
   advance(movement,vel*dt,true)
   return
  }
  let ds=0,t=elapsed-charge
  if(warp){
   let x=clamp(t/total),fraction=x**7/(x**7+(1-x)**7)
   overdrive=(.22+.78*smooth(x*4))*(1-smooth((x-.54)*2.2))
   phase=detour?'曲線避障':x<.32?'進入曲率場':x<.57?'星際穿梭':'退出曲率場'
   ds=remaining*clamp((fraction-progress)/Math.max(1e-15,1-progress))
   if(x>.998)ds=remaining
   progress=fraction
   vel=Math.min(leg,ds)/dt
  }else{
   const vmax=throttle(gear),limit=Math.min(Math.max(remaining*1.55,.002),Math.max(leg*2.2,.02))
   if(!ramp&&vel<vmax&&limit>vel*1.01)burn(vmax)
   engine(dt)
   if(vel>limit){vel=limit;ramp=null}
   ds=dt*vel
   phase=detour?'自動避障':vel>vmax?'減速中':limit<=vel?'進場減速':vel<vmax?'推進器加速':'自動巡航'
   progress=clamp(1-remaining/Math.max(trip,.001))
  }
  movement.copy(dir)
  advance(dir,Math.min(leg,ds),true)
  if(!gate&&!detour&&pos.distanceTo(end)<.00061)done()
 }
 function tick(dt){
  if(!(dt>0))return
  // Keep the departure frame through local manoeuvres. Change to the destination
  // frame only on approach and damp the relative drift with station keeping.
  const old=ref.p.clone(),before=target.p.clone(),speed0=vel
  time+=dt*1000;sys.update(time)
  offset.copy(ref.p).sub(old)
  pos.add(offset)
  if(holding!==null){
   const n=minus(pos,ref.p).normalize()
   pos.copy(ref.p).addScaledVector(n,radius(ref,n)+holding)
  }
  if(mode!=='manual'&&target!==ref&&(vel>0||mode==='warp')&&pos.distanceTo(target.p)<Math.max(target.r*6,vel*2,100)){
   carry.copy(offset).sub(minus(target.p,before)).divideScalar(dt)
   ref=target
  }
  surroundings()
  for(let t=dt;t>1e-8;t-=1/40){
   const sub=Math.min(t,1/40)
   if(carry.lengthSq()>1e-10){
    pos.addScaledVector(carry,sub);carry.multiplyScalar(Math.exp(-sub*6))
   }
   step(sub)
  }
  accel=(vel-speed0)/dt
  surroundings()
 }
 function repair(){
  if(hull)return
  hull=100;part='';impact.set(0,0,0);turn=0
  release();gear=command=vel=0;nearLook=false
  pos.copy(ref.p).addScaledVector(overlook(ref),ref.r+targetHeight(ref,'wide'))
  compose(minus(ref.p,pos));event('repair')
 }
 function aim(){
  if(!hull)return
  if(mode!=='manual')brake()
  if(pos.distanceTo(target.p)>.0001)att.copy(look(minus(target.p,pos)))
 }
 return {pos,att,tick,select,start,set,brake,rotate,repair,aim,
  get mode(){return mode},get target(){return target},get phase(){return phase},get warp(){return overdrive},
  get progress(){return progress},get shock(){return shock},get bank(){return bank},get hull(){return hull},
  get holding(){return holding!==null},get command(){return mode==='auto'?throttle(gear):command},
  get speed(){return vel},get gear(){return gear},get ref(){return ref},get time(){return time},get stage(){return stage},
  get environment(){return local},get ring(){return ring},get damage(){return part},get thrust(){return accel},
  get shield(){return Math.max(shield,local?.load||0)},get observation(){return setting},
  get remaining(){return pos.distanceTo(endpoint())},get eta(){
   if(detour)return Infinity
   if(mode==='warp')return Math.max(.1,total+1.85-elapsed)
   if(!gear)return Infinity
   const max=throttle(gear),slow=max/1.55
   const rampLeft=ramp?Math.max(0,ramp.dt-ramp.age):0
   return Math.max(0,.8-elapsed)+rampLeft*.5+Math.max(0,(this.remaining-slow)/max)+Math.max(0,Math.log(Math.min(this.remaining,slow)/.0006)/1.55)
  }}
}
