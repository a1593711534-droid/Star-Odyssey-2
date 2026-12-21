import assert from 'node:assert/strict'
import fs from 'node:fs'
import {flight,gearFor,look} from '../src/flight.js'
import {keyboard} from '../src/controls.js'
import {G0,TRIM,gravity,profile,approachProfile,authority} from '../src/drive.js'
import {altitude,radius,targetHeight,ringZone,ringMotion,halfDepth} from '../src/environment.js'
import {system,V,up,deg,C} from '../src/system.js'

const read=name=>fs.readFileSync(new URL('../site/assets/'+name,import.meta.url))
const epoch=Date.UTC(2026,11,21)
const near=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
const sys=system(JSON.parse(read('catalog.json')),JSON.parse(read('orbits.json')),new Uint8Array(read('orbits.bin')).buffer)
sys.update(epoch)
const b=sys.lookup,moons=sys.bodies.filter(o=>o.sat)
assert.equal(moons.filter(o=>o.sizeSource==='JPL').length,46)
assert.equal(moons.filter(o=>o.estimate).length,405)
assert.equal(moons.filter(o=>o.rUnknown).length,9)
assert.equal(moons.filter(o=>o.shape).length,34)
assert.equal(b.Elara.r,39);assert.equal(b.Sycorax.r,75)
assert.equal(b.Moon.r,1737.4);assert.equal(b.Puck.r,81)
assert.equal(b.S2023_S_63.sizeSource,'')
assert.ok(moons.every(o=>o.r>0&&o.r<o.a&&!!o.rUnknown===!o.sizeSource))
for(const o of moons.filter(o=>o.shape)){
 const [x,y,z]=o.shape
 for(const [n,r] of [[V(1,0,0),x],[up.clone(),z],[V(0,0,1),y]]){
  n.applyQuaternion(o.rotation)
  near(radius(o,n),r)
  near(altitude(o,o.p.clone().addScaledVector(n,r+1)),1,2e-6)
 }
}
const empty={lookup:b,bodies:[],ringBodies:[],update(){}}
const ship=()=>flight(empty,undefined,epoch)
const simulate=(f,t,fps)=>{for(let i=0;i<Math.round(t*fps);i++)f.tick(1/fps)}
for(const fps of [10,30,60,144]){
 const f=ship(),origin=f.pos.clone()
 f.set(1);simulate(f,1,fps);near(f.speed,G0)
 simulate(f,14,fps);near(f.speed,500/3600)
 near(f.stopping.distance,.98352258196)
 near(f.stopping.seconds,14.162725,1e-5)
 const from=f.pos.clone()
 near(from.distanceTo(origin),15*f.speed-f.stopping.distance,3e-5)
 f.brake();simulate(f,1,fps);near(f.speed,500/3600-G0)
 simulate(f,14,fps);near(f.speed,0)
 near(f.pos.distanceTo(from),.98352258196,3e-5)
 const g=ship()
 g.inertial(true)
 g.push(0,0,1,1);simulate(g,1,fps);near(g.speed,G0)
 const direction=g.direction.clone(),start=g.pos.clone()
 g.rotate(90*deg,0);simulate(g,2,fps)
 near(g.slip,90*deg);near(g.speed,G0)
 near(g.pos.distanceTo(start.addScaledVector(direction,G0*2)),0,2e-5)
 g.push(0,0,1,1);simulate(g,1,fps)
 near(g.slip,45*deg);near(g.speed,Math.SQRT2*G0)
 g.inertial(false);simulate(g,.5,fps);near(g.speed,Math.SQRT2*G0)
 g.set(gearFor(.1));g.tick(.025)
 assert.ok(g.slip>44*deg)
 assert.ok(g.speed<=Math.SQRT2*G0+.025*G0)
}
let ms=0
const f=ship(),ctl=keyboard(f,{zoom:1},()=>ms)
f.inertial(true);ctl.change('KeyS',true);ms=10;ctl.change('KeyS',false);ms=50;ctl.tick();f.tick(.05)
near(f.speed,G0*.01);near(f.slip,Math.PI,1e-7)
ctl.change('KeyX',true);ms+=1000/4;ctl.tick();f.tick(.25);ctl.clear()
const lateral=f.speed
assert.ok(lateral>G0*.25)
ms+=100;ctl.tick();f.tick(.1);near(f.speed,lateral)
f.brake();f.tick(.5);near(f.speed,0);assert.ok(!f.free)
const earth=b.Earth,p=earth.p.clone().add(V(7000,0,0))
near(gravity([earth],p,earth).x,-398600.435507/7000**2)
// With no atmosphere, a 7000 km geocentric radius overloads continuous
// trim. A drifting ship must retain all of the residual impulse.
for(const fps of [10,60,144]){
 const ship=flight({...empty,bodies:[earth]},undefined,epoch)
 ship.tick(1);near(ship.speed,0)
 ship.pos.copy(p)
 simulate(ship,2,fps)
 const excess=earth.gm/7000**2-TRIM
 near(ship.residual,excess,1e-8);near(ship.speed,2*excess,1e-8)
 near(p.distanceTo(ship.pos),2*excess,3e-6)
 ship.brake();ship.tick(1);near(ship.residual,0);near(ship.speed,0)
 ship.inertial(true);ship.tick(1);near(ship.speed,earth.gm/7000**2,3e-8)
}
for(const fps of [10,30,60,144]){
 const craft=ship()
 let clock=0
 const keys=keyboard(craft,{zoom:1},()=>clock)
 craft.setCap(9);craft.tick(.5);near(craft.speed,0)
 keys.change('KeyW',true)
 for(let i=1;i<=fps*8;i++){
  clock=i*1000/fps;keys.tick();craft.tick(1/fps)
  assert.ok(craft.speed<=C+1e-7)
 }
 near(craft.speed,C,1e-6)
 keys.clear();craft.setCap(1);craft.tick(.025)
 assert.ok(craft.speed<C&&craft.speed>0.99*C)
 craft.tick(8);near(craft.speed,500/3600)
}
const g=flight(sys,undefined,epoch)
g.inertial(true);g.tick(.1)
assert.ok(g.gravity>.00127&&g.gravity<.00131)
assert.ok(g.direction.dot(earth.p.clone().sub(g.pos).normalize())>.99999)
g.brake();g.tick(1);near(g.speed,0)
// A moving body crosses the flight line from the side. A snapshot-only
// range check would miss this until contact.
const crossing={id:'crossing',p:V(),velocity:V(),r:.12,axis:up}
const sim={...empty,bodies:[crossing]}
const c=flight(sim,undefined,epoch)
const side=V(1,0,0).applyQuaternion(c.att)
const v=c.direction.clone().multiplyScalar(.1)
crossing.p.copy(c.pos).addScaledVector(v,45).addScaledVector(side,2)
c.set(gearFor(.1));c.tick(11)
crossing.p.copy(c.pos).addScaledVector(v,20).addScaledVector(side,2)
crossing.velocity.copy(b.Earth.velocity)
assert.equal(c.hazard(),null)
crossing.velocity.addScaledVector(side,-.1)
const warning=c.hazard()
assert.equal(warning.b,crossing);assert.ok(warning.seconds>17&&warning.seconds<20)
crossing.velocity.addScaledVector(side,.2);assert.equal(c.hazard(),null)
const fast=ship()
fast.set(gearFor(C));fast.tick(8);near(fast.speed,C,1e-6)
const mark=fast.pos.clone(),stop=fast.stopping
fast.brake();fast.tick(1)
assert.ok(fast.speed>0&&fast.speed<C)
near(fast.stopping.seconds,stop.seconds-1,1e-6)
fast.tick(7);near(fast.speed,0)
near(mark.distanceTo(fast.pos),stop.distance,.0001)
for(const [km,cap] of [[.1,.1],[50,.5],[385000,C],[1e8,C],[1e9,5*C]]){
 const a=authority(cap),{eta}=profile(km,0,cap,a)
 let v=0,left=km,t=0,peak=0
 while(t<eta+1&&left>1e-10){
  const p=profile(left,v,cap,a,.025)
  assert.ok(Math.abs(p.v-v)<=a*.025+1e-7)
  assert.ok(p.ds>=0&&p.v<=cap+1e-7)
  v=p.v;left-=p.ds;t+=.025;peak=Math.max(v,peak)
 }
 near(t,eta,.02501);near(left,0,.000001);near(v,0,.00001)
 assert.ok(peak>0)
}
// A high-speed approach must slow before the final video frame, even on
// short legs which never reach cruise. Low-speed manoeuvres stay at 1 g.
for(const [km,cap] of [[.1,.1],[50,10],[385000,C],[1e8,C],[1e9,5*C]]){
 const a=authority(cap)
 let v=0,left=km
 for(let i=0;i<50000&&left>.0006;i++){
  const p=approachProfile(left,v,cap,a,.025)
  assert.ok(Math.abs(p.v-v)<=a*.025+1e-7)
  assert.ok(p.ds>=0&&p.v<=cap+1e-7)
  left-=p.ds;v=p.v
 }
 assert.ok(Math.abs(left)<=.0006&&v<.2,'bounded terminal burn')
}
// The bow reaches the sampled ring before the centre crosses the plane.
const saturn={...b.Saturn,axis:up.clone(),p:V(),velocity:b.Earth.velocity.clone()}
const iceShip=flight({...empty,bodies:[saturn],ringBodies:[saturn]},undefined,epoch)
iceShip.pos.set(108000,.16,0)
iceShip.att.copy(look(V(0,-1,0),V(0,0,1)))
iceShip.set(1);iceShip.tick(.8);assert.equal(iceShip.hull,100)
iceShip.tick(.4)
assert.ok(iceShip.pos.y>.15&&iceShip.hull<100)
assert.match(iceShip.damage,/艦首/)
const zone=ringZone(saturn,V(108000,.092,0))
near(halfDepth(saturn),.005)
near(ringMotion(zone,saturn,up,0).length(),Math.sqrt(saturn.gm/108000))
const ice={id:'ice',parent:saturn,p:V(108000,.092,0),a:108000}
near(ringMotion(zone,ice,up,0).length(),0)
assert.ok(ringZone(saturn,V(119500,0,0)).density<zone.density*.05)
for(const id of ['Phobos','Io','Atlas','Aegaeon','Sycorax','S2023_S_63']){
 sys.update(epoch)
 const craft=flight(sys,undefined,epoch)
 craft.select(b[id],'near');craft.start('warp')
 for(let i=0;i<180&&craft.mode==='warp';i++)craft.tick(.1)
 assert.equal(craft.ref.id,id)
 near(altitude(b[id],craft.pos),targetHeight(b[id],'near'),.001)
 assert.equal(craft.hull,100)
}
console.log('Thrust, braking, coasting, gravity, approach profiles, satellite sizes and flybys passed')
