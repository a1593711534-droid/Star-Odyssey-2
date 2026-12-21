import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {V,minus,system,deg} from '../src/system.js'
import {flight} from '../src/flight.js'
import {altitude,sample,surfaceNormal,surveyFor,targetHeight,terrainHeight} from '../src/environment.js'

const data=name=>fs.readFileSync(new URL('../site/assets/'+name,import.meta.url))
const sys=system(JSON.parse(data('catalog.json')),JSON.parse(data('orbits.json')),new Uint8Array(data('orbits.bin')).buffer)
const b=sys.lookup
b.Moon.dem=new Int8Array(data('lola.bin'))
b.Earth.dem=new Int8Array(gunzipSync(data('earth-dem.bin')))
b.Mars.dem=new Int16Array(new Uint8Array(gunzipSync(data('mola.bin'))).buffer)
assert.equal(b.Mars.dem.length,2880*1440)
const height=(lat,lon)=>terrainHeight(b.Mars.dem,surfaceNormal({lat,lon}))
// Reference radial offsets, not elevations above the Martian areoid.
assert.ok(Math.abs(height(18.4,226)-26.68)<.01)
assert.ok(Math.abs(height(-43,70)+8.6)<.01)
assert.ok(Math.abs(height(0,180)-height(0,-180))<1e-8)
for(const region of ['olympus','valles'])assert.equal(data(region+'.webp').toString('ascii',8,12),'WEBP')

const epoch=Date.UTC(2026,11,21,8)
function launch(){
 sys.update(epoch)
 return flight(sys,undefined,epoch)
}
function visit(f,id,choice,mode,frame=1/30){
 const target=b[id],site=surveyFor(target,choice)
 const inbound=minus(f.pos,target.p).normalize()
 const h=targetHeight(target,choice)
 f.select(target,choice)
 if(mode==='auto')f.set(id==='Moon'?9:13)
 f.start(mode)
 let min=Infinity,lastRotation=0,peakBearing=0
 for(let i=0;i<8000&&f.mode!=='manual';i++){
  const dt=mode==='auto'&&f.remaining>2e6?.5:frame
  const prior=f.att.clone()
  const progress=f.progress
  f.tick(dt)
  if(site)assert.ok(f.progress>=progress-.001,id+' survey progress regressed')
  lastRotation=prior.angleTo(f.att)
  assert.ok(lastRotation<=1.55*dt+1e-6,id+' attitude discontinuity')
  min=Math.min(min,altitude(target,f.pos))
  if(f.remaining<1e5&&f.speed>0&&f.progress>.5){
   const forward=V(0,0,-1).applyQuaternion(f.att)
   peakBearing=Math.max(peakBearing,forward.angleTo(minus(target.p,f.pos))/deg)
  }
 }
 assert.equal(f.mode,'manual',id+' '+choice+' '+f.phase)
 assert.equal(f.ref.id,id)
 assert.equal(f.hull,100)
 assert.ok(f.holding)
 assert.equal(f.speed,0)
 assert.equal(f.progress,1)
 assert.ok(Math.abs(altitude(target,f.pos)-h)<.001)
 assert.ok(min>=h-.001,id+' overshoot')
 if(site){
  f.tick(.5)
  const normal=surfaceNormal(site).applyQuaternion(target.rotation)
  assert.ok(minus(f.pos,target.p).normalize().angleTo(normal)<1e-6)
 }else{
  assert.ok(minus(f.pos,target.p).normalize().dot(inbound)>0)
  assert.ok(peakBearing<90,id+' target moved behind ship')
 }
 console.log(mode,id,choice,'minimum height',min.toFixed(4),'last turn (deg)',(lastRotation/deg).toFixed(6))
}
const returning=launch()
visit(returning,'Mars','wide','warp')
visit(returning,'Earth','wide','auto',1/60)
for(const step of [1/10,1/60])for(const choice of ['wide','near'])visit(launch(),'Moon',choice,'auto',step)
for(const mode of ['auto','warp']){
 visit(launch(),'Io','pele',mode)
 visit(launch(),'Enceladus','jets',mode)
 visit(launch(),'Mars','olympus',mode)
 visit(launch(),'Mars','valles',mode)
 visit(launch(),'Jupiter','north',mode)
 visit(launch(),'Saturn','north',mode)
}
const close=launch()
visit(close,'Mars','near','warp')
close.aim();close.tick(12);close.set(2)
for(let i=0;i<800&&close.hull===100;i++)close.tick(.1)
assert.ok(close.hull<100&&altitude(b.Mars,close.pos)>0,'Martian ground contact')
const j=launch()
visit(j,'Jupiter','near','warp')
assert.ok(j.environment.storm>0)
assert.ok(sample(b.Jupiter,j.pos,V(),2.1).lightning>0)
assert.equal(sample(b.Jupiter,b.Jupiter.p.clone().addScaledVector(b.Jupiter.axis,b.Jupiter.r+500),V(),2.1).storm,0)
console.log('Continuous arrival, survey coordinates, MOLA and storm checks passed')
