import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {system,deg,up,V} from '../src/system.js'
import {flight} from '../src/flight.js'
import {G0} from '../src/drive.js'
import {surfaceNormal,altitude,ringZone,terrainHeight} from '../src/environment.js'
import {underShip,coordinates,mapPoint,localPlan,localMotion,relativePoint,geoLabel} from '../src/local-route.js'

const data=name=>fs.readFileSync(new URL('../site/assets/'+name,import.meta.url))
const sys=system(JSON.parse(data('catalog.json')),JSON.parse(data('orbits.json')),new Uint8Array(data('orbits.bin')).buffer)
const b=sys.lookup
b.Earth.dem=new Int8Array(gunzipSync(data('earth-dem.bin')))
b.Moon.dem=new Int8Array(data('lola.bin'))
b.Mars.dem=new Int16Array(new Uint8Array(gunzipSync(data('mola.bin'))).buffer)
const epoch=Date.UTC(2026,11,21,14,20)
sys.update(epoch)

assert.deepEqual(mapPoint(.75,.25),{lat:45,lon:90})
for(const point of [{lat:18.4,lon:226},{lat:-13.74,lon:300.8},{lat:0,lon:180},{lat:90,lon:123}]){
 assert.equal(geoLabel(point),geoLabel(coordinates(surfaceNormal(point))))
}
assert.equal(geoLabel({lat:18.4,lon:226}),'18.4°N  134.0°W')
for(const lat of [-90,-82,0,19,90]){
 for(const lon of [-180,-120,0,110,180]){
  const n=surfaceNormal({lat,lon}),p=coordinates(n)
  assert.ok(n.angleTo(surfaceNormal(p))<1e-7)
  for(const key of ['east','west'])assert.ok(Math.abs(n.angleTo(surfaceNormal(relativePoint(p,key)))/deg-30)<1e-6)
  if(Math.abs(lat)===90)for(const {dem} of [b.Earth,b.Moon,b.Mars]){
   assert.equal(terrainHeight(dem,n),terrainHeight(dem,surfaceNormal({lat,lon:0})))
  }
 }
}

// Exercise the same on-demand orbit record format used by the atlas.
const row=JSON.parse(gunzipSync(data('near0.json.gz'))).find(r=>!b['s'+r[0]]&&r[3]>0)
const minor=sys.addMinor(row)
assert.ok(!minor.map)
const f=flight(sys,undefined,epoch)
let trips=0
for(const id of ['Earth','Moon','Mars','Jupiter','Saturn','Phobos','s101955','Sun','s136108','Aegaeon','Titan',minor.id]){
 const body=b[id]
 if(f.ref!==body){
  f.select(body,'wide');f.start('warp')
  assert.equal(f.localBody,null)
  for(let i=0;i<200&&f.mode!=='manual';i++)f.tick(.12)
 }
 for(const [key,level] of [['north','keep'],['south','keep'],['pin','near'],['opposite','near'],['pin','wide']]){
  assert.equal(f.localBody?.id,id)
  const start=f.pos.clone(),current=coordinates(underShip(body,f.pos))
  const point=key==='pin'?{lat:0,lon:-131}:relativePoint(current,key)
  assert.ok(f.relocate(point,level))
  assert.equal(f.pos.distanceTo(start),0)
  const plan=f.transfer
  let progress=0
  for(let i=0;i<540&&f.mode!=='manual';i++){
   const prior=f.att.clone()
   f.tick(.125)
   assert.ok(f.att.angleTo(prior)<.15,id+' camera discontinuity')
   assert.ok(altitude(body,f.pos)>.18,id+' terrain clearance')
   if(body.rings)assert.ok(!(Math.abs(ringZone(body,f.pos)?.height)<.2),id+' ring crossing')
   if(f.transfer){
    assert.ok(f.progress>=progress-1e-8)
    progress=f.progress
   }
  }
  assert.ok(f.holding&&f.mapSite&&f.mode==='manual',id+' '+key+' arrival')
  assert.equal(f.speed,0)
  assert.equal(f.hull,100)
  f.tick(.5)
  assert.ok(underShip(body,f.pos).angleTo(plan.to)<1e-5,id+' '+key+' coordinates')
  const normal=f.pos.clone().sub(body.p).normalize()
  assert.ok(Math.abs(V(0,0,-1).applyQuaternion(f.att).dot(normal))<.0007,id+' bow not level')
  assert.ok(up.clone().applyQuaternion(f.att).dot(normal)>.999999,id+' incorrect roll')
  assert.ok(Math.abs(altitude(body,f.pos)-plan.h)<.001,id+' '+key+' altitude')
  trips++
 }
}

// Check the vector acceleration including curvature and an interrupted burn.
for(const stopAt of [Infinity,.5,.06]){
 const plan=localPlan(minor,f.pos,relativePoint(coordinates(underShip(minor,f.pos)),'opposite'),'keep','realtime')
 const motion=localMotion(plan,up)
 let last=V(),stopped=false,done=false
 for(let i=0;i<1e5;i++){
  if(!stopped&&motion.eta<=plan.duration*(1-stopAt)){motion.stop();stopped=true}
  const s=motion.step(.025)
  assert.ok(s.v<=1+1e-8)
  const v=s.dir.multiplyScalar(s.v)
  assert.ok(v.distanceTo(last)/.025<=G0+1e-7)
  last=v
  if(s.cancelled||s.done){
   assert.ok(v.length()<1e-8)
   assert.equal(s.cancelled,Number.isFinite(stopAt))
   done=true;break
  }
 }
 assert.ok(done)
}
sys.update(epoch)
const g=flight(sys,undefined,epoch)
const north={lat:90,lon:0}
const full=localPlan(b.Earth,g.pos,north,'keep','realtime')
assert.ok(g.relocate(north,'keep','timelapse'))
assert.ok(g.timeScale>1&&g.transfer.playback<20)
assert.equal(g.transfer.duration,full.duration)
for(let i=0;i<180&&g.mode!=='manual';i++){
 g.tick(.2)
 assert.ok(g.speed<=1+1e-8)
}
assert.equal(g.timeScale,1)
assert.ok(g.holding&&g.mapSite&&underShip(b.Earth,g.pos).angleTo(up)<1e-6)
assert.ok(Math.abs((g.time-epoch)/1000-full.duration)<4)
const after=g.time
g.tick(.25)
assert.equal(g.time-after,250)
for(const drive of ['realtime','field','timelapse']){
 assert.ok(g.relocate({lat:0,lon:-45},'keep',drive))
 g.tick(.5)
 g.brake()
 for(let i=0;i<80&&g.mode!=='manual';i++)g.tick(.125)
 assert.ok(g.holding&&g.mode==='manual'&&!g.transfer&&g.mapSite)
 assert.ok(underShip(b.Earth,g.pos).angleTo(surfaceNormal(g.mapSite))<1e-6)
 assert.equal(g.timeScale,1)
 assert.equal(g.speed,0)
}
g.inertial(true)
g.push(0,1,0,.1)
g.tick(.1)
assert.ok(g.free&&g.speed>0)
assert.equal(g.relocate(north),false)
console.log('Local maps:',trips,'arrivals, poles, terrain, rings, streamed orbit, 1 g, time-lapse, braking and inertial controls OK')
