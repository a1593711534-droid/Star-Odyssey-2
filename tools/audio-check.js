// Optional waveform test. Run from the project root with Edge and playwright-core.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {build} from 'esbuild'

const bundle=await build({entryPoints:['src/audio.js'],bundle:true,write:false,globalName:'music',format:'iife'})
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
 const page=await browser.newPage()
 await page.addScriptTag({content:bundle.outputFiles[0].text})
 for(const id of ['Io','Enceladus','Titan','Neptune']){
  const metrics=await page.evaluate(async id=>{
   const rate=44100,ctx=new OfflineAudioContext(2,rate*25,rate)
   const audio=music.soundtrack(()=>ctx)
   const f={ref:{id},holding:true,free:false,speed:0,residual:0,mode:'manual',effort:{x:0,length:()=>0},warp:0,shield:0}
   f.environment={rain:id==='Titan'?.9:0,jet:id==='Neptune'?.95:0}
   audio.enable(true)
   audio.update(f,true)
   // Stop the audio clock at regular intervals to exercise the scheduler,
   // including changes in the bridge mix and the final fade to mute.
   const steps=[]
   for(let i=1;i<=230;i++){
    steps.push(ctx.suspend(i/10).then(()=>{
     if(i===230)audio.enable(false)
     audio.update(f,i<100)
     return ctx.resume()
    }))
   }
   const data=await ctx.startRendering()
   await Promise.all(steps)
   const l=data.getChannelData(0),r=data.getChannelData(1)
   let peak=0,energy=0,side=0,tail=0
   for(let i=0;i<l.length;i++){
    peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]))
    energy+=l[i]*l[i]+r[i]*r[i]
    side+=(l[i]-r[i])**2
    if(i>=24*rate)tail=Math.max(tail,Math.abs(l[i]),Math.abs(r[i]))
   }
   return {peak,rms:Math.sqrt(energy/(l.length*2)),stereo:Math.sqrt(side/l.length),tail}
  },id)
  console.log(id,metrics)
  assert.ok(metrics.peak<1&&metrics.rms>.003&&metrics.stereo>.001&&metrics.tail<.001)
 }
}finally{
 await browser.close()
}
