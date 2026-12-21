import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {system,V,C,AU,deg,speed,minorPosition} from '../src/system.js'
import {flight,gearFor,throttle} from '../src/flight.js'
import {keyboard,adjustSpeed,steerAxis} from '../src/controls.js'
import {bearing,closest,place} from '../src/nearby.js'
import {proximity} from '../src/proximity.js'

const near=(a,b,e=1e-8)=>assert.ok(Math.abs(a-b)<e,a+' vs '+b)
const read=n=>fs.readFileSync(new URL('../site/assets/'+n,import.meta.url))
const sys=system(JSON.parse(read('catalog.json')),JSON.parse(read('orbits.json')),new Uint8Array(read('orbits.bin')).buffer)
const epoch=Date.UTC(2026,11,21)
sys.update(epoch)
const f=flight(sys,undefined,epoch)
let now=0
const ctl=keyboard(f,{zoom:1},()=>now)
const tap=code=>{ctl.change(code,true);ctl.change(code,false)}
const wait=dt=>{now+=dt*1000;ctl.tick();f.tick(dt)}
const hold=(code,dt)=>{
 ctl.change(code,true)
 for(let i=0;i<dt*20;i++)wait(.05)
 ctl.change(code,false)
}
near(f.cap*3600,500)
f.setCap(gearFor(275/3600));wait(.5)
near(f.command,0);near(f.speed,0)
tap('BracketRight');near(f.cap*3600,500)
tap('BracketLeft');hold('KeyW',.5);near(f.speed,0)
tap('BracketRight')
hold('KeyW',1);near(f.speed,.00980665)
wait(.4);near(f.speed,.00980665)
ctl.change('ShiftLeft',true);hold('KeyS',.5);ctl.clear()
near(f.speed,.00980665*.95)
hold('KeyW',15);near(f.speed*3600,500)
tap('BracketRight');wait(.4);near(f.speed*3600,500)
f.setCap(13);wait(.2);near(f.speed*3600,500)
hold('KeyS',2);near(f.speed,500/3600-.00980665*2)
wait(.3);near(f.speed,500/3600-.00980665*2)
f.setCap(gearFor(100/3600));wait(.1);assert.ok(f.speed>f.cap)
f.tick(12);near(f.speed*3600,100)
hold('KeyS',4);near(f.speed,0)
f.brake();near(f.cap*3600,100)
ctl.change('KeyW',true);now+=8;ctl.change('KeyW',false);wait(.05)
near(f.speed,.00980665*.008)
f.brake();wait(.1)
for(const v of [5/3600,50/3600,500/3600,1,1.025,10,100,1000,.01*C,.1*C,C,3.912*C,5*C]){
 for(const delta of [.1,1]){
  const down=adjustSpeed(v,-delta)
  if(down>0)near(adjustSpeed(throttle(gearFor(down)),delta),v)
  const up=adjustSpeed(v,delta)
  if(up<5*C)near(adjustSpeed(throttle(gearFor(up)),-delta),v)
 }
}
assert.equal(speed(adjustSpeed(1,-1)),'3,550 km/h')
assert.equal(speed(adjustSpeed(1,.1)),'1.005 km/s')
assert.equal(speed(adjustSpeed(.01*C,.1)),'0.0101 c')
near(adjustSpeed(0,-1),0);near(adjustSpeed(5*C,1),5*C)
function steer(fps,code,fine=false){
 let t=0,angle=0,command=0
 const input=keyboard({mode:'manual',hull:100,rotate(dx){angle+=dx/deg},
  lever(input,dt){command+=input*dt*.00980665}},{zoom:1},()=>t)
 if(fine)input.change('ShiftLeft',true)
 input.change(code,true);input.change('KeyW',true)
 for(let i=1;i<=fps;i++){t=1000*i/fps;input.tick()}
 const held=angle
 input.change(code,false);input.change('KeyW',false)
 for(let i=1;i<=fps;i++){t=1000+1000*i/fps;input.tick()}
 return {held,angle,command}
}
const sample=steer(60,'KeyD')
assert.ok(sample.held>7.5&&sample.held<7.7&&sample.angle-sample.held<2.2)
for(const fps of [10,30,60,144]){
 const left=steer(fps,'KeyA'),fine=steer(fps,'KeyD',true)
 near(left.held,-sample.held);near(left.angle,-sample.angle,1e-5)
 near(left.command,sample.command);near(fine.angle,sample.angle*.22,1e-5)
}
// Reversing direction must have the same integral across the zero crossing.
const reversed=steerAxis(30,-30,.18)
let rate=30,angle=0
for(let k=0;k<18;k++){
 const step=steerAxis(rate,-30,.01)
 rate=step.rate;angle+=step.angle
}
near(angle,reversed.angle);near(rate,reversed.rate)
const mock={lookup:sys.lookup,bodies:[],ringBodies:[],update(){}}
const burn=flight(mock)
burn.set(13)
for(let i=0;i<20;i++){
 burn.tick(.1)
 burn.set(gearFor(adjustSpeed(burn.command,-1)),'hold')
}
assert.ok(burn.speed>C&&burn.speed<burn.command)
console.log('One second of D, then release',sample.held,sample.angle,'degrees, W',speed(sample.command))
for(const [w,h] of [[1536,864],[390,844],[844,390]]){
 const back=bearing({x:-.4,y:.4,ahead:false},w,h)
 assert.ok(back.away&&back.x<w/2&&back.y<h/2)
 near(back.angle,Math.atan2(-h,-w))
 const center=bearing({x:0,y:0,ahead:true},w,h)
 assert.ok(!center.away);near(center.x,w/2);near(center.y,h/2)
 const bottom=bearing({x:0,y:-2,ahead:true},w,h)
 near(bottom.y,h-27)
 for(const p of [bottom,back,center,bearing({x:0,y:0,ahead:false},w,h)]){
  const taken=[{left:15,right:w-15,top:h-90,bottom:h-18}]
  for(let i=0;i<5;i++){
   const {rect}=place(p,w,h,i?w<=720||h<520?110:136:52,taken,!i)
   assert.ok(rect.left>=0&&rect.right<=w&&rect.top>=0&&rect.bottom<=h)
   for(const r of taken.slice(0,-1))assert.ok(rect.left>=r.right||rect.right<=r.left||rect.top>=r.bottom||rect.bottom<=r.top)
  }
 }
}
const bounds=JSON.parse(fs.readFileSync(new URL('../src/bounds.json',import.meta.url)))
const files=fs.readdirSync(new URL('../site/assets/',import.meta.url)).filter(n=>n.endsWith('.json.gz'))
assert.deepEqual(Object.keys(bounds).sort(),files.sort())
const allRows=file=>JSON.parse(gunzipSync(read(file)))
let requests=0
const search=proximity(bounds,file=>{requests++;return allRows(file)})
const pos=f.pos,tt=sys.tt
const known=closest(sys.bodies,pos,f.target)
const query={pos:pos.toArray(),tt,limit:known[3].d,ignore:f.target.id}
const result=await search(query),loaded=requests
assert.ok(!result.partial&&loaded<files.length&&result.rows.length>=4)
const ignore='s'+result.rows[0][0]
const cached=await search({...query,tt:tt+21/86400,ignore})
assert.equal(requests,loaded)
const moved=V(2.63*AU,0,0)
const belt=await search({pos:moved.toArray(),tt,limit:Infinity})
const samples=[[result,tt,pos,'Earth'],[cached,tt+21/86400,pos,ignore],[belt,tt,moved,null]]
const best=samples.map(()=>[])
let count=0
for(const file of files){
 const [lo,hi]=bounds[file]
 for(const sb of allRows(file)){
  count++
  const r=Math.abs(sb[3])||1
  assert.ok(sb[5]*(1-sb[6])-r/AU>=lo&&sb[5]*(1+sb[6])+r/AU<=hi)
  for(const [i,[,t,p,skip]] of samples.entries()){
   if(skip==='s'+sb[0])continue
   const d=minorPosition(sb,t).distanceTo(p)-r,list=best[i]
   if(list.length===8&&d>=list[7].d)continue
   list.push({id:sb[0],d});list.sort((a,b)=>a.d-b.d);if(list.length>8)list.pop()
  }
 }
}
for(const [i,[res]] of samples.entries())assert.deepEqual(res.rows.map(r=>r[0]),best[i].map(x=>x.id))
const before=sys.bodies.length
const ranked=closest([...sys.bodies,...result.rows.map(r=>sys.addMinor(r,true))],pos,f.target)
assert.equal(sys.bodies.length,before)
assert.ok(ranked.every(({b})=>b!==f.target&&!b.region)&&ranked.some(({b})=>b.id==='Moon'))
const selected=sys.addMinor(result.rows[0])
assert.equal(sys.bodies.length,before+1)
f.select(selected);f.aim()
assert.equal(f.mode,'manual')
f.set(0);f.tick(1);f.start('auto');tap('KeyW');f.tick(3);near(f.speed*3600,50)
f.brake();f.tick(1);f.start('warp')
for(let i=0;i<150&&f.mode==='warp';i++)f.tick(.1)
assert.equal(f.ref,selected);assert.equal(f.hull,100)
console.log('Radar matches exhaustive search of',count,'records, Earth loads',loaded,'of',files.length,'chunks. Lock and warp OK.')
