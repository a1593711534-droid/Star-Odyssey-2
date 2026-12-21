import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {V,system,AU,LY,C,minus} from '../src/system.js'
import {altitude,targetHeight,sample,fluid} from '../src/environment.js'
import {flight,throttle} from '../src/flight.js'
let get=n=>fs.readFileSync(new URL('../site/assets/'+n,import.meta.url))
// Read the actual exported metre bounds, not a nominal scale from the design.
for(const [name,expected] of [['Odyssey',[140.4,74.74,300]],['Cockpit',[24,8.62,22.08]]]){
 const buf=get(name+'.glb')
 const gltf=JSON.parse(buf.subarray(20,20+buf.readUInt32LE(12)))
 const points=gltf.meshes.flatMap(m=>m.primitives.map(p=>gltf.accessors[p.attributes.POSITION]))
 const dims=[0,1,2].map(i=>Math.max(...points.map(a=>a.max[i]))-Math.min(...points.map(a=>a.min[i])))
 assert.ok(expected.every((x,i)=>Math.abs(dims[i]-x)<.02))
 console.log(name,'metres',dims.map(x=>+x.toFixed(2)))
}
let sys=system(JSON.parse(get('catalog.json')),JSON.parse(get('orbits.json')),new Uint8Array(get('orbits.bin')).buffer)
sys.update(Date.UTC(2026,11,21))
let f=flight(sys,undefined,Date.UTC(2026,11,21)),b=sys.lookup
b.Earth.dem=new Int8Array(gunzipSync(get('earth-dem.bin')))
b.Moon.dem=new Int8Array(get('lola.bin'))
b.Mars.dem=new Int16Array(new Uint8Array(gunzipSync(get('mola.bin'))).buffer)
assert.ok(Math.abs(LY/C-31557600)<1e-6)
assert.ok(Math.abs(LY/throttle(1)/31557600-2158505.6976)<1)
assert.equal(throttle(9),C)
assert.equal(throttle(13),5*C)
assert.equal(sys.bodies.filter(a=>a.sat).length,460)
assert.ok(sys.bodies.every(a=>Number.isFinite(a.p.length())))
assert.ok(Math.abs(b.Earth.p.length()/AU-1)<.02)
assert.ok(Math.abs(b.Moon.p.distanceTo(b.Earth.p)-384400)<30000)
for(let id of ['Moon','Mars','Saturn','ice','cassini','Titan','Jupiter','Sun','s1P','s101955','oort','year','Earth']){
 f.select(b[id]); f.start('warp')
 for(let i=0;i<150&&f.mode!='manual';i++)f.tick(.1)
 console.log(id, f.mode, f.pos.distanceTo(b[id].p),f.hull)
 assert.equal(f.mode,'manual')
 assert.equal(f.ref,b[id])
 assert.ok(Math.abs(altitude(b[id],f.pos)-targetHeight(b[id],'wide'))<.003,id+' arrival')
 assert.equal(f.hull,100)
}
f.select(b.Moon); f.set(9); f.start('auto')
for(let i=0;i<350&&f.mode!='manual';i++)f.tick(.1)
assert.equal(f.mode,'manual')
assert.equal(f.ref,b.Moon)
f.aim();f.set(13)
for(let i=0;i<35;i++)f.tick(.1)
assert.ok(f.hull<100)
assert.ok(f.pos.distanceTo(b.Moon.p)>b.Moon.r-10)
for(let n=0;n<12&&f.hull;n++){
 f.aim(); f.set(9)
 for(let i=0;i<22;i++)f.tick(.1)
}
assert.equal(f.hull,0)
f.repair()
assert.equal(f.hull,100)
assert.equal(f.mode,'manual')
f.select(b.Mars);f.start('warp');f.tick(.25);f.brake();f.tick(.45)
assert.equal(f.speed,0)
assert.equal(f.mode,'manual')
f.set(1);f.tick(1)
assert.ok(Math.abs(f.speed-.00980665)<1e-8)
f.tick(14)
const origin=minus(f.pos,f.ref.p)
for(let i=0;i<10;i++)f.tick(.1)
const flown=origin.distanceTo(minus(f.pos,f.ref.p))
assert.ok(Math.abs(flown-500/3600)<1e-5,'500 km/h should be 138.89 metres per second')
sys.update(Date.UTC(2031,0,1))
assert.ok(sys.bodies.every(a=>Number.isFinite(a.p.length())))
console.log('Navigation, impact, repair, abort, cruise and fallback checks passed')
const epoch=Date.UTC(2026,11,21)
function launch(id,choice,gear=0,mode='auto'){
 sys.update(epoch)
 const ship=flight(sys,undefined,epoch)
 ship.select(b[id],choice);ship.set(gear);ship.start(mode)
 return ship
}
let parked=launch('Mars','wide')
parked.tick(1)
assert.equal(parked.gear,0);assert.equal(parked.speed,0)
parked.set(1);parked.tick(2)
assert.ok(parked.speed>0&&parked.speed<.013)
parked.tick(14)
assert.equal(parked.speed,500/3600)
parked.start('auto');assert.equal(parked.mode,'manual')
const cruise=parked.speed
parked.start('auto');assert.equal(parked.speed,cruise)
parked.set(0);parked.tick(1);assert.ok(parked.speed>0);parked.tick(15);parked.start('auto');parked.start('auto')
assert.equal(parked.gear,0);assert.equal(parked.speed,0)
const changing=launch('Venus','wide',7)
for(let i=0;i<120;i++)changing.tick(.1)
assert.equal(changing.speed,.1*C)
changing.set(13);changing.tick(.025)
assert.ok(changing.speed>.1*C&&changing.speed<.12*C)
for(let g of [13,9,1]){
 changing.set(g)
 for(let i=0;i<75;i++)changing.tick(.1)
 assert.equal(changing.speed,throttle(g))
}
for(let id of ['Earth','Moon','Mars','Jupiter','Saturn','Sun','Titan','Venus','s101955']){
 let ship=launch(id,'near',0,'warp')
 for(let i=0;i<120&&ship.mode!=='manual';i++)ship.tick(.1)
 let h=altitude(b[id],ship.pos)
 console.log('close approach',id,h,ship.phase)
 assert.equal(ship.mode,'manual')
 assert.equal(ship.ref,b[id])
 assert.ok(Math.abs(h-targetHeight(b[id],'near'))<.003)
}
for(let id of ['Earth','Moon']){
 const low=launch(id,1,9,'warp')
 for(let i=0;i<150&&low.mode!=='manual';i++)low.tick(.1)
 assert.equal(low.ref,b[id]);assert.ok(low.holding)
 low.tick(.5)
 assert.ok(Math.abs(altitude(b[id],low.pos)-1)<.001,id+' custom height')
}
for(let phase of [.4,2.6,4.7,6.2]){
 let ship=launch('Saturn','wide',0,'warp')
 for(let i=0;i<Math.round(phase*10);i++)ship.tick(.1)
 const start=ship.pos.clone(),before=ship.speed
 ship.brake()
 assert.equal(ship.speed,before)
 assert.ok(start.equals(ship.pos))
 ship.tick(.6)
 assert.equal(ship.mode,'manual');assert.equal(ship.speed,0)
 assert.ok(Number.isFinite(ship.pos.length()))
}
for(let id of ['Earth','Moon','Jupiter','Sun']){
 const ship=launch(id,5,0,'warp')
 for(let i=0;i<150&&ship.mode!=='manual';i++)ship.tick(.1)
 assert.ok(Math.abs(altitude(b[id],ship.pos)-5)<.001)
 ship.aim();ship.tick(12);ship.set(2)
 let deepest=5
 for(let i=0;i<1520;i++){
  ship.tick(.025)
  deepest=Math.min(deepest,altitude(b[id],ship.pos))
 }
 console.log('medium',id,deepest,ship.hull)
 if(fluid(b[id])){assert.equal(ship.hull,100);assert.ok(deepest<0)}
 else{assert.ok(ship.hull<100);assert.ok(deepest>0&&deepest<.3);assert.ok(altitude(b[id],ship.pos)<2)}
 if(id==='Moon')assert.equal(ship.environment.rho,0)
 if(id==='Earth')assert.ok(ship.environment.rho>0)
}
for(let fps of [10,30,60]){
 for(let id of ['Mars','Jupiter','Venus','Saturn','Neptune']){
  let ship=launch(id,'wide',13)
  for(let i=0;i<40*fps;i++)ship.tick(1/fps)
  console.log(fps,id,ship.phase,ship.speed/C)
  assert.equal(ship.speed,5*C)
  assert.equal(ship.hull,100)
 }
}
if(process.argv.includes('--full')){
 for(let id of ['Venus','Mars','Jupiter','Saturn','Neptune']){
  const ship=launch(id,'wide',13)
  for(let i=0;i<8000&&ship.mode!=='manual';i++)ship.tick(.5)
  console.log('full',id,(ship.time-epoch)/1000,ship.phase,ship.remaining)
  assert.equal(ship.mode,'manual');assert.equal(ship.ref,b[id]);assert.equal(ship.hull,100)
  assert.ok(ship.remaining<.001)
 }
}
