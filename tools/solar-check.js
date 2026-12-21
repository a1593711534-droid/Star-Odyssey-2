// Optional WebGL check. Run from the repo root with playwright-core and
// an installed Edge browser. Assets and the test entry stay local.
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import assert from 'node:assert/strict'
import {createReadStream} from 'node:fs'
import {createServer} from 'node:http'
import path from 'node:path'

const entry=`
import {V,AU,C,deg,system} from './src/system.js'
import {flight} from './src/flight.js'
import {createView} from './src/view.js'
const get=async (file,type='json')=>(await fetch('assets/'+file))[type]()
const sys=system(await get('catalog.json'),await get('orbits.json'),await get('orbits.bin','arrayBuffer'))
const epoch=Date.UTC(2026,11,21,8)
sys.update(epoch)
const f=flight(sys,undefined,epoch)
const canvas=document.querySelector('canvas')
const view=await createView(canvas,sys,f)
const gl=canvas.getContext('webgl2')
const theta=35*deg,d=.04*AU
f.pos.set(Math.sin(theta)*d,0,Math.cos(theta)*d)
f.att.identity()
f.direction.set(0,0,-1)
f.select(sys.lookup.Sun)
view.draw(0)
function red(body){
 const p=view.project(body)
 const x=Math.round((1+p.x)*canvas.width/2),y=Math.round((1+p.y)*canvas.height/2)
 const pixels=new Uint8Array(29*29*4)
 gl.readPixels(x-14,y-14,29,29,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
 let sum=0
 for(let i=0;i<pixels.length;i+=4)sum+=pixels[i]
 return Math.round(sum/(29*29))
}
window.sample=m=>{
 // Freeze pose and vary only speed. The legacy glow used the aberrated
 // direction, whereas the globe has always used the geometric direction.
 Object.defineProperty(f,'speed',{value:m*C,configurable:true})
 view.draw(.016)
 const beta=Math.min(.998,m)
 const a=2*Math.atan(Math.tan(theta/2)*Math.sqrt((1-beta)/(1+beta)))
 const legacy={p:V(-Math.sin(a),0,-Math.cos(a)).multiplyScalar(d).add(f.pos)}
 return {disc:red(sys.lookup.Sun),ghost:red(legacy)}
}
`
const bundle=await build({stdin:{contents:entry,resolveDir:process.cwd()},write:false,bundle:true,format:'esm'})
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
const server=createServer((req,res)=>{
 if(req.url==='/'){
  res.setHeader('Content-Type','text/html')
  return res.end('<canvas></canvas><script type="module" src="/test.js"></script>')
 }
 if(req.url==='/test.js'){
  res.setHeader('Content-Type','text/javascript')
  return res.end(bundle.outputFiles[0].contents)
 }
 if(!/^\/assets\/[a-zA-Z0-9_-]+\.(json|bin|glb|webp)$/.test(req.url)){
  res.writeHead(204);return res.end()
 }
 createReadStream(path.join('site',req.url)).on('error',()=>{res.writeHead(404);res.end()}).pipe(res)
})
try{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const errors=[]
 const page=await browser.newPage({viewport:{width:1280,height:720}})
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'networkidle'})
 await page.waitForFunction(()=>typeof window.sample==='function')
 for(const speed of [0,.5,1,5]){
  const {disc,ghost}=await page.evaluate(m=>window.sample(m),speed)
  console.log(speed,'c, disc red',disc,'previous glow position',ghost)
  assert.ok(disc>215)
  if(speed)assert.ok(ghost<150,'secondary solar hotspot')
 }
 assert.deepEqual(errors,[])
}finally{
 server.close()
 await browser.close()
}
