import {V,minus,clamp,smooth,deg} from './system.js'
import {terrainHeight,atmosphereAt} from './environment.js'
import {G0} from './drive.js'

// km, seconds. The circular orbit and ballistic arc use a non-rotating
// body-centred frame. Powered final approach and hover use rotating axes.
// Each gate is above the maximum elevation in the corresponding DEM.
const profiles={
 Earth:{orbit:400,entry:120,gate:12,air:true},
 Moon:{orbit:100,entry:45,gate:15,air:false},
 Mars:{orbit:250,entry:90,gate:34,air:true}
}
export const orbitHeight=b=>b?.gm&&b.dem?profiles[b.id]?.orbit:undefined
export const clearance=.25
const toward=(v,goal,step)=>v+clamp(goal-v,-step,step)
const quintic=t=>t*t*t*(10+t*(-15+6*t))
const derivative=t=>30*t*t*(1-t)**2

// Retrograde impulse at apoapsis. Choose a periapsis at the reference
// sphere and solve Kepler's equation only down to the powered entry gate.
export function transferArc(mu,ra,rp,interfaceRadius){
 const a=(ra+rp)/2,e=ra/a-1,n=Math.sqrt(mu/a**3),k=Math.sqrt(1-e*e)
 const end=Math.acos(clamp((interfaceRadius/a-1)/e,-1,1))
 const duration=(end+e*Math.sin(end))/n
 function state(t){
  const m=clamp(t,0,duration)*n
  let u=m
  for(let j=0;j<5;j++)u-=(u+e*Math.sin(u)-m)/(1+e*Math.cos(u))
  const r=a*(1+e*Math.cos(u))
  return {r,angle:Math.atan2(k*Math.sin(u),e+Math.cos(u)),
   radial:-a*a*n*e*Math.sin(u)/r,tangent:a*a*n*k/r}
 }
 return {duration,state,dv:Math.sqrt(mu/ra)-state(0).tangent}
}

// Game heat budget, not a calibrated material model. Velocity in km/s,
// density in kg/m³, ballistic coefficient in kg/m², dynamic pressure in kPa.
export function entryForces(rho,v){
 const pressure=.5*rho*v*v*1000
 return {pressure,drag:pressure/4500,heating:Math.sqrt(rho)*v**3/1.7}
}

export function landing(b,pos,heading=null,realtime=false){
 const {orbit,entry,gate,air}=profiles[b.id]
 const R=b.r+orbit,circular=Math.sqrt(b.gm/R),period=2*Math.PI*R/circular
 const arc=transferArc(b.gm,R,b.r,b.r+entry)
 const normal=minus(pos,b.p).normalize()
 const forward=heading?heading.clone().projectOnPlane(normal):V().crossVectors(b.axis,normal)
 if(forward.lengthSq()<1e-10)forward.crossVectors(Math.abs(normal.x)<.9?V(1,0,0):V(0,1,0),normal)
 forward.normalize()
 const plane=V().crossVectors(normal,forward)
 const planetN=normal.clone(),planetF=forward.clone()
 let r=pos.distanceTo(b.p),start=r,age=0,span=0,stage,angle=0
 let radial=0,tangent=0,heat=0,pressure=0,heating=0,initialSpeed=0
 let desired=clearance,turn=0,braking=false,terrainAssist=false
 const ground=()=>b.r+terrainHeight(b.dem,planetN)
 function begin(next,seconds=Infinity){
  age=0;span=seconds;stage=next
 }
 function capture(){
  start=r
  planetN.copy(normal).applyQuaternion(b.rotation.clone().invert())
  planetF.copy(forward).applyQuaternion(b.rotation.clone().invert())
  begin('capture',Math.max(20,Math.sqrt(6*Math.abs(R-r)/G0)))
 }
 if(heading){
  // Map targets already move with the terrain. A ballistic retro-burn
  // would miss them, so keep zero horizontal speed in rotating axes.
  const inverse=b.rotation.clone().invert()
  planetN.copy(normal).applyQuaternion(inverse)
  planetF.copy(forward).applyQuaternion(inverse)
  begin('vertical')
 }else capture()
 function rotate(theta){
  normal.applyAxisAngle(plane,theta).normalize()
  forward.crossVectors(plane,normal).normalize()
 }
 function localAxes(){
  normal.copy(planetN).applyQuaternion(b.rotation)
  forward.copy(planetF).applyQuaternion(b.rotation)
 }
 function travel(ds){
  const axis=V().crossVectors(planetN,planetF).normalize()
  planetN.applyAxisAngle(axis,ds/r).normalize()
  planetF.crossVectors(axis,planetN).normalize()
 }
 function enter(spin){
  // Subtract local surface velocity before computing aerodynamic loads.
  const airVelocity=V().crossVectors(spin,normal).multiplyScalar(r)
  forward.multiplyScalar(tangent).sub(airVelocity).projectOnPlane(normal)
  initialSpeed=tangent=forward.length()
  forward.normalize()
  const inverse=b.rotation.clone().invert()
  planetN.copy(normal).applyQuaternion(inverse)
  planetF.copy(forward).applyQuaternion(inverse)
  begin('entry')
 }
 function descent(dt){
  const h=r-b.r,above=h-gate
  const fraction=clamp(above/(entry-gate))
  const rho=atmosphereAt(b,h).rho
  const speed=Math.hypot(tangent,radial)
  const forces=entryForces(rho,speed)
  pressure=forces.pressure;heating=forces.heating
  heat+=(heating-heat)*(1-Math.exp(-dt/16))
  // Reduce sink and demand extra retrothrust as the shield heats up.
  const protect=smooth((Math.max(heat,heating)-.38)/.38)
  const sink=Math.min(.46,.065+.009*Math.max(0,above))*(1-.8*protect)
  const cap=initialSpeed*smooth(fraction)*(1-.55*protect)
  const target=toward(tangent,0,forces.drag*dt)
  const next=Math.min(target,Math.max(cap,tangent-(.074+.13*protect)*dt))
  const vertical=toward(radial,-sink,.028*dt)
  travel((next+tangent)*.5*dt)
  r+=(radial+vertical)*.5*dt
  radial=vertical;tangent=next
  if(r<=b.r+gate&&tangent<.0001){tangent=0;begin('final')}
 }
 function finalApproach(dt){
  // Horizontal motion has stopped. Descend vertically above the local DEM.
  const goal=ground()+clearance,d=r-goal
  const cap=stage==='vertical'?.32+Math.max(0,d-12)*.009:.32
  const next=toward(radial,-Math.min(cap,Math.sqrt(.023*Math.max(0,d)),.42*Math.max(0,d)+.0005),.021*dt)
  if(stage==='vertical'&&air){
   const loads=entryForces(atmosphereAt(b,r-b.r).rho,Math.abs(radial))
   pressure=loads.pressure;heating=loads.heating
   heat+=(heating-heat)*(1-Math.exp(-dt/16))
  }
  r=Math.max(goal,r+(radial+next)*.5*dt);radial=next
  if(r<=goal+.000001){r=goal;radial=pressure=heating=0;begin('hover')}
 }
 function hover(dt,input){
  const {thrust=0,lift=0,yaw=0}=input
  const old=tangent
  turn=toward(turn,braking?0:yaw*23*deg,dt*1.5)
  planetF.applyAxisAngle(planetN,-turn*dt).normalize()
  tangent=toward(tangent,braking?0:thrust*.14,dt*(braking?.075:.026))
  desired=clamp(desired+(braking?0:lift)*.055*dt,clearance,5)
  travel((old+tangent)*.5*dt)
  const surface=ground()
  // Scan past the bow/stern. Anticipate rises and bound the whole hull,
  // including when reversing. Never lower the pilot's requested clearance.
  let goal=surface+desired
  const ahead=planetN.clone(),axis=V().crossVectors(planetN,planetF).normalize()
  for(const t of [-.16,.16,.16+Math.abs(tangent)*2,.16+Math.abs(tangent)*5]){
   ahead.copy(planetN).applyAxisAngle(axis,Math.sign(tangent||1)*t/r)
   goal=Math.max(goal,b.r+terrainHeight(b.dem,ahead)+clearance)
  }
  terrainAssist=goal>surface+desired+.012
  const next=toward(radial,clamp((goal-r)*2,-.065,.11),dt*.045)
  r=Math.max(surface+clearance,r+(radial+next)*.5*dt)
  radial=r===surface+clearance&&next<0?0:next
  if(Math.abs(r-goal)<.00001&&Math.abs(next)<.001){r=goal;radial=0}
  if(braking&&tangent===0&&turn===0)braking=false
 }
 function action(){
  if(stage==='orbit'){angle=0;begin('coast',arc.duration);return true}
  if(stage==='hover'&&Math.abs(tangent)<.00001&&Math.abs(radial)<.001){
   turn=0;braking=false;capture();return true
  }
  return false
 }
 function step(seconds,spin,input){
  age+=seconds
  const x=clamp(age/span)
  if(stage==='capture'){
   localAxes()
   r=start+(R-start)*quintic(x);radial=(R-start)*derivative(x)/span
   if(x>=1-1e-10){
    r=R;radial=0;plane.crossVectors(normal,forward).normalize()
    begin('burn',1.5*circular/G0)
   }
  }else if(stage==='burn'){
   const arcAt=t=>circular*span*t**3*(1-.5*t)/R
   rotate(arcAt(x)-arcAt(Math.max(0,(age-seconds)/span)))
   tangent=circular*smooth(x)
   if(x>=1-1e-10){tangent=circular;angle=0;begin('orbit')}
  }else if(stage==='orbit'){
   rotate(seconds*circular/R)
   angle=(angle+seconds*circular/R)%(2*Math.PI)
  }else if(stage==='coast'){
   const p=arc.state(age)
   rotate(p.angle-angle);angle=p.angle
   r=p.r;radial=p.radial;tangent=p.tangent
   if(x>=1-1e-10)enter(spin)
  }else{
   // Integrate powered descent at <= 100 ms of simulation time.
   for(let left=seconds;left>1e-9;left-=.1){
    const dt=Math.min(.1,left)
    if(stage==='entry')descent(dt)
    else if(stage==='vertical')finalApproach(dt)
    else{
     heat*=Math.exp(-dt/16);pressure=heating=0
     if(stage==='final')finalApproach(dt)
     else hover(dt,input)
    }
   }
   localAxes()
  }
 }
 return {normal,forward,period,circular,air,fixed:!!heading,action,step,
  stop(){braking=true},
  get stage(){return stage},get radius(){return r},get radial(){return radial},get tangent(){return tangent},
  get heating(){return heating},get heat(){return heat},get pressure(){return pressure},
  get dv(){return arc.dv},get assist(){return terrainAssist},
  get remaining(){return span-age},
  get scale(){
   if(stage==='capture')return Math.max(1,span/9)
   if(stage==='burn')return span/6
   if(stage==='orbit')return 1
   if(stage==='coast')return arc.duration/14
   if(stage==='entry')return 18
   if(stage==='vertical')return realtime?1:clamp(Math.sqrt(Math.max(0,r-ground()))*5,1,180)
   if(stage==='final')return clamp((r-ground())*3,1,12)
   return 1
  },
  get progress(){
   if(stage==='orbit')return angle/(2*Math.PI)
   if(stage==='entry')return clamp((b.r+entry-r)/(entry-gate))
   if(stage==='vertical')return clamp((start-r)/Math.max(.000001,start-ground()-clearance))
   if(stage==='final')return clamp((b.r+gate-r)/(b.r+gate-ground()-clearance))
   return stage==='hover'?1:clamp(age/span)
  }}
}
