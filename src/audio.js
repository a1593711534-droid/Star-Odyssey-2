import {clamp} from './system.js'
export function soundtrack(){
 let stress,wind,ctx,output,send,noise,engine,drive,rumble,air,next=0,bar=0,active=false,lastDischarge=-10
 function source(f,type,level,to){
  let osc=ctx.createOscillator(),vol=ctx.createGain()
  osc.type=type;osc.frequency.value=f;vol.gain.value=level
  osc.connect(vol);vol.connect(to||output)
  return {osc,vol}
 }
 function tone(hz,at,duration,level,attack=.018,type='sine',end=hz,pan=0,echo=true){
  if(!active)return
  let {osc,vol}=source(hz,type,.00001,ctx.createStereoPanner())
  vol.disconnect()
  let side=ctx.createStereoPanner()
  side.pan.value=pan;vol.connect(side);side.connect(output);if(echo)side.connect(send)
  osc.frequency.exponentialRampToValueAtTime(end,at+duration)
  let v=vol.gain;v.setValueAtTime(.00001,at);v.exponentialRampToValueAtTime(level,at+attack)
  v.exponentialRampToValueAtTime(.00001,at+duration)
  osc.start(at);osc.stop(at+duration+.01)
 }
 function wash(center,q,sec,gain,end){
  let n=ctx.createBufferSource(),g=ctx.createGain(),f=ctx.createBiquadFilter(),t=ctx.currentTime
  n.buffer=noise;n.loop=true;f.type='bandpass';f.Q.value=q;f.frequency.value=center
  f.frequency.exponentialRampToValueAtTime(end,t+sec)
  g.gain.setValueAtTime(gain,t);g.gain.exponentialRampToValueAtTime(.0001,t+sec)
  n.connect(f).connect(g).connect(output)
  n.start();n.stop(t+sec)
 }
 function init(){
  ctx=new AudioContext()
  let limiter=ctx.createDynamicsCompressor()
  limiter.threshold.value=-17;limiter.ratio.value=5
  output=ctx.createGain();output.gain.value=.0001
  output.connect(limiter).connect(ctx.destination)
  let ir=ctx.createBuffer(2,ctx.sampleRate*3.6,ctx.sampleRate)
  for(let i=0;i<2;i++){
   let a=ir.getChannelData(i)
   for(let j=0;j<a.length;j++)a[j]=(2*Math.random()-1)*(1-j/a.length)**3
  }
  let reverb=ctx.createConvolver();reverb.buffer=ir
  send=ctx.createGain();send.gain.value=.63;send.connect(reverb).connect(output)
  noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate)
  let channel=noise.getChannelData(0)
  for(let j=0;j<channel.length;j++)channel[j]=Math.random()*2-1
  let gust=ctx.createBufferSource();gust.buffer=noise;gust.loop=true
  wind=ctx.createBiquadFilter();wind.type='bandpass';wind.Q.value=.68
  stress=ctx.createGain();stress.gain.value=0
  gust.connect(wind).connect(stress).connect(output);gust.start()
  engine=source(36,'sine',.023);engine.osc.start()
  drive=source(73,'triangle',.003);drive.osc.start()
  let bed=ctx.createBufferSource();bed.buffer=noise;bed.loop=true
  air=ctx.createBiquadFilter();air.type='lowpass';air.frequency.value=110
  rumble=ctx.createGain();rumble.gain.value=.05
  bed.connect(air).connect(rumble).connect(output);bed.start()
 }
 function enable(value){
  if(value&&!ctx)init()
  active=value
  if(!ctx)return
  if(active&&ctx.state!='running')ctx.resume()
  output.gain.setTargetAtTime(active?.51:.0001,ctx.currentTime,.13)
  if(value){next=ctx.currentTime+.4;fx('select')}
 }
 function fx(name){
  if(!active)return
  let t=ctx.currentTime
  if(name==='inertial'||name==='assist'){
   const free=name==='inertial'
   tone(free?740:370,t,.19,.055,.012,'sine')
   tone(free?370:740,t+.095,.34,.048,.012,'sine')
   wash(950,.72,.6,.11,190)
  }else if(name==='warning'||name==='blocked'||name==='depth'){
   for(let i=0;i<3;i++)tone(390,t+i*.2,.15,.15,.014,'triangle',286)
  }else if(name=='warp'){
   tone(43,t,3.8,.28,1.82,'sine',720)
   tone(112,t,3.2,.07,1.66,'triangle',958)
   tone(180,t+1.82,3,.52,.08,'sine',25)
   wash(650,.8,4,.23,98)
  }else if(name=='hit'){
   wash(2950,.66,1.4,.91,78);tone(125,t,.89,.65,.005,'triangle',24)
   for(let i=0;i<3;i++)tone(198,t+.2+i*.22,.14,.12,.02,'triangle')
  }else if(name=='brake'){
   tone(260,t,.41,.07,.034,'triangle',52);wash(1700,.83,.44,.18,350)
  }else if(name=='arrive'||name=='repair'){
   ;[220,329.63,493.88,659.26].forEach((n,i)=>tone(n,t+i*.16,2.6,.085,.11,'sine',n,.28*i-.42))
   wash(180,.5,2.6,.21,630)
  }else if(name=='engine'||name=='auto'){
   tone(58,t,1.7,.11,.26,'triangle',156)
   wash(92,.5,1.8,.12,580)
  }else{
   tone(783.99,t,.13,.043,.007,'sine',880,.14,false)
   tone(1174.66,t+.045,.15,.023,.01,'sine')
  }
 }
 function update(f){
  if(!active)return
  let t=ctx.currentTime,power=clamp(Math.log10(f.speed+1)/6)
  let env=f.environment,windLevel=(env?.buffet||0)+.18*(env?.storm||0)
  if(env?.lightning>.13&&t-lastDischarge>2){
   lastDischarge=t
   wash(205,.72,2.3,.24,50)
   tone(78,t+.18,2.7,.12,.09,'sine',29)
  }
  wind.frequency.setTargetAtTime(240+windLevel*1600,t,.24)
  stress.gain.setTargetAtTime(.42*windLevel+.11*f.shield,t,.18)
  let strain=f.mode==='manual'?clamp(f.effort.length()):clamp(Math.log10(1+Math.abs(f.thrust))/5)
  if(f.free)power=strain*.5
  engine.vol.gain.setTargetAtTime(.023+strain*.072+f.shield*.018,t,.1)
  engine.osc.frequency.setTargetAtTime(34+power*32+f.warp*26,t,.19)
  drive.osc.frequency.setTargetAtTime(67.6+power*64+f.warp*58,t,.27)
  drive.vol.gain.setTargetAtTime(.007+.056*power,t,.18)
  air.frequency.setTargetAtTime(115+power*420+f.warp*1100+strain*360,t,.16)
  rumble.gain.setTargetAtTime(.045+power*.08+f.warp*.18+strain*.16,t,.14)
  if(t+.14<next)return
  let chords=[[38,45,52,57,64],[34,41,50,57,60],[41,48,53,57,64],[36,43,50,55,62],[38,45,53,60,65],[31,38,46,53,62],[34,41,48,53,60],[36,43,50,52,57]]
  let chord=chords[(bar+(env?.solar?3:env?.rho?1:0))%8],at=Math.max(t+.06,next)
  for(let [i,n] of chord.entries()){
   let hz=440*2**((n-69)/12)
   for(let detune of [-.002,.002])tone(hz*(1+detune),at+i*.19,13,.047,3.1,'sine',hz*(1-detune),detune*312)
   if((i+bar)%3==0)tone(hz*2,at+i*.86,5,.046,.11,'sine',hz*2,i*.32-.64)
   if(f.mode!='manual')tone(hz*4,at+i*.61,2,.025,.065,'sine',hz*4,.5-i*.25)
  }
  next=at+6.85;bar++
 }
 return {enable,fx,update,get active(){return active}}
}
