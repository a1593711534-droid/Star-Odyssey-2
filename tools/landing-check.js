import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {system,up,V} from '../src/system.js'
import {flight} from '../src/flight.js'
import {keyboard} from '../src/controls.js'
import {altitude,nightGain,surfaceNormal} from '../src/environment.js'
import {underShip} from '../src/local-route.js'
import {orbitHeight,transferArc,entryForces,clearance} from '../src/landing.js'
const data=name=>fs.readFileSync(new URL('../site/assets/'+name,import.meta.url))
const sys=system(JSON.parse(data('catalog.json')),JSON.parse(data('orbits.json')),new Uint8Array(data('orbits.bin')).buffer)
const b=sys.lookup
const epoch=Date.UTC(2026,11,21,20,13)
sys.update(epoch)
assert.equal(orbitHeight(b.Earth),undefined)
assert.equal(orbitHeight(b.Jupiter),undefined)
b.Earth.dem=new Int8Array(gunzipSync(data('earth-dem.bin')))
b.Moon.dem=new Int8Array(data('lola.bin'))
b.Mars.dem=new Int16Array(new Uint8Array(gunzipSync(data('mola.bin'))).buffer)
const close=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,a+' != '+b)
const getFlight=()=>{sys.update(epoch);return flight(sys,undefined,epoch)}
const force=entryForces(.001,7)
close(entryForces(.001,14).heating,force.heating*8)
close(entryForces(.001,14).drag,force.drag*4)
for(const id of ['Earth','Moon','Mars']){
 const body=b[id],R=body.r+orbitHeight(body),mu=body.gm
 const arc=transferArc(mu,R,body.r,body.r+40)
 const apo=arc.state(0)
 close(arc.state(arc.duration).r,body.r+40)
 for(let i=1;i<=50;i++){
  const p=arc.state(arc.duration*i/50)
  close(p.r*p.tangent,R*apo.tangent)
  close((p.tangent**2+p.radial**2)/2-mu/p.r,apo.tangent**2/2-mu/R)
 }
 for(const dt of [.5,.08]){
  const f=getFlight()
  if(id==='Earth'&&dt===.5){f.select(body,'orbit');f.set(9);f.start('auto')}
  else if(id==='Earth')assert.ok(f.land())
  else {f.select(body,'orbit');f.start('warp')}
  const phases=new Set()
  let peak=0,elapsed=0
  function until(stage){
   for(let i=0;i<180/dt;i++){
    if(f.landing?.stage===stage)return
    f.tick(dt);elapsed+=dt
    if(f.landing){
     phases.add(f.landing.stage)
     assert.ok(altitude(body,f.pos)>=clearance-1e-5,id+' below floor')
     peak=Math.max(peak,f.landing.heat)
    }
   }
   assert.fail(id+' failed to reach '+stage+' in '+f.phase)
  }
  until('orbit')
  const o=f.landing,normal=o.normal.clone(),t=f.time
  close(f.pos.distanceTo(body.p),R)
  close(f.speed,Math.sqrt(mu/R))
  close(f.direction.dot(normal),0)
  f.orbitRate()
  f.tick(o.period/60)
  close((f.time-t)/1000,o.period,.001)
  close(normal.distanceTo(o.normal),0)
  assert.ok(f.land())
  until('hover')
  assert.ok(peak<1&&(id==='Moon'?peak===0:peak>0))
  assert.ok(['burn','orbit','coast','entry','final','hover'].every(x=>phases.has(x)))
  close(up.clone().applyQuaternion(f.att).dot(o.normal),1)
  close(altitude(body,f.pos),clearance,.001)
  assert.equal(f.timeScale,1)
  assert.equal(f.hull,100)
  console.log(id,dt,'s frames, hover after',elapsed.toFixed(2),'s, heat peak',peak.toFixed(4))
  const start=underShip(body,f.pos),heading=o.forward.clone()
  let now=0
  const keys=keyboard(f,{zoom:1},()=>now)
  function hold(code,time){
   keys.change(code,true)
   for(let i=0;i<time*10;i++){now+=100;keys.tick();f.tick(.1);assert.ok(altitude(body,f.pos)>=clearance-1e-5)}
   keys.change(code,false)
  }
  hold('KeyI',5)
  assert.ok(altitude(body,f.pos)>.4)
  hold('KeyW',7)
  assert.ok(start.distanceTo(underShip(body,f.pos))*body.r>.5)
  hold('KeyS',9)
  assert.ok(o.tangent<0)
  hold('KeyD',3)
  assert.ok(o.forward.angleTo(heading)>.6)
  hold('KeyK',12)
  keys.clear();f.brake();f.tick(5)
  close(o.tangent,0)
  assert.ok(f.land())
  until('orbit')
  f.inertial(true)
  assert.equal(f.mode,'manual');assert.ok(f.free)
  close(f.speed,Math.sqrt(mu/R))
  f.tick(2);close(f.pos.distanceTo(body.p),R,.001)
 }
}
// Interruption must immediately cancel accelerated time and not resume the
// old course. Check the manual and map hand-offs as well as the descent.
for(const stage of ['capture','burn','orbit','coast','entry','final','hover']){
 const f=getFlight()
 f.land()
 for(let i=0;i<300&&f.landing?.stage!==stage;i++){
  if(f.landing.stage==='orbit')f.land()
  f.tick(.5)
 }
 assert.equal(f.landing.stage,stage)
 f.tick(.25)
 if(stage==='hover'){
  // Allow the controller to level out over any slope under the stern.
  f.tick(8)
  close(f.speed,0)
  f.leaveGuidance()
  assert.ok(f.holding)
  assert.ok(f.relocate({lat:90,lon:0},'near'))
  assert.ok(f.transfer)
  continue
 }
 f.brake()
 assert.equal(f.timeScale,1)
 assert.equal(f.mode,'manual')
 assert.equal(f.landing,null)
 f.tick(3)
 assert.ok(altitude(b.Earth,f.pos)>.18)
 close(f.speed,0)
}
// Map and orbit are different contracts. A named point is fixed in
// body coordinates. Test both poles and the map seam without comparing
// longitudes at a pole, where every longitude denotes the same place.
for(const [id,lat,lon,access] of [
 ['Earth',90,0,'overhead'],['Earth',-90,113,'surface'],
 ['Moon',45,179.99,'surface'],['Mars',18.4,226,'overhead'],
 ['Earth',23.4,121.4,'orbit']
]){
 const craft=getFlight(),body=b[id],point={lat,lon},pin=surfaceNormal(point)
 const above=()=>craft.overhead&&!craft.transfer
 const hover=()=>craft.landing?.stage==='hover'
 const checkPoint=()=>{
  assert.ok(underShip(body,craft.pos).distanceTo(pin)*body.r<.0001,id+' missed selected point')
  const localUp=craft.pos.clone().sub(body.p).normalize()
  close(localUp.dot(up.clone().applyQuaternion(craft.att)),1)
  close(localUp.dot(V(0,0,-1).applyQuaternion(craft.att)),0,.0007)
 }
 function reach(done){
  for(let i=0;i<700&&!done();i++){
   craft.tick(.2)
   if(craft.landing?.fixed)checkPoint()
  }
  assert.ok(done(),id+' '+lat+' '+craft.phase)
  assert.equal(craft.hull,100)
 }
 if(id!=='Earth'){
  craft.select(body,'wide');craft.start('warp')
  reach(()=>craft.holding&&craft.mode==='manual')
 }
 if(access==='orbit'){
  assert.ok(craft.land());reach(()=>craft.landing?.stage==='orbit')
  craft.orbitRate()
  assert.equal(craft.mapBody,body)
 }
 assert.ok(craft.relocate(point,access==='overhead'?'overhead':'surface'))
 if(access==='overhead'){
  reach(above);checkPoint()
  close(altitude(body,craft.pos),orbitHeight(body))
  assert.ok(craft.land())
 }
 reach(hover);checkPoint()
 close(altitude(body,craft.pos),clearance,.01)
 craft.hover({thrust:1});craft.tick(5)
 assert.ok(underShip(body,craft.pos).distanceTo(pin)*body.r>.1)
 craft.hover({})
 assert.ok(craft.land())
 reach(above);checkPoint()
 close(altitude(body,craft.pos),orbitHeight(body))
 craft.tick(5);checkPoint()
 assert.ok(craft.land());craft.tick(1);craft.brake();craft.tick(3)
 assert.equal(craft.mode,'manual')
 assert.equal(craft.timeScale,1)
 assert.equal(craft.landing,null)
 console.log(id,lat,lon,access,'horizontal flight, pinned descent and return OK')
}
const f=getFlight()
f.nightVision=false;f.tick(.2)
assert.ok(f.gain>0&&f.gain<1)
f.tick(4)
close(nightGain(b.Earth,b.Earth.r,f.gain),0)
f.nightVision=true;f.tick(5)
const gain=()=>nightGain(b.Earth,b.Earth.r,f.gain)
const first=gain()
for(const change of [()=>f.lever(1,.1),()=>f.inertial(true),()=>f.brake(),()=>f.select(b.Moon)]){
 change();close(gain(),first)
}
assert.equal(nightGain(b.Sun,b.Sun.r,1),0)
assert.equal(nightGain(b.Mars,b.Mars.r*4,1),0)
console.log('Orbit, entry, hover controls and optics OK')
