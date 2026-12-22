// Optional WebGL regression. Run from the project root with Edge and
// playwright-core installed. Use an in-memory bundle, never a debug global
// in the production page. Freeze the time, camera and position for each pair.
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
const entry=`
import {system,deg} from './src/system.js'
import {flight} from './src/flight.js'
import {keyboard} from './src/controls.js'
import {createView} from './src/view.js'
import {surveys,altitude} from './src/environment.js'
import {coordinates} from './src/local-route.js'
const get=async(file,method='json')=>(await fetch('assets/'+file))[method]()
const sys=system(await get('catalog.json'),await get('orbits.json'),await get('orbits.bin','arrayBuffer'))
for (const [name,file,grid] of [['Earth','earth-dem.bin',Int8Array],['Moon','lola.bin',Int8Array],['Mars','mola.bin',Int16Array]]){
 let raw=await get(file,'arrayBuffer')
 if(new Uint8Array(raw)[0]===31)raw=await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 sys.lookup[name].dem=new grid(raw)
}
const epoch=Date.UTC(2026,11,21,20,13,0)
sys.update(epoch)
let f=flight(sys,undefined,epoch)
const canvas=document.querySelector('canvas')
const gl=canvas.getContext('webgl2',{alpha:false,antialias:true})
const view=await createView(canvas,sys,new Proxy({},{get:(_,k)=>f[k]}))
function finish(){
 for(let i=0;i<2000&&f.mode!=='manual';i++)f.tick(.16)
 if(!f.holding)throw Error('failed arrival '+f.target.id+' '+f.phase)
 f.tick(.2)
}
function measure(){
 view.draw(0)
 const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
 const x=Math.floor(.365*w),y=Math.floor(.46*h),dx=Math.floor(.24*w),dy=Math.floor(.11*h)
 const data=new Uint8Array(dx*dy*4)
 gl.readPixels(x,y,dx,dy,gl.RGBA,gl.UNSIGNED_BYTE,data)
 let sum=0
 for(let k=0;k<data.length;k+=4)sum+=.2126*data[k]+.7152*data[k+1]+.0722*data[k+2]
 const n=f.pos.clone().sub(f.ref.p).normalize()
 return {luma:+(sum/(dx*dy)).toFixed(2),holding:f.holding,light:f.mapSite?.light??null,setting:f.observation,solarElevation:+(Math.asin(n.dot(f.pos.clone().negate().normalize()))/deg).toFixed(2),height:+altitude(f.ref,f.pos).toFixed(4),speed:f.speed,command:f.command,gravity:+(f.gravity*1000).toFixed(3)}
}
window.trial=async ([body,key,access,action,light=true,cab=false])=>{
 sys.update(epoch);f=flight(sys,undefined,epoch)
 const b=sys.lookup[body]
 f.select(b,access==='direct'?key:'wide')
 f.start('warp');finish()
 if(access!=='direct'){
  let site
  if(access==='map')site=surveys[body][key]
  else {
   const sun=b.p.clone().negate().normalize().applyQuaternion(b.rotation.clone().invert())
   if(access==='night')sun.negate()
   site={...coordinates(sun),h:Math.max(240,b.r*.08)}
  }
  if(!f.relocate({...site,light},site.h,'field'))throw Error('failed relocation')
  finish()
 }
 if(cab!==view.cab)view.cockpit()
 view.reset()
 // Map flight now holds the horizon. Tilt the chase camera independently
 // to keep the terrain in the sample even when pressing W exits the hold.
 if(access!=='direct'&&surveys[body]?.[key]?.bearing===undefined)view.pan(0,-1.15)
 view.draw(0)
 await new Promise(r=>setTimeout(r,480))
 view.draw(0)
 await new Promise(r=>setTimeout(r,170))
 const p=f.pos.clone(),q=f.att.clone(),t=f.time
 const before=measure()
 let clock=0
 const input=keyboard(f,view,()=>clock)
 if(action==='B')f.inertial(true)
 else if(action==='lock')f.select(sys.lookup.Moon)
 else if(action==='Space')f.brake()
 else{
  if(action==='W0')f.setCap(0)
  input.change(action==='W0'?'KeyW':action,true);clock=16.667;input.tick()
 }
 const after=measure()
 const distance=f.pos.distanceTo(p),time=f.time-t,rotation=q.angleTo(f.att)
 f.tick(1/60)
 const step=measure()
 return {before,after,step,distance,time,rotation}
}
window.checkLenses=async ([body,point])=>{
 sys.update(epoch);f=flight(sys,undefined,epoch)
 f.select(sys.lookup[body],'wide');f.start('warp');finish()
 if(!f.relocate(point,'overhead'))throw Error('failed map transfer')
 finish()
 view.setLens('nadir');view.draw(0)
 await new Promise(resolve=>setTimeout(resolve,600))
 const high=measure()
 f.land()
 for(let i=0;i<400&&f.landing?.stage!=='hover';i++)f.tick(.12)
 if(f.landing?.stage!=='hover')throw Error('missed hover')
 const p=f.pos.clone(),q=f.att.clone(),t=f.time
 const low=measure()
 view.setLens('ground')
 const ground=measure()
 view.pan(.71,-.42)
 const tilted=measure()
 view.setLens(null)
 return {high,low,ground,tilted,distance:p.distanceTo(f.pos),rotation:q.angleTo(f.att),time:f.time-t}
}
`

const result=await build({stdin:{contents:entry,resolveDir:process.cwd()},write:false,bundle:true,format:'esm'})
 const server=http.createServer((req,res)=>{
  if(req.url==='/'){res.setHeader('Content-Type','text/html');return res.end('<canvas></canvas><script type="module" src="/test.js"></script>')}
  if(req.url==='/test.js'){res.setHeader('Content-Type','text/javascript');return res.end(result.outputFiles[0].contents)}
  if(!/^\/assets\/[a-zA-Z0-9_-]+\.(json|bin|glb|webp)$/.test(req.url)){res.writeHead(204);return res.end()}
  fs.createReadStream(path.join('site',req.url)).on('error',()=>{res.writeHead(404);res.end()}).pipe(res)
 })
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
 try{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const page=await browser.newPage({viewport:{width:640,height:360}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))})
 await page.goto('http://127.0.0.1:'+server.address().port+'/')
 await page.waitForFunction(()=>typeof window.trial==='function',null,{timeout:60000})
 const samples=[]
 const tests=[
 ['Neptune','cirrus','map','KeyW'],['Neptune','cirrus','direct','KeyW'],['Neptune','cirrus','map','KeyW',false],['Neptune','cirrus','map','KeyW',true,true],
 ['Neptune','cirrus','map','B'],['Neptune','cirrus','map','KeyS'],['Neptune','cirrus','map','W0'],['Neptune','cirrus','map','BracketRight'],['Neptune','cirrus','map','Space'],['Neptune','cirrus','map','lock'],
 ['Titan','rain','map','KeyW'],['Neptune','dark','map','KeyW'],['Mars','olympus','map','KeyW'],['Saturn','north','map','KeyW'],
 ...['Moon','Mars','Earth','Jupiter'].flatMap(id=>['night','day'].map(side=>[id,'fixed',side,'KeyW']))
 ]
 for(const test of tests){
  const data=await page.evaluate(t=>window.trial(t),test)
  const {before:a,after:b,step:c}=data
  const label=test.join('/')
  if(test[2]==='night'||test[2]==='day')assert.ok(a.luma>25,label+' missed terrain')
  assert.equal(data.distance,0,label)
  assert.equal(data.time,0,label)
  assert.ok(data.rotation<1e-6,label)
  assert.ok(Math.abs(a.luma-b.luma)<.1,label+' brightness jumped')
  assert.ok(Math.abs(b.luma-c.luma)<4,label+' first tick changed exposure')
  if(test[3]==='KeyW'||test[3]==='B')assert.equal(b.holding,false,label)
  samples.push(a.luma)
  console.log(label,a.luma,'=>',b.luma,'=>',c.luma)
 }
 assert.ok(samples[0]>samples[2]+50,'night vision has no effect')
 assert.ok(samples[1]>samples[2]+50,'atlas access lost night vision')
 for(const test of [['Earth',{lat:90,lon:0}],['Moon',{lat:45,lon:179.99}],['Mars',{lat:18.4,lon:-134}]]){
  const {high,low,ground,tilted,distance,rotation,time}=await page.evaluate(t=>window.checkLenses(t),test)
  assert.equal(distance,0)
  assert.equal(time,0)
  assert.ok(rotation<1e-6)
  assert.ok(high.height>=99&&Math.abs(low.height-.25)<.02)
  for(const sample of [high,low,ground,tilted])assert.ok(sample.luma>10&&sample.luma<251,test[0]+' lens '+sample.luma)
  console.log(test[0],'overhead / hover / ground / tilted',high.luma,low.luma,ground.luma,tilted.luma)
 }
 assert.deepEqual(errors,[])
 console.log(tests.length,'WebGL brightness comparisons OK')
 }finally{await browser.close();server.close()}
