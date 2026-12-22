import {clamp} from './system.js'

import {G0} from './drive.js'

// Four phrases in 6/8. The observation scores share D and A, so the
// navigation cue can ring out across the first bar of either arrangement.
const themes={
 Titan:[
  [38,45,53,60,64,[69,72,69,64]],
  [34,41,53,57,62,[65,69,72]],
  [31,43,50,58,65,[70,69,65,62]],
  [33,45,52,59,62,[64,62,57]]
 ],
 Neptune:[
  [26,45,52,57,64,[74,81,76,73]],
  [29,41,48,57,60,[72,69,76]],
  [31,43,50,57,62,[74,76,81,79]],
  [28,40,47,54,62,[71,73,69]]
 ],
 Io:[
  [38,45,50,53,57, [62,65,64,57]],
  [34,41,50,53,57, [60,62,57]],
  [36,43,48,52,55, [60,64,67,62]],
  [33,40,50,52,57, [64,62,57]]
 ],
 Enceladus:[
  [38,45,52,57,64, [76,81,83,78]],
  [31,43,50,59,62, [74,78,81]],
  [35,42,50,57,62, [78,76,74,69]],
  [33,45,52,59,62, [71,76,74]]
 ]
}
const hzOf=n=>440*2**((n-69)/12)
export function soundtrack(createContext=()=>new AudioContext()){
 let stress,wind,ctx,output,send,noise,engine,drive,rumble,air,next=0,bar=0,active=false,lastDischarge=-10
 let scene,jetPan,cabin,ventilation,trim,previousLoad=0
 let drops,glass
 // Stereo impact bed. Each drop excites two rapidly decaying modes of
 // the canopy. Generate the buffer only on entering the first rain cell.
 function rainBed(){
  const rate=ctx.sampleRate,duration=7
  const buffer=ctx.createBuffer(2,rate*duration,rate)
  for(let side=0;side<2;side++){
   const channel=buffer.getChannelData(side)
   for(let i=0;i<2800;i++){
    const start=Math.floor(Math.random()*channel.length)
    const weight=Math.random()**4
    const pitch=(500+Math.random()*2100)*(1-.48*weight)*Math.PI*2
    for(let j=0;j<rate*.036;j++){
     const t=j/rate,u=t*pitch
     const sound=Math.sin(u)+.55*Math.sin(u*1.47)+.7*(Math.random()-.5)
     channel[(start+j)%channel.length]+=sound*(.025+.15*weight)*Math.exp(-t*(370-220*weight))
    }
   }
  }
  const impacts=ctx.createBufferSource()
  impacts.buffer=buffer;impacts.loop=true
  glass=ctx.createBiquadFilter();glass.type='lowpass'
  drops=ctx.createGain();drops.gain.value=0
  impacts.connect(glass).connect(drops).connect(output);impacts.start()
 }
 function source(f,type,level,to){
  let osc=ctx.createOscillator(),vol=ctx.createGain()
  osc.type=type;osc.frequency.value=f;vol.gain.value=level
  osc.connect(vol);vol.connect(to||output)
  return {osc,vol}
 }
 function tone(hz,at,duration,level,attack=.018,type='sine',end=hz,pan=0,echo=true){
  if(!active)return
  let side=ctx.createStereoPanner()
  let {osc,vol}=source(hz,type,.00001,side)
  side.pan.value=pan;side.connect(output);if(echo)side.connect(send)
  osc.frequency.setValueAtTime(hz,at)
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
  ctx=createContext()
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
  jetPan=ctx.createStereoPanner()
  jetPan.connect(output)
  drive=source(73,'triangle',.003,jetPan);drive.osc.start()
  trim=source(49,'sine',0);trim.osc.start()
  const fan=ctx.createBufferSource()
  fan.buffer=noise;fan.loop=true;fan.playbackRate.value=.73
  ventilation=ctx.createBiquadFilter();ventilation.type='bandpass';ventilation.Q.value=1.4
  cabin=ctx.createGain();cabin.gain.value=0
  fan.connect(ventilation).connect(cabin).connect(output);fan.start()
  let bed=ctx.createBufferSource();bed.buffer=noise;bed.loop=true
  air=ctx.createBiquadFilter();air.type='lowpass';air.frequency.value=110
  rumble=ctx.createGain();rumble.gain.value=.05
  bed.connect(air).connect(rumble).connect(output);bed.start()
 }
 function enable(value){
  if(value&&!ctx)init()
  active=value
  if(!ctx)return
  if(active&&ctx.state!=='running'&&!ctx.startRendering)ctx.resume()
  output.gain.setTargetAtTime(active?.51:.0001,ctx.currentTime,.13)
  if(value){next=Math.max(next,ctx.currentTime+.4);fx('select')}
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
  }else if(name==='coast'||name==='burn'||name==='capture'){
   tone(47,t,2.4,.12,.35,'sine',name==='coast'?29:115)
   wash(193,.78,1.55,.18,640)
  }else if(name=='arrive'||name=='repair'||name==='orbit'||name==='hover'){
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
 function surveyMusic(id,at){
  const ice=id==='Enceladus',beat=({Enceladus:.82,Titan:.95,Neptune:.76,Io:.68})[id]
  const phrase=themes[id][bar%4],notes=phrase[5]
  for(let i=0;i<5;i++){
   const hz=hzOf(phrase[i]),pan=(i-2)*.3
   tone(hz,at+i*.08,beat*10,i?.043:.078,beat*1.4,'sine',hz*1.002,pan)
   tone(hz*.998,at+i*.11,beat*8,.023,beat*1.8,'triangle',hz,-pan)
  }
  // Glassy overtones above the ice, slow bass pulses under the volcano.
  if(id==='Io')for(const step of [0,3,4.5]){
   const hz=hzOf(phrase[0])*.5
   tone(hz*2.6,at+step*beat,1.4,step?.066:.107,.026,'sine',hz)
  }
  notes.forEach((note,i)=>{
   const hz=hzOf(note),pan=Math.sin(bar*1.57+i*2.1)*.6
   const t=at+[0,2,3,4.5][i]*beat
   if(id==='Titan'){
    tone(hz,t,3.8,.058,.014,'sine',hz*.998,pan)
    tone(hz*2.98,t,1.1,.014,.005,'sine',hz*2.96,-pan)
    tone(hz*.5,t+beat*.75,2.2,.024,.11,'sine',hz*.501,-pan)
    return
   }
   if(id==='Neptune'){
    tone(hz*.49,t,4.6,.048,1.1,'triangle',hz*.5,pan)
    tone(hz*.997,t+.17,4.4,.048,.95,'sine',hz,-pan)
    return
   }
   tone(hz,t,ice?3.6:2.8,.051,ice?.019:.31,'sine',hz,pan)
   if(ice)tone(hz*2.007,t,.96,.016,.011,'sine',hz*2.004,-pan)
   else tone(hz*.5,t,2.5,.029,.24,'triangle',hz*.499,-pan)
  })
  return at+beat*6
 }
 function update(f,bridge=false){
  if(!active)return
  let t=ctx.currentTime,power=clamp(Math.log10(f.speed+1)/6)
  let env=f.environment,windLevel=(env?.buffet||0)+.18*(env?.storm||0)+.32*(env?.jet||0)+.12*(env?.rain||0)
  if(env?.rain>.01&&!drops)rainBed()
  if(drops){
   glass.frequency.setTargetAtTime(bridge?1350:4800,t,.18)
   drops.gain.setTargetAtTime((env?.rain||0)*(bridge?.64:.38),t,.24)
  }
  if(env?.lightning>.13&&t-lastDischarge>2){
   lastDischarge=t
   wash(205,.72,2.3,.24,50)
   tone(78,t+.18,2.7,.12,.09,'sine',29)
  }
  wind.frequency.setTargetAtTime(240+windLevel*1600,t,.24)
  stress.gain.setTargetAtTime(.42*windLevel+.11*f.shield+.22*(f.landing?.heat||0),t,.18)
  let strain=f.mode==='manual'?clamp(f.effort.length()):clamp(Math.log10(1+Math.abs(f.thrust))/5)
  const load=f.free?0:clamp(f.residual/G0)
  trim.vol.gain.setTargetAtTime(load*.077,t,.18)
  trim.osc.frequency.setTargetAtTime(49+11*load+Math.sin(t*8.2)*1.4,t,.07)
  if(load>.025&&previousLoad<=.025)wash(160,2.1,1.54,.15,62)
  previousLoad=load
  jetPan.pan.setTargetAtTime(-clamp(f.effort.x,-1,1)*.75,t,.07)
  cabin.gain.setTargetAtTime(bridge?.034+strain*.025:0,t,.33)
  ventilation.frequency.setTargetAtTime(410+46*Math.sin(t*.42)+90*strain,t,.16)
  if(f.free)power=strain*.5
  engine.vol.gain.setTargetAtTime(.023+strain*.072+f.shield*.018,t,.1)
  engine.osc.frequency.setTargetAtTime(34+power*32+f.warp*26,t,.19)
  drive.osc.frequency.setTargetAtTime(67.6+power*64+f.warp*58,t,.27)
  drive.vol.gain.setTargetAtTime(.007+.056*power+.03*strain,t,.18)
  air.frequency.setTargetAtTime(115+power*420+f.warp*1100+strain*360,t,.16)
  rumble.gain.setTargetAtTime(.045+power*.08+f.warp*.18+strain*.16,t,.14)
  const destination=f.holding&&themes[f.ref.id]?f.ref.id:null
  if(destination!==scene){
   scene=destination;bar=0
   if(scene)next=t+.72
  }
  if(t+.14<next)return
  if(scene){next=surveyMusic(scene,Math.max(t+.06,next));bar++;return}
  let chords=[[38,45,52,57,64],[34,41,50,57,60],[41,48,53,57,64],[36,43,50,55,62],[38,45,53,60,65],[31,38,46,53,62],[34,41,48,53,60],[36,43,50,52,57]]
  let chord=chords[(bar+(env?.solar?3:env?.rho?1:0))%8],at=Math.max(t+.06,next)
  for(let [i,n] of chord.entries()){
   let hz=hzOf(n)
   for(let detune of [-.002,.002])tone(hz*(1+detune),at+i*.19,13,.047,3.1,'sine',hz*(1-detune),detune*312)
   if((i+bar)%3==0)tone(hz*2,at+i*.86,5,.046,.11,'sine',hz*2,i*.32-.64)
   if(f.mode!='manual')tone(hz*4,at+i*.61,2,.025,.065,'sine',hz*4,.5-i*.25)
  }
  next=at+6.85;bar++
 }
 return {enable,fx,update,get active(){return active}}
}
