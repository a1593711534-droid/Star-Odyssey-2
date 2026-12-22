import * as T from 'three'
import {V,range,speed,deg,clamp} from './system.js'
import {altitude} from './environment.js'

// The flight deck is in metres. Share each monitor across the eight watch
// positions and redraw their canvas textures at instrument refresh rates.
function monitor(width,height){
 const canvas=document.createElement('canvas')
 canvas.width=width;canvas.height=height
 const ctx=canvas.getContext('2d'),map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace
 map.generateMipmaps=false;map.minFilter=T.LinearFilter
 const mat=new T.MeshBasicMaterial({map,toneMapped:false})
 function install(deck,w,h,x,y,z){
  const face=new T.Mesh(new T.PlaneGeometry(w,h),mat)
  face.position.set(x,y,z);deck.add(face)
 }
 function text(s,x,y,size,color='#8cd9eb',max=width-x){
  ctx.fillStyle=color;ctx.font='600 '+size+'px Raj, sans-serif';ctx.fillText(s,x,y,max)
 }
 function rect(x,y,w,h,fill){ctx.fillStyle=fill;ctx.fillRect(x,y,w,h)}
 function arc(x,y,r,color,angle=2*Math.PI,lw=3){
  ctx.lineWidth=lw;ctx.strokeStyle=color;ctx.beginPath()
  ctx.arc(x,y,r,-Math.PI/2,angle-Math.PI/2);ctx.stroke()
 }
 function clear(){
  const gradient=ctx.createLinearGradient(0,0,0,height)
  gradient.addColorStop(0,'#0b2939');gradient.addColorStop(1,'#02101a')
  rect(0,0,width,height,gradient)
  for(let x=20;x<width;x+=40)rect(x,0,1,height,'#22628355')
  for(let y=20;y<height;y+=40)rect(0,y,width,1,'#22628355')
  map.needsUpdate=true
 }
 return {install,text,rect,arc,clear}
}
const white='#efffff',blue='#8adaf9',gold='#ffba63',teal='#73ffd6',dim='#275364'
export function displays(deck){
 const center=monitor(1536,252)
 center.install(deck,2.68,.44,0,-.81,-2.337)
 const sides=[monitor(432,320),monitor(432,320),monitor(432,320)]
 for(const s of [-1,1])for(const [x,y] of [[3.5,4.1],[8,2.5],[8,-3.2],[4.3,-6.5]]){
  for(let j=-1;j<=1;j++)sides[1+j*s].install(deck,.861,.64,s*x+j*.94,-.56,-y-.102)
 }
 let next=0
 return (f,t)=>{
  if(t<next)return
  next=t+.125
  const {text,rect,arc,clear}=center
  const drift=f.slip/deg,local=f.direction.clone().applyQuaternion(f.att.clone().invert())
  const target=f.target.english.toUpperCase()
  clear()
  text('REL   /   '+f.ref.english.toUpperCase(),32,50,33,blue,404)
  text(speed(f.speed),32,149,82,white,408)
  for(let i=0;i<32;i++)rect(33+i*12,187,8,21,i<Math.max(1,Math.log10(f.speed+1)*5)?gold:dim)
  rect(460,22,2,206,dim)
  text(f.landing?f.landing.stage.toUpperCase()+'   /   NAV':f.free?'INERTIAL   /   NAV':f.mode==='manual'?'LIMIT   '+speed(f.cap):f.mode.toUpperCase()+'   /   NAV',498,50,32,gold,382)
  text(target,498,135,62,white,370)
  text(range(Math.max(0,altitude(f.target,f.pos))),498,205,43,blue,386)
  for(const r of [55,88])arc(1020,126,r,dim)
  for(let i=0;i<32;i++){
   const a=i*Math.PI/16
   rect(1018+99*Math.cos(a),124+99*Math.sin(a),4,4,blue)
  }
  rect(940,125,160,2,dim);rect(1019,45,2,160,dim)
  if(f.speed>1e-6){
   const r=clamp(drift/90)*83/Math.max(1e-9,Math.hypot(local.x,local.y))
   arc(1020+local.x*r,126-local.y*r,9,local.z>0?gold:teal,2*Math.PI,6)
  }
  text('Δ '+drift.toFixed(1)+'°',967,145,32,white)
  rect(1150,22,2,206,dim)
  text('HULL   /   '+f.hull+'%',1188,55,37)
  for(let i=0;i<21;i++)rect(1190+i*14,88,9,46,i<f.hull*.21?teal:dim)
  text(f.shield>.2?'SHIELD  '+Math.round(f.shield*100)+'%':'STOP  '+range(f.stopping.distance),1188,204,35,gold,320)
  const [radar,power,nav]=sides
  radar.clear();radar.text('01    /    VECTOR',22,42,31)
  for(const r of [42,79,111])radar.arc(151,177,r,dim,2*Math.PI,4)
  for(let i=0;i<48;i++){
   const a=i*Math.PI/24
   radar.rect(149+117*Math.cos(a),175+117*Math.sin(a),4,4,i%3?dim:blue)
  }
  radar.rect(149,64,3,223,blue);radar.rect(38,176,226,3,blue)
  radar.arc(151+local.x*97,177-local.y*97,9,teal,2*Math.PI,6)
  radar.text('SLIP',307,125,29,gold);radar.text(drift.toFixed(0)+'°',292,179,46,white)
  radar.text(local.z>0?'REV':'FWD',307,232,28)
  power.clear();power.text('02    /    RCS',22,42,31)
  const vec=f.effort
  for(const [i,tap] of [-vec.z,vec.z,-vec.x,vec.x,vec.y,-vec.y].entries()){
   const y=77+i*39
   power.text(['FWD','REV','PORT','STBD','UP','DN'][i],22,y+14,25,i<2?gold:blue)
   for(let j=0;j<24;j++)power.rect(104+j*12,y-3,9,18,j<tap*24?(i<2?gold:teal):dim)
  }
  nav.clear();nav.text('03    /    TRACK',22,42,31,gold)
  nav.text(target,22,104,43,white,383)
  nav.text(range(f.pos.distanceTo(f.target.p)),22,149,32)
  nav.arc(105,238,53,dim,2*Math.PI,14);nav.arc(105,238,53,teal,2*Math.PI*f.hull/100,14)
  nav.text(f.hull+'%',70,247,28,white)
  nav.text('INTEGRITY',190,227,32);nav.text('LINK   /   ON',190,271,30,teal)
 }
}
