import {C,clamp,deg} from './system.js'
import {gearFor} from './flight.js'

// Autopilot trim. End speed in km/s, number of keyboard steps in the band. Convert both ways
// so a W/S pair is reversible, including at unit boundaries and between presets.
const bands=[[1,72],[10,180],[100,180],[1000,180],[C*.01,80],[C*.1,90],[C,180],[5*C,400]]
export function adjustSpeed(value,ticks){
 let low=0,index=0
 for(const [high,n] of bands){
  if(value<=high){index+=n*(value-low)/(high-low);break}
  index+=n;low=high
 }
 index=Math.max(0,index+ticks)
 low=0
 for(const [high,n] of bands){
  if(index<n-1e-8)return index<1e-8?low:low+(high-low)*index/n
  index-=n;low=high
 }
 return 5*C
}

// Integrate the rate over the actual key interval, even for a tap shorter
// than a rendered frame. Faster release keeps fine adjustments predictable.
export function steerAxis(rate,input,dt){
 const tau=input===0?.19:rate*input<0?.23:.4
 if(rate*input<0){
  const stop=tau*Math.log(1-rate/input)
  if(stop<dt){
   const turn=steerAxis(0,input,dt-stop)
   return {rate:turn.rate,angle:rate*tau+input*stop+turn.angle}
  }
 }
 const decay=Math.exp(-dt/tau)
 return {rate:input+(rate-input)*decay,angle:input*dt+(rate-input)*tau*(1-decay)}
}
const flightKeys=new Set(['KeyZ','KeyX','KeyI','KeyK','KeyW','KeyS','KeyA','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyQ','KeyE','ShiftLeft','ShiftRight'])
export function keyboard(f,view,clock=()=>performance.now()){
 const keys=new Set()
 let last=clock(),held=0,next=.32,yaw=0,pitch=0,roll=0,brakingFrom=0
 const pressing=(a,b)=>Number(keys.has(a)||keys.has(b))
 const direction=()=>pressing('KeyW')-pressing('KeyS')
 const fine=()=>pressing('ShiftLeft','ShiftRight')
 function nudge(dir,first){
  if(!dir||!f.hull||f.mode==='warp')return
  const speed=adjustSpeed(f.command,dir*(fine()?.1:1))
  if(Math.abs(speed-f.command)>1e-10)f.set(gearFor(speed),first?'tap':'hold')
 }
 function tick(){
  const now=clock(),dt=clamp((now-last)/1000,0,.5)
  last=now
  if(f.landing?.stage==='hover'){
   const scale=fine()?.2:1
   f.hover({thrust:scale*direction(),lift:scale*(pressing('KeyI','ArrowUp')-pressing('KeyK','ArrowDown')),
    yaw:scale*(pressing('KeyD','ArrowRight')-pressing('KeyA','ArrowLeft'))})
   return
  }
  if(f.free){
   const scale=fine()?.1:1
   f.push((pressing('KeyX')-pressing('KeyZ'))*scale,(pressing('KeyI')-pressing('KeyK'))*scale,direction()*scale,dt)
  }else if(f.mode==='manual'){
   if(direction())f.lever(direction()*(fine()?.1:1),dt,brakingFrom)
  }else if(direction()&&f.mode==='auto'&&!f.transfer){
   held+=dt
   while(held>=next){
    nudge(direction(),false)
    next+=1/(7+9*clamp((next-.32)/1.6))
   }
  }
  if(f.mode!=='manual'||!f.hull){yaw=pitch=roll=0;return}
  const scale=deg*(fine()?.22:1)/view.zoom
  const x=steerAxis(yaw,(pressing('ArrowRight','KeyD')-pressing('ArrowLeft','KeyA'))*12*scale,dt)
  const y=steerAxis(pitch,(pressing('ArrowUp')-pressing('ArrowDown'))*10*scale,dt)
  const z=steerAxis(roll,(pressing('KeyQ')-pressing('KeyE'))*15*scale,dt)
  yaw=x.rate;pitch=y.rate;roll=z.rate
  if(Math.abs(x.angle)+Math.abs(y.angle)+Math.abs(z.angle)>1e-8)f.rotate(x.angle,y.angle,z.angle)
 }
 function change(code,down){
  if(code==='BracketLeft'||code==='BracketRight'){
   if(down&&f.mode==='manual'&&!f.free){
    tick()
    f.setCap(code==='BracketLeft'?Math.ceil(f.capGear)-1:Math.floor(f.capGear)+1)
   }
   return
  }
  if(!flightKeys.has(code)||keys.has(code)===down)return
  tick()
  if(down)keys.add(code)
  else keys.delete(code)
  if(code==='KeyW'||code==='KeyS'){
   if(direction()<0)brakingFrom=f.speed
   held=0;next=.32
   if(down&&f.mode==='auto'&&!f.transfer)nudge(direction(),true)
  }
 }
 function clear(){
  if(f.landing)f.hover({})
  keys.clear();held=yaw=pitch=roll=0;next=.32;last=clock()
 }
 return {change,tick,clear,pressed:code=>keys.has(code)}
}
