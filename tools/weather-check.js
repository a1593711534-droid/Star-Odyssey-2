// Optional end-to-end smoke test. Run after npm run build with Edge and
// playwright-core. Pass --touch for a tablet viewport, --fallback for a
// missing radar asset. Set SHOTS to a scratch directory to save previews.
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
const touch=process.argv.includes('--touch'),fallback=process.argv.includes('--fallback')
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
try{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const viewport=touch?{width:1194,height:834}:{width:1536,height:864}
 const page=await browser.newPage({viewport,hasTouch:touch,isMobile:touch})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{
  if(m.type()==='error'&&!(fallback&&m.text().includes('net::ERR_FAILED')))errors.push(m.text().slice(0,500))
 })
 if(fallback)await page.route('**/assets/titan-north.bin',r=>r.abort())
 await page.goto('http://127.0.0.1:'+server.address().port+'/')
 const click=s=>touch?page.tap(s):page.click(s)
 const txt=s=>page.locator(s).innerText()
 const ready=async()=>{
  await page.waitForSelector('#route:not([hidden])',{state:'attached',timeout:15000})
  await page.waitForSelector('#route[hidden]',{state:'attached',timeout:120000})
  assert.match(await txt('#mode'),/定點/)
 }
 const shot=async name=>{
  if(!process.env.SHOTS)return
  await page.waitForTimeout(3300)
  await page.screenshot({path:path.join(process.env.SHOTS,name+'.jpg'),quality:94})
 }
 const jump=async (id,query,position)=>{
  await click('#openMap')
  await page.fill('#query',query)
  await click('[data-id="'+id+'"]')
  assert.equal(await page.inputValue('#height'),position)
  await click('#jump');await ready()
  console.log(await txt('#modelNote'),await txt('#distance'))
 }
 const go=async (name,expected)=>{
  await click('#openLocal')
  const button=page.locator('#mapSites button').filter({hasText:name})
  if(touch)await button.tap()
  else await button.click()
  await ready()
  assert.match(await txt('#distance'),expected)
  console.log(await txt('#modelNote'),await txt('#distance'))
 }
 const bridge=async name=>{
  await click('#camera')
  await page.waitForTimeout(800)
  await shot(name)
  await click('#camera')
 }
 const sensor=async expected=>{
  await click('#scan')
  await page.waitForFunction(s=>document.getElementById('sensor').innerText.includes(s),expected)
  await click('#scan')
 }
 await page.waitForSelector('#loading[hidden]',{state:'attached',timeout:60000})
 await shot('Departure')
 await jump('Titan','甲烷雨','rain')
 await page.waitForFunction(()=>!document.getElementById('modelNote').textContent.includes('載入中'))
 assert.match(await txt('#modelNote'),fallback?/雷達未載入/:/雷達合成/)
 await bridge('Titan-Bridge')
 await sensor('甲烷雨強度')
 if(!fallback){
  await go('麗姬亞海',/525 km/)
  await shot('Ligeia')
  await go('克拉肯海',/1,150 km/)
  await shot('Kraken')
  await jump('Neptune','大黑斑','dark')
  await shot('Neptune')
  await go('南緣伴雲',/34\.00 km/)
  await sensor('雲流強度')
  await bridge('Cirrus')
 }
 assert.deepEqual(errors,[])
}finally{
 await browser.close()
 server.close()
}
