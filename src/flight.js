import {authority,gravity,correct,approachProfile,G0,TRIM} from './drive.js'
import {Quaternion,Matrix4} from 'three'
import {landing,orbitHeight} from './landing.js'
import {localMotion,localPlan,underShip,coordinates} from './local-route.js'
import {V,C,up,clamp,smooth,minus,deg} from './system.js'
import {axes,radius,fluid,sample,targetHeight,ringZone,halfDepth,ringMotion,surveyFor,surfaceNormal} from './environment.js'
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
const envelopeOf=b=>b.shape?Math.max(...b.shape):b.dem?b.r+({Moon:11,Mars:28,Earth:6.4}[b.id]):b.id==='s136108'?1.54*b.r:b.r

// A viewing point on the inbound hemisphere. Incline wide views of rings
// without taking a shortcut through the planet to a fixed sunlit viewpoint.
function arrivalSide(b,pos,wide){
 const n=minus(pos,b.p).normalize()
 if(!n.lengthSq())return overlook(b)
 if(wide&&b.rings&&Math.abs(n.dot(b.axis))<.32){
  n.addScaledVector(b.axis,(n.dot(b.axis)<0?-.36:.36)-n.dot(b.axis)).normalize()
 }
 return n
}

// Only an explicitly requested landmark can require a far-side transfer.
// Chords of at most 40 degrees at 1.36 radii stay above the safety envelope.
function surveyPath(b,from,to,height){
 const r=Math.max(envelopeOf(b)*1.36,(b.rings?.[1]||0)*1.14,(envelopeOf(b)+height)*1.07)
 const axis=V().crossVectors(from,to)
 if(axis.lengthSq()<1e-10)axis.crossVectors(from,Math.abs(from.y)<.9?up:right)
 axis.normalize()
 const angle=from.angleTo(to),count=Math.ceil(angle/(Math.PI*2/9))
 if(angle<.015)return []
 return Array.from({length:count+1},(_,i)=>from.clone().applyAxisAngle(axis,angle*i/count).multiplyScalar(r))
}
export function flight(sys,event=()=>{},epoch=Date.now()){
 const rings=sys.ringBodies||sys.bodies.filter(b=>b.rings)
 const sources=sys.bodies.filter(b=>b.gm),effort=V(),pending=[],relative=V(),origin=V()
 let bodyCount=sys.bodies.length
 let free=false,coast=false,align=null,limit=G0,gravityLevel=0,capture=false
 let target=sys.lookup.Earth,ref=target,time=epoch
 let pos=overlook(target).multiplyScalar(target.r*2.76).add(target.p)
 const att=look(minus(target.p,pos)),movement=V(0,0,-1),impact=V(),offset=V(),carry=V()
 let mode='manual',phase='',gear=0,vel=0,ramp=null,command=0,accel=0
 let capGear=1,emergency=false
 const drift=V()
 let elapsed=0,trip=0,stage=0,total=0,overdrive=0,progress=0,goal=V(),setting='wide'
 let shock=0,bank=0,hull=100,part='',cooldown=0,local=null,ring=null,shield=0
 let detour=null,stalls=0,lastLeg=Infinity,stuck=0,turn=0
 let fixedHeight=null,nearLook=false,holding=null,gate=false,iceDelay=0
 let site=null,route=[],legTime=0,legCount=0,settling=false,station=null
 let transit=null,mapSite=null
 let pendingMap=null
 let nightVision=true,gain=1
 let guided=null,hoverInput={},fastOrbit=false
 function observationView(v){
  if(transit)return localPose(v)
  if(target.parent&&target.region){
   const axis=target.parent.axis
   const toward=minus(target.parent.p,pos).normalize()
   return look(toward.applyAxisAngle(axis,.41).addScaledVector(axis,-.07),axis)
  }
  if(site){
   if(site.focus){
    const normal=surfaceNormal(site.focus).applyQuaternion(target.rotation)
    const ray=v.clone().addScaledVector(normal,radius(target,normal)+site.focus.h)
    // Aim the ship low enough for the vent to clear the bridge sill.
    return look(ray,normal).multiply(new Quaternion().setFromAxisAngle(up,-.065)).multiply(new Quaternion().setFromAxisAngle(right,site.focus.pitch))
   }
   if(site.bearing!==undefined){
    const radial=v.clone().normalize().negate()
    const east=V().crossVectors(target.axis,radial).normalize()
    const course=V().crossVectors(radial,east).applyAxisAngle(radial,-site.bearing*deg)
    return look(course,radial).multiply(new Quaternion().setFromAxisAngle(right,site.pitch))
   }
   const north=site.lat===90?right:target.axis
   const polar=site.lat===90
   return look(v,north).multiply(new Quaternion().setFromAxisAngle(up,polar?.018:-.08)).multiply(new Quaternion().setFromAxisAngle(right,polar?.15:.185))
  }
  if(nearLook&&target.r){
   const radial=v.clone().normalize().negate()
   let tangent=V().crossVectors(target.axis,radial).normalize()
   if(tangent.length()<.1)tangent.crossVectors(right,radial).normalize()
   return look(tangent.addScaledVector(radial,-.19),radial)
  }
  return look(v).multiply(new Quaternion().setFromAxisAngle(up,.076)).multiply(new Quaternion().setFromAxisAngle(right,.14))
 }
 att.copy(observationView(minus(target.p,pos)))
 movement.applyQuaternion(att)
 function release(){
  pendingMap=null
  guided=null;hoverInput={};fastOrbit=false
  drift.set(0,0,0);emergency=false
  transit=null
  mode='manual';phase='';detour=null;overdrive=stage=0
  settling=false;route=[];legCount=0
  ramp=null;command=vel;align=null;coast=true;limit=authority(vel,hull<40)
 }
 function brake(){
  pendingMap=null
  if(guided?.stage==='hover'){guided.stop();event('brake');return}
  const abort=!!guided
  if(transit&&!settling){transit.motion.stop();event('brake');return}
  if(emergency)return
  const collapse=mode==='warp'
  release();gear=command=0;coast=false;free=false;pending.length=0
  emergency=true
  if(abort)limit=Math.max(limit,vel/.8)
  if(collapse&&vel>0)ramp={from:vel,age:0,dt:.52}
  event('brake')
 }
 function inertial(value){
  if(guided?.stage==='orbit'&&value)release()
  if(!hull||mode!=='manual'||ramp||value===free)return
  free=value;holding=null;coast=true;pending.length=0
  drift.set(0,0,0);emergency=false
  gear=gearFor(vel);command=vel;limit=authority(vel,hull<40)
  event(free?'inertial':'assist')
 }
 function push(x,y,z,dt){
  if(!free||!hull||!(dt>0))return
  pending.push({force:V(x,y,-z).clampLength(0,1),dt})
 }
 function set(n,input){
  if(!hull||guided||!Number.isFinite(n))return
  if(transit){brake();return}
  if(mode==='warp')brake()
  if(free)inertial(false)
  if(n>0){holding=null;emergency=false}
  gear=clamp(n,0,13);coast=false;ramp=null
  command=throttle(gear)
  limit=authority(Math.max(vel,command),hull<40)
  if(input!=='hold'&&Math.abs(vel-command)>.01)event('engine',command>vel)
 }
 // The manual ceiling survives navigation, braking and free flight. Raising
 // it never starts the drive. Lowering it can request a finite braking burn.
 function setCap(n){
  if(!hull||mode!=='manual'||!Number.isFinite(n))return
  capGear=clamp(n,0,gears.length-1)
  if(!free&&command>throttle(capGear))set(capGear,'hold')
 }
 function lever(input,dt,brakingFrom=vel){
  if(!hull||mode!=='manual'||free||ramp||!input||dt<=0)return
  const cap=throttle(capGear)
  if(input>0&&(!cap||vel>cap+1e-8))return
  // Integrate over the key interval so sub-frame presses still count.
  // S uses speed at key-down. Merely raising the ceiling to 5 c should
  // not turn a subsequent low-speed brake into an instantaneous stop.
  const a=authority(input>0?cap:Math.max(brakingFrom,vel),hull<40)
  const speed=clamp(command+input*dt*a,0,cap)
  if(speed===command)return
  set(gearFor(speed),'hold')
  command=speed;limit=a
 }
 function collapseField(dt){
  const before=vel
  ramp.age+=dt;vel=ramp.from*(1-smooth(ramp.age/ramp.dt))
  if(ramp.age>=ramp.dt){ramp=null;vel=0}
  return (before+vel)*dt*.5
 }
 function poweredStep(dt){
  if(align){
   att.rotateTowards(align,dt*.21)
   if(att.angleTo(align)<1e-6)align=null
  }
  if(ramp){advance(movement,collapseField(dt),false);return}
  const v=movement.clone().multiplyScalar(vel),initial=v.clone()
  let travel
  const a=gravity(sources,pos,ref)
  gravityLevel=a.length()
  if(free){
   // A tap between frames still contributes its actual impulse.
   const input=V()
   for(let left=dt;left>1e-10&&pending.length;){
    const p=pending[0],span=Math.min(left,p.dt)
    input.addScaledVector(p.force,span/dt)
    p.dt-=span;left-=span
    if(p.dt<1e-10)pending.shift()
   }
   effort.copy(input)
   a.addScaledVector(input.applyQuaternion(att),authority(0,hull<40))
   v.addScaledVector(a,dt).clampLength(0,C*5)
   travel=initial.add(v).multiplyScalar(.5*dt)
   command=vel=v.length();gear=gearFor(vel)
  }else{
   // Keep the unbalanced impulse separate from commanded motion. Otherwise
   // velocity hold would silently erase it on the very next physics tick.
   const falling=holding===null&&!emergency&&gravityLevel>TRIM
   if(falling)v.sub(drift)
   else drift.set(0,0,0)
   const requested=coast?v.clone():V(0,0,-command).applyQuaternion(att)
   if(Math.abs(v.length()-command)<1e-10)limit=authority(command,hull<40)
   initial.copy(v)
   travel=correct(v,requested,limit,dt)
   effort.copy(v).sub(initial).divideScalar(dt*limit).applyQuaternion(att.clone().invert())
   if(falling){
    a.multiplyScalar(1-TRIM/gravityLevel)
    travel.addScaledVector(drift,dt).addScaledVector(a,dt*dt*.5)
    drift.addScaledVector(a,dt)
    v.add(drift)
   }
   vel=v.length()
  }
  if(local?.rho>1e-7&&vel>0){
   const drag=1/(1+Math.min(120,local.rho*vel*.11)*dt)
   v.multiplyScalar(drag).addScaledVector(local.flow,local.buffet*dt*.035*Math.sin(time*.006)*vel)
   drift.multiplyScalar(drag)
   vel=v.length()
   travel.multiplyScalar((1+drag)*.5)
  }
  if(vel>0)movement.copy(v).divideScalar(vel)
  const distance=travel.length()
  if(distance>0)advance(travel.divideScalar(distance),distance,false)
 }
 function select(b,choice='wide'){
  pendingMap=null
  if(guided)leaveGuidance()
  if(mode==='warp')brake()
  else if(mode==='auto')release()
  target=b;setting=choice;align=null;site=mapSite=null
 }
 function endpoint(){
  if(target.region)return target.p.clone()
  const n=goal.clone()
  return n.multiplyScalar(radius(target,n)+fixedHeight).add(target.p)
 }
 function start(kind){
  pendingMap=null
  if(!hull)return
  if(guided)leaveGuidance()
  if(transit){brake();return}
  if(mode===kind){
   if(kind==='auto'){release();event('manual')}
   else brake()
   return
  }
  if(mode==='warp'){brake();return}
  if(target.region&&pos.distanceTo(target.p)<.001){event('arrive',target);return}
  holding=station=mapSite=null;mode=kind;elapsed=progress=overdrive=stage=stalls=stuck=legTime=0
  drift.set(0,0,0);emergency=false
  settling=false
  free=false;pending.length=0;align=null;ramp=null;detour=null;lastLeg=Infinity
  command=throttle(gear);limit=authority(Math.max(vel,command),hull<40)
  nearLook=setting==='near'||(typeof setting==='number'&&setting<target.r*.2)
  fixedHeight=setting==='orbit'&&orbitHeight(target)?orbitHeight(target):targetHeight(target,setting)
  const incoming=arrivalSide(target,pos,setting==='wide'&&target!==ref)
  site=surveyFor(target,setting)
  goal=site?surfaceNormal(site).applyQuaternion(target.rotation):incoming
  route=site?surveyPath(target,incoming,goal,fixedHeight):[]
  legCount=route.length
  gate=!site&&!!(target.shape||target.dem)&&fixedHeight<envelopeOf(target)-target.r+8&&pos.distanceTo(target.p)>envelopeOf(target)+10
  trip=pos.distanceTo(route.length?target.p.clone().add(route[0]):endpoint())
  total=kind==='warp'?5.4+clamp(Math.log10(trip/1e7),0,3)*.6:0
  phase=kind==='warp'?'曲率場充能':gear?'航向校準':'待命 · 請選巡航速度'
  capture=kind==='auto'&&vel>0&&(movement.dot(minus(endpoint(),pos).normalize())<.99999||vel*vel>2*limit*trip)
  if(kind==='warp')ramp={from:vel,dt:1.5,age:0}
  event(kind,target)
 }
 function rotate(dx,dy,roll=0){
  if(mode!=='manual'||!hull)return
  align=null;coast=false
  att.multiply(new Quaternion().setFromAxisAngle(up,-dx)).multiply(new Quaternion().setFromAxisAngle(right,dy)).multiply(new Quaternion().setFromAxisAngle(back,roll)).normalize()
  bank=clamp(bank-dx*.8,-.34,.34)
 }
 function drag(dx,dy){
  if(mode!=='manual'||!hull)return
  coast=false
  align=(align||att.clone()).multiply(new Quaternion().setFromAxisAngle(up,-dx)).multiply(new Quaternion().setFromAxisAngle(right,dy)).normalize()
 }
 // Motion is relative to the translating ship frame. Only extrapolate
 // nearby crossings for a few seconds, replan from fresh ephemerides each tick.
 function closing(b,direction,speed){
  relative.copy(direction).multiplyScalar(speed)
  if(b!==ref&&ref.velocity&&b.velocity)relative.add(ref.velocity).sub(b.velocity)
  return relative.length()
 }
 function hazard(){
  if(mode!=='manual'||!hull)return null
  let seconds=30,found=null
  for(const b of sys.bodies){
   if(!b.r||fluid(b))continue
   if(pos.distanceToSquared(b.p)>(envelopeOf(b)+.2+(vel+250)*seconds)**2)continue
   const speed=closing(b,movement,vel)
   if(speed<1e-6)continue
   const hit=hitTest(b,relative.divideScalar(speed),speed*seconds,false)
   if(hit&&hit.first/speed<seconds){
    seconds=hit.first/speed;found={b,seconds,part:hit.part}
   }
  }
  return found
 }
 function steer(end,dt){
  let dir=minus(end,pos),len=dir.length()
  dir.normalize()
  let first=len,ob=null,margin=0
  for(let b of sys.bodies){
   if(!b.r)continue
   let rings=b.rings&&target.id!=='cassini'&&target.parent!==b
   let r=rings?b.rings[1]*1.04:envelopeOf(b)*1.12+.27
   if(b===target&&fixedHeight<r-b.r)r=route.length||gate?envelopeOf(b)+3:radius(b,goal)+fixedHeight*.87
   let hit=intersect(pos,dir,len,b.p,r)
   if(mode==='auto'&&vel>.0001&&b!==target&&b!==ref&&pos.distanceToSquared(b.p)<(r+(vel+250)*12)**2){
    const v=closing(b,dir,vel)
    if(v>1e-8){
     const travel=intersect(pos,relative.divideScalar(v),Math.min(12,len/vel)*v,b.p,r)
     hit=Math.min(hit,travel*vel/v)
    }
   }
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
  let envelope=envelopeOf(b)
  if(intersect(pos,dir,len,b.p,envelope+.18)===Infinity)return null
  if(auto){
   // A guided radial descent is allowed inside the DEM's global safety envelope.
   if(b===target&&(b.shape||b.dem)&&!gate)envelope=radius(b,goal)
   return {first:intersect(pos,dir,len,b.p,envelope+.18)}
  }
  const ellipsoid=b.shape||b.id==='s136108'
  const inverse=ellipsoid&&b.rotation.clone().invert()
  for(let zone of zones){
   let centre=pos.clone().add(zone.offset.clone().applyQuaternion(att))
   let t=intersect(centre,dir,len,b.p,envelope+zone.r)
   if(!Number.isFinite(t))continue
   if(ellipsoid){
    // Transform the ray into the body frame and intersect an ellipsoid
    // expanded by the compartment radius along its three principal axes.
    const radii=axes(b).multiplyScalar(b.r).addScalar(zone.r)
    const p=minus(centre,b.p).applyQuaternion(inverse).divide(radii)
    const ray=dir.clone().applyQuaternion(inverse).divide(radii)
    const scale=ray.length()
    t=intersect(p,ray.divideScalar(scale),len*scale,origin,1)/scale
    if(t<first){
     const point=p.addScaledVector(ray,t*scale)
     delta=Math.max(0,1-point.length())*Math.max(...radii.toArray())+.0005
     first=t;part=zone.part;normal=point.divide(radii).normalize().applyQuaternion(b.rotation)
    }
    continue
   }
   const near=minus(centre,b.p),n=near.clone().addScaledVector(dir,t).normalize()
   let r=radius(b,n)+zone.r
   if(b.dem){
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
 function iceContact(b,dir,len){
  const d=dir.dot(b.axis),z=minus(pos,b.p).dot(b.axis)
  if(Math.abs(z)>Math.abs(d)*len+.18)return
  const vertical=b.axis.clone().applyQuaternion(att.clone().invert())
  let entry=Infinity,section
  for(const zone of zones){
   const start=z+zone.offset.dot(vertical),h=zone.r+halfDepth(b)
   const t=Math.abs(start)<=h?0:start*d<0?(Math.sign(start)*h-start)/d:Infinity
   if(t>len||t>=entry)continue
   const test=ringZone(b,pos.clone().addScaledVector(dir,t).add(zone.offset.clone().applyQuaternion(att)))
   if(!test)continue
   entry=t;section={zone:test,part:zone.part}
  }
  return section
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
    const ice=iceContact(b,dir,first)
    if(!ice)continue
    const zone=ice.zone,speed=ringMotion(zone,ref,dir,vel).length()
    iceDelay=1.6;shield=1;shock=zone.density*clamp(speed)
    if(zone.density>.2&&speed>1){
     part=ice.part+' · 環冰';hull=Math.max(0,hull-Math.ceil(Math.min(12,Math.log1p(speed)*zone.density)))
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
  ref=ob;carry.set(0,0,0);align=null;holding=null;pending.length=0
  drift.set(0,0,0);emergency=false
  if(!contact){
   const out=minus(pos,ob.p).normalize()
   release();free=false;gear=vel=command=0;att.copy(look(out));movement.copy(out)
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
  gear=vel=command=0;ramp=null;coast=false
  if(free){
   vel=command=impact.length()
   if(vel>0)movement.copy(impact).normalize()
   gear=gearFor(vel);impact.set(0,0,0)
  }
  if(cooldown<=0){
   part=contact.part;shock=clamp(.2+energy);cooldown=.55
   hull=Math.max(0,hull-Math.ceil(Math.min(39,Math.log1p(energy*12)*4.7*(part==='艦橋'?1.25:1))))
   event('hit',ob)
  }
 }
 function finish(dt){
  // Position capture and attitude capture are independent. There is no
  // orientation assignment or camera reset on the frame that emits arrive.
  if(!settling){
   settling=true;ref=target;vel=overdrive=0;progress=1
   holding=target.region?null:fixedHeight
   station=site?surfaceNormal(site):null
   impact.set(0,0,0);carry.set(0,0,0)
  }
  if(setting==='orbit'&&orbitHeight(target)){
   release();gear=command=0
   enterOrbit()
   return
  }
  if(!target.region||target.parent){
   phase='觀測姿態校準'
   const pose=observationView(minus(target.p,pos))
   att.rotateTowards(pose,Math.min(dt*1.05,att.angleTo(pose)*(1-Math.exp(-7*dt))))
   if(att.angleTo(pose)>.0006)return
  }
  const descend=transit?.plan.descend
  release();gear=command=0
  if(descend){verticalApproach();return}
  event('arrive',target)
 }
 // A map transfer is local to the current body, never an interplanetary
 // shortcut. Resolve a manually approached target before the launch frame.
 function localBody(){
  if(!hull||mode!=='manual')return null
  if(station&&holding!==null&&ref.r)return ref
  for(const b of [target,local?.b,ref]){
   if(b?.r&&pos.distanceTo(b.p)<=b.r+Math.max(4*b.r,2*targetHeight(b,'wide'),2))return b
  }
  return null
 }
 function enterOrbit(){
  const b=localBody()
  if(!orbitHeight(b)||vel||ramp||command||free||impact.lengthSq()>1e-10)return false
  target=ref=b;setting='orbit';mode='landing';phase='入軌調高'
  site=mapSite=holding=station=align=null
  pending.length=0;gear=0;emergency=false
  drift.set(0,0,0);impact.set(0,0,0);carry.set(0,0,0)
  guided=landing(b,pos)
  event('capture',b)
  return true
 }
 function verticalApproach(){
  const heading=V(0,0,-1).applyQuaternion(att)
  guided=landing(ref,pos,heading,mapSite.drive==='realtime')
  mode='landing';phase='定點下降'
  holding=station=align=null
  free=emergency=fastOrbit=false
  pending.length=0;gear=vel=command=0
  event('vertical',ref)
 }
 function mapBody(){
  return guided?.stage==='hover'||guided?.stage==='orbit'?ref:localBody()
 }
 function leaveGuidance(){
  if(!guided)return
  if(guided.stage!=='hover'||vel>.00001){
   if(guided.stage==='hover')release()
   brake();return
  }
  station=underShip(ref,pos)
  holding=pos.distanceTo(ref.p)-radius(ref,guided.normal)
  if(guided.fixed)site=mapSite={...coordinates(station),h:holding}
  release();gear=command=vel=0;setting='near'
  event('parked',ref)
 }
 function land(){
  if(!guided&&mapSite&&holding!==null&&mode==='manual'&&orbitHeight(ref)){
   verticalApproach()
   return true
  }
  if(guided?.fixed&&guided.stage==='hover'){
   const height=Math.max(orbitHeight(ref),mapSite.h)
   return relocate(mapSite,height,mapSite.drive)
  }
  if(!guided)return enterOrbit()
  if(!guided.action())return false
  fastOrbit=false;hoverInput={}
  event(guided.stage,ref)
  return true
 }
 function guidedFrame(frame,rate){
  const dt=frame*rate,previous=guided.stage,oldSpeed=vel
  const inverse=ref.rotation.clone().invert()
  time+=dt*1000;sys.update(time)
  // Angular velocity of the ephemeris frame, including retrograde rotation.
  const q=ref.rotation.clone().multiply(inverse)
  const spin=V(q.x,q.y,q.z).multiplyScalar((q.w<0?-2:2)/dt)
  guided.step(dt,spin,hoverInput)
  const {stage,normal,forward,radial,tangent,air}=guided
  pos.copy(ref.p).addScaledVector(normal,guided.radius)
  movement.copy(forward).multiplyScalar(tangent).addScaledVector(normal,radial)
  vel=movement.length()
  if(vel>0)movement.divideScalar(vel)
  else movement.copy(forward)
  att.rotateTowards(look(forward,normal),frame*1.05)
  accel=(vel-oldSpeed)/dt
  gravityLevel=ref.gm/guided.radius**2
  shock*=Math.exp(-frame*3.8);shield*=Math.exp(-frame);bank=0
  effort.set(0,stage==='orbit'||stage==='coast'?0:clamp(gravityLevel/G0),clamp(-accel/G0,-1,1))
  phase=({capture:'入軌調高',burn:'切向加速',orbit:'圓軌道',coast:'離軌滑行',entry:air?'大氣再入':'動力減速',vertical:'定點下降',final:'垂直下降',hover:'地表懸浮'})[stage]
  surroundings()
  if(previous!==stage)event(stage,ref)
 }
 function localPose(inward){
  const normal=inward.clone().normalize().negate()
  const heading=transit.sky.clone().applyQuaternion(target.rotation).projectOnPlane(normal)
  return look(heading.normalize(),normal)
 }
 function relocate(point,level='keep',drive='field'){
  const b=mapBody()
  if(!b||(!guided&&vel)||ramp||!Number.isFinite(point?.lat)||!Number.isFinite(point.lon)||Math.abs(point.lat)>90)return false
  const plan=localPlan(b,pos,point,level,drive,hull<40)
  if(!plan)return false
  if(guided){
   // Only brake after confirming a map destination. Closing the map
   // without choosing anything must leave an orbit intact.
   leaveGuidance()
   if(vel){
    limit=Math.max(limit,vel/1.5)
    pendingMap={b,point,level,drive}
    event('mapBrake',b)
    return true
   }
  }
  if(typeof point.light==='boolean')nightVision=point.light
  const heading=V(0,0,-1).applyQuaternion(att).applyQuaternion(b.rotation.clone().invert())
  // Keep the original bearing of side-on plume and storm surveys. Resolve
  // it at the destination, then undo the path rotations to get the start.
  if(point.focus||point.bearing!==undefined){
   if(point.focus)heading.copy(surfaceNormal(point.focus)).projectOnPlane(plan.to)
   else{
    const east=V().crossVectors(up,plan.to).normalize()
    heading.crossVectors(plan.to,east).applyAxisAngle(plan.to,-point.bearing*deg)
   }
   for(const leg of plan.legs.slice().reverse())if(leg.axis)heading.applyAxisAngle(leg.axis,-leg.angle)
  }
  const motion=localMotion(plan,heading)
  transit={plan,motion,sky:motion.sky}
  target=ref=b;site=mapSite={...point,h:plan.h,drive}
  goal=plan.to.clone().applyQuaternion(b.rotation)
  fixedHeight=plan.h;setting=level==='near'?'near':'wide';nearLook=false
  route=[];legCount=legTime=0;settling=gate=capture=free=coast=false
  detour=align=holding=station=null
  drift.set(0,0,0);emergency=false
  carry.set(0,0,0);impact.set(0,0,0);pending.length=0
  gear=command=stage=overdrive=progress=elapsed=0
  mode='auto';phase='準備繞行';limit=plan.accel
  event('auto',target)
  return true
 }
 function parkHere(ob){
  station=underShip(target,pos);goal=station.clone().applyQuaternion(target.rotation)
  holding=fixedHeight=pos.distanceTo(target.p)-radius(target,goal)
  setting='wide';site=mapSite={...coordinates(station),h:holding,light:mapSite?.light}
  release();gear=vel=command=0;limit=G0
  event(ob?'obstruction':'parked',ob||target)
 }
 function transitStep(dt,rate){
  const {motion,plan}=transit
  const state=motion.step(dt*rate)
  if(state.p){
   const next=state.p.applyQuaternion(target.rotation).add(target.p)
   const dir=minus(next,pos),length=dir.length()
   dir.normalize()
   // Terrain and the target's rings are accounted for in the path.
   // Check the actual swept segment against other loaded bodies as well.
   for(const b of sys.bodies){
    if(!b.r||b===target)continue
    if(intersect(pos,dir,length,b.p,envelopeOf(b)+.2)!==Infinity||
     (b.rings&&iceContact(b,dir,length))){parkHere(b);return}
   }
   pos.copy(next)
   movement.copy(state.dir).applyQuaternion(target.rotation)
   transit.sky=state.sky;vel=state.v;phase=state.phase
   progress=plan.playback?1-motion.wait/plan.playback:1
   if(state.cancelled){parkHere();return}
  }
  if(state.done){finish(dt);return}
  att.rotateTowards(localPose(minus(target.p,pos)),dt*1.05)
 }
 function surroundings(){
  let close=null,best=Infinity
  ring=null
  for(let b of sys.bodies){
   if(!b.r)continue
   let d=b.p.distanceTo(pos)
   if(b.rings&&d<b.rings[1]+5&&d>b.rings[0]-5){
    const zone=ringZone(b,pos)
    if(zone&&Math.abs(zone.height)<5){
     ring=zone;ring.relative=ringMotion(zone,ref,movement,vel)
    }
   }
   let h=d-b.r
   if(h<best&&h<Math.max(b.r*.15,100)){best=h;close=b}
  }
  local=close?sample(close,pos,movement.clone().multiplyScalar(vel),time/1000):null
 }
 function step(dt,rate){
  if(guided)return
  shock*=Math.exp(-dt*3.8);cooldown-=dt;iceDelay-=dt;bank*=Math.exp(-dt*3)
  turn*=Math.exp(-dt*2);shield*=Math.exp(-dt*.7)
  if(!hull)return
  if(impact.lengthSq()>1e-10){
   pos.addScaledVector(impact,dt);impact.multiplyScalar(Math.exp(-dt*1.5))
   att.multiply(new Quaternion().setFromAxisAngle(back,turn*dt))
  }
  effort.set(0,0,0);gravityLevel=0
  if(mode==='manual'){poweredStep(dt);return}
  if(settling){finish(dt);return}
  if(transit){transitStep(dt,rate);return}
  let warp=mode==='warp',charge=warp?1.85:.8
  elapsed+=dt
  if(!warp&&(!gear||capture)){
   phase=vel?capture?'消除原航向速度':'減速中':'待命 · 請選巡航速度'
   const v=movement.clone().multiplyScalar(vel)
   const ds=correct(v,V(),limit,dt).length()
   vel=v.length()
   if(!vel){capture=false;limit=authority(command,hull<40);elapsed=0}
   advance(movement,ds,true);return
  }
  let end=route.length?target.p.clone().add(route[0]):endpoint(),remaining=pos.distanceTo(end)
  if(remaining<.0006){
   if(!route.length){finish(dt);return}
   route.shift();vel=progress=0;legTime=dt
   trip=pos.distanceTo(route.length?target.p.clone().add(route[0]):endpoint())
   return
  }
  if(gate){
   const approach=target.p.clone().addScaledVector(goal,envelopeOf(target)+9)
   if(pos.distanceTo(approach)>.005)end=approach
   else gate=false
  }
  let to=steer(end,dt)
  if(mode==='manual')return
  let dir=minus(to,pos),leg=dir.length()
  dir.normalize()
  const inward=minus(target.p,pos)
  const observing=!target.region&&(site||(!detour&&inward.dot(dir)<0))
  let rotation=observing?look(inward):look(dir)
  if(!detour&&!route.length&&(!target.region||target.parent)){
   const span=nearLook?Math.max(.4,target.r*.5):Math.max(1,Math.min(2e5,trip*.25))
   const blend=1-smooth(remaining/span)
   if(blend>0)rotation.slerp(observationView(inward),blend)
  }
  att.rotateTowards(rotation,dt*(warp?1.55:1.25))
  if(elapsed<charge){
   stage=elapsed/charge;overdrive=warp?stage*.22:0
   advance(movement,warp&&ramp?collapseField(dt):vel*dt,true)
   return
  }
  let ds=0,t=elapsed-charge
  if(warp&&legTime){
   // Finite local legs after warp exit, including the radial descent.
   const duration=route.length?1.05:1.6
   const ease=t=>{const x=clamp(t);return x**4/(x**4+(1-x)**4)}
   const u=ease(legTime/duration)
   legTime+=dt
   progress=ease(legTime/duration)
   ds=remaining*clamp((progress-u)/Math.max(1e-12,1-u))
   if(legTime>=duration)ds=remaining
   vel=Math.min(leg,ds)/dt;overdrive=0
   phase=route.length?'繞行至觀測區':'接近觀測點'
  }else if(warp){
   let x=clamp(t/total),fraction=x**7/(x**7+(1-x)**7)
   overdrive=(.22+.78*smooth(x*4))*(1-smooth((x-.54)*2.2))
   phase=detour?'曲線避障':x<.32?'進入曲率場':x<.57?'星際穿梭':'退出曲率場'
   ds=remaining*clamp((fraction-progress)/Math.max(1e-15,1-progress))
   if(x>.998)ds=remaining
   progress=fraction
   vel=Math.min(leg,ds)/dt
  }else{
   const vmax=throttle(gear)
   if(vel<=vmax)limit=authority(vmax,hull<40)
   const plan=approachProfile(leg,vel,vmax,limit,dt)
   ds=plan.ds;vel=plan.v
   phase=detour?'自動避障':vel>vmax?'減速中':plan.braking?'進場減速':vel<vmax-1e-8?'推進器加速':'自動巡航'
   progress=clamp(1-remaining/Math.max(trip,.001))
  }
  movement.copy(dir)
  advance(dir,Math.min(leg,ds),true)
 }
 function tick(dt){
  gain+=(Number(nightVision)-gain)*(1-Math.exp(-dt*3.5))
  // Only the optional time-lapse advances the ephemerides faster. Sample
  // at least once per simulated minute and stop scaling at leg boundaries.
  while(dt>1e-8){
   if(guided){
    const rate=fastOrbit&&guided.stage==='orbit'?60:guided.scale
    const frame=Math.min(dt,60/rate,guided.remaining/rate)
    guidedFrame(frame,rate)
    dt-=frame
    continue
   }
   const motion=transit&&!settling?transit.motion:null
   const scale=motion?.scale||1
   const frame=Math.min(dt,60/scale)
   const rate=scale>1?Math.max(1,Math.min(scale,motion.left/frame)):1
   advanceFrame(frame,rate)
   if(pendingMap){
    const {b,point,level,drive}=pendingMap
    if(!emergency||b!==localBody())pendingMap=null
    else if(!vel){
     pendingMap=null
     relocate(point,level,drive)
    }
   }
   dt-=frame
  }
 }
 function advanceFrame(dt,rate){
  // Keep the departure frame through local manoeuvres. Change to the destination
  // frame only on approach and damp the relative drift with station keeping.
  const old=ref.p.clone(),before=target.p.clone(),speed0=vel
  const frameBefore=(station&&holding!==null)||transit?ref.rotation.clone().invert():null
  // Terminal survey legs use the rotating ground frame so the tolerance is
  // independent of the planet's spin rate and the browser's frame interval.
  const ground=site&&mode!=='manual'&&target===ref&&!route.length&&!settling
   ?minus(pos,ref.p).applyQuaternion(ref.rotation.clone().invert()):null
  time+=dt*rate*1000;sys.update(time)
  if(frameBefore)att.premultiply(ref.rotation.clone().multiply(frameBefore)).normalize()
  offset.copy(ref.p).sub(old)
  if(ground)pos.copy(ground).applyQuaternion(ref.rotation).add(ref.p)
  else pos.add(offset)
  if(site&&mode!=='manual')goal.copy(surfaceNormal(site)).applyQuaternion(target.rotation)
  if(holding!==null){
   const n=station?station.clone().applyQuaternion(ref.rotation):minus(pos,ref.p).normalize()
   pos.copy(ref.p).addScaledVector(n,radius(ref,n)+holding)
  }
  if(mode!=='manual'&&target!==ref&&(vel>0||mode==='warp')&&pos.distanceTo(target.p)<Math.max(target.r*6,vel*2,100)){
   carry.copy(offset).sub(minus(target.p,before)).divideScalar(dt)
   ref=target
  }
  if(sys.bodies.length!==bodyCount){
   bodyCount=sys.bodies.length
   sources.length=0
   for(const b of sys.bodies)if(b.gm)sources.push(b)
  }
  surroundings()
  for(let t=dt;t>1e-8;t-=1/40){
   const sub=Math.min(t,1/40)
   if(carry.lengthSq()>1e-10){
    pos.addScaledVector(carry,sub);carry.multiplyScalar(Math.exp(-sub*6))
   }
   step(sub,rate)
  }
  accel=(vel-speed0)/(dt*rate)
  surroundings()
 }
 function repair(){
  if(hull)return
  hull=100;part='';impact.set(0,0,0);turn=0
  release();free=false;pending.length=0;gear=command=vel=0;nearLook=false
  pos.copy(ref.p).addScaledVector(overlook(ref),ref.r+targetHeight(ref,'wide'))
  site=station=mapSite=null
  att.copy(observationView(minus(ref.p,pos)));event('repair')
 }
 function aim(){
  if(!hull)return
  if(guided||transit||mapSite&&holding!==null)return
  if(mode!=='manual')brake()
  if(pos.distanceTo(target.p)>.0001){align=look(minus(target.p,pos));coast=false}
 }
 return {pos,att,tick,hazard,select,start,set,setCap,lever,brake,rotate,drag,repair,aim,inertial,push,relocate,
  land,leaveGuidance,get landing(){return guided},
  hover(input){hoverInput=input},
  orbitRate(){if(guided?.stage==='orbit')fastOrbit=!fastOrbit},
  get nightVision(){return nightVision},set nightVision(value){nightVision=!!value},get gain(){return gain},
  get capGear(){return capGear},get cap(){return throttle(capGear)},
  get emergency(){return emergency},
  get residual(){return mode!=='manual'||holding!==null||emergency?0:free?gravityLevel:Math.max(0,gravityLevel-TRIM)},
  get localBody(){return localBody()},get transfer(){return transit?.plan},
  get timeScale(){return guided?fastOrbit?60:guided.scale:transit&&!settling?transit.motion.scale:1},
  get mapSite(){return transit||holding!==null||guided?.fixed?mapSite:null},
  get mapBody(){return mapBody()},get pendingMap(){return pendingMap},
  get overhead(){return !!(mapSite&&holding!==null&&mode==='manual')},
  get free(){return free},get direction(){return movement},get effort(){return effort},
  get gravity(){return gravityLevel},get field(){return !free&&limit>G0},
  get slip(){return vel>1e-8?movement.angleTo(V(0,0,-1).applyQuaternion(att)):0},
  get stopping(){
   const a=mode==='manual'&&!free&&!command&&!coast?limit:authority(vel,hull<40)
   return {distance:vel*vel/(2*a),seconds:vel/a,field:a>G0}
  },
  get mode(){return mode},get target(){return target},get phase(){return phase},get warp(){return overdrive},
  get progress(){return (legCount-route.length+progress)/(1+legCount)},get shock(){return shock},get bank(){return bank},get hull(){return hull},
  get holding(){return holding!==null},get command(){return mode==='auto'?throttle(gear):command},
  get speed(){return vel},get gear(){return gear},get ref(){return ref},get time(){return time},get stage(){return stage},
  get environment(){return local},get ring(){return ring},get damage(){return part},get thrust(){return accel},
  get shield(){return Math.max(shield,guided?.heat??local?.load??0)},get observation(){return setting},
  get remaining(){return pos.distanceTo(endpoint())},get eta(){
   if(settling)return att.angleTo(observationView(minus(target.p,pos)))/1.05
   if(transit)return transit.motion.wait
   if(detour)return Infinity
   if(mode==='warp')return legTime?Math.max(.1,route.length*1.05+1.6-legTime):Math.max(.1,total+1.85-elapsed)+(route.length?(route.length-1)*1.05+1.6:0)
   if(!gear)return Infinity
   if(capture||gate||route.length)return Infinity
   return Math.max(0,.8-elapsed)+approachProfile(this.remaining,vel,throttle(gear),limit).eta
  }}
}
