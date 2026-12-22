// Optional end-to-end smoke test. Run after npm run build with Edge and
// playwright-core. Use --touch to select a location from free orbit.
// Set SHOTS to a scratch directory to also save screenshots.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {createReadStream,statSync} from 'node:fs'
import path from 'node:path'

const root=path.resolve('site')
const mime={js:'text/javascript',css:'text/css',html:'text/html;charset=UTF-8',svg:'image/svg+xml',webp:'image/webp',woff2:'font/woff2',json:'application/json'}
const server=createServer((req,res)=>{
 const file=path.resolve(root,'.'+(req.url==='/'?'/index.html':req.url.split('?')[0]))
 if(!file.startsWith(root+path.sep)||!statSync(file,{throwIfNoEntry:false})?.isFile()){
  res.writeHead(404);res.end();return
 }
 res.setHeader('Content-Type',mime[path.extname(file).slice(1)]||'application/octet-stream')
 createReadStream(file).pipe(res)
})

const touch=process.argv.includes('--touch')
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
try{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const viewport=touch?{width:1194,height:834}:{width:1200,height:720}
 const page=await browser.newPage({viewport,hasTouch:touch,isMobile:touch})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.log('error',e.message)})
 page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log('error',m.text().slice(0,500))}})
 await page.clock.setFixedTime(new Date('2026-12-21T20:13:00Z'))
 await page.goto('http://127.0.0.1:'+server.address().port+'/')
 const click=s=>touch?page.tap(s):page.click(s)
 const key=k=>page.keyboard.press(k)
 const shot=async s=>{
  console.log(s,await page.evaluate(()=>['mode','route','command','distance','modelNote'].map(id=>document.getElementById(id).innerText).join(' ')))
  if(process.env.SHOTS){
   await page.waitForTimeout(1100)
   const file=path.join(process.env.SHOTS,(touch?'tab-':'')+s+'.jpg')
   await page.screenshot({path:file,quality:92,timeout:60000})
  }
 }
 const wait=async s=>page.waitForFunction(s=>document.getElementById('mode').textContent.includes(s),s,{timeout:180000})
 await page.waitForSelector('#loading[hidden]',{state:'attached',timeout:60000})
 const visible=async id=>page.waitForSelector('#'+id+':not([hidden])',{state:'visible',timeout:135000})
 const text=async id=>page.locator('#'+id).innerText()
 if(touch){
  await click('#orbit');await wait('圓軌道')
  await click('#openLocal');await click('#localMap .close');await wait('圓軌道')
 }
 await click('#openLocal')
 await page.waitForTimeout(1300)
 assert.equal(await page.getAttribute('[data-level=overhead]','aria-pressed'),'true')
 if(touch)await click('[data-level=surface]')
 await shot('geo-map')
 if(touch)await page.tap('#localChart',{position:{x:220,y:140}})
 else await click('[data-place=north]')
 if(!touch){
  await visible('groundSight');await shot('polar-high')
  assert.match(await text('groundSight'),/北極/)
  await key('u');await shot('polar-level')
  await key('l')
 }
 await wait('定點下降');await shot('geo-sink')
 await visible('thrustPad');await page.waitForTimeout(2500);await shot('geo-hover')
 const label=await text('modelNote')
 const pin=label.split('原選地點 ')[1].split(' · ')[0]
 assert.match(pin,touch?/°[NS]\s+[\d.]+°[WE]/:/北極/)
 assert.match(await text('distance'),/250.0 m/)
 if(touch)await click('#ground')
 else await key('0')
 await shot('geo-ground')
 assert.match(await text('route'),/地面鏡頭 · 離地 2 m/)
 assert.ok((await text('route')).includes(pin))
 if(!touch){
  await page.mouse.move(790,400);await page.mouse.down()
  await page.mouse.move(310,335,{steps:5});await page.mouse.up()
  await shot('geo-pan')
 }
 await click('#nadir');await shot('geo-bottom')
 await click('#nadir')
 if(!touch){
  await page.keyboard.down('w');await page.waitForTimeout(2500);await page.keyboard.up('w');await page.waitForTimeout(3000)
 }
 await click('#land')
 await visible('groundSight');await shot('geo-return')
 assert.ok((await text('groundSight')).includes(pin))
 assert.match(await text('distance'),/400 km/)
 assert.deepEqual(errors,[])
}finally{await browser.close();server.close()}
