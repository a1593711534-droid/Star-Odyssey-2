import {deg,clamp,duration,range} from './system.js'
import {surveys,surfaceNormal} from './environment.js'
import {orbitHeight,clearance} from './landing.js'
import {loadPolar,radarAt} from './polar.js'
import {underShip,coordinates,mapPoint,geoLabel,relativePoint,localPlan,wrapLon} from './local-route.js'

const $=id=>document.getElementById(id)
const shortcuts={PageUp:'north',PageDown:'south',KeyI:'up',KeyK:'down',KeyZ:'west',KeyX:'east'}
const pixel=({lon,lat},w,h)=>[(lon+180)*w/360,(90-lat)*h/180]
function polarMap(grid){
 const c=document.createElement('canvas')
 c.width=1440;c.height=144
 const ctx=c.getContext('2d'),layer=ctx.createImageData(c.width,c.height)
 for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
  const n=surfaceNormal({lat:90-(y+.5)/4,lon:(x+.5)/4-180})
  const r=radarAt(grid,n)
  if(r)layer.data.set(r>175?[9,64,91,255]:[r+120,r+68,r+4,255],4*(x+y*c.width))
 }
 ctx.putImageData(layer,0,0)
 return c
}
export function localMap(f,fly,notify){
 const root=$('localMap'),canvas=$('localChart'),ctx=canvas.getContext('2d')
 const plate=document.createElement('canvas'),bg=plate.getContext('2d')
 let body,current,cursor,selection,image,shade,polar,revision=0,level='keep'
 const drive=()=>$('localDrive').value
 const place=key=>relativePoint(current,key)
 const siteLevel=site=>level==='surface'||level==='overhead'?level:site.h
 function setLevel(next){
  level=next
  for(const button of root.querySelectorAll('[data-level]'))button.setAttribute('aria-pressed',String(button.dataset.level===level))
  $('mapHint').textContent=level==='surface'?'點選降落地點 · 水平懸浮':level==='overhead'?'點選地點 · 高空俯視，按 L 原地降落':'點選地點飛往上空'
 }
 function preview(point,alt=level){
  if(point.lon>180)point={...point,lon:wrapLon(point.lon)}
  cursor=point;selection=alt
  const plan=localPlan(body,f.pos,point,alt,drive(),f.hull<40)
  $('cursorGeo').textContent=geoLabel(point)
  $('mapCross').style.left=(point.lon+180)/3.6+'%'
  $('mapCross').style.top=(90-point.lat)/1.8+'%'
  const label=drive()==='timelapse'&&plan?'模擬 '+duration(plan.duration)+' · 等待':plan?.slow?'1 g · 上限 1 km/s':'場推進 · 科幻'
  $('mapEstimate').innerHTML=plan?label+' 約 <b>'+duration(plan.playback)+'</b><br>航程 '+range(plan.distance)+'　'+(plan.adjusted?'安全高度 ':'高度 ')+range(plan.h):'請先駛離星環平面'
  if(plan?.descend)$('mapEstimate').textContent='上空 '+range(plan.h)+' → 垂直下降至約 '+range(clearance)
  ctx.drawImage(plate,0,0)
  if(!plan)return
  // Trace only the angular portions. Split the path at the map seam.
  const w=canvas.width,h=canvas.height,unit=w/canvas.clientWidth
  ctx.save();ctx.lineWidth=1.8*unit;ctx.setLineDash([6*unit,5*unit])
  ctx.shadowColor='#000';ctx.shadowBlur=4*unit;ctx.strokeStyle='#ffe1a2'
  ctx.beginPath()
  for(const leg of plan.legs){
   if(!leg.axis)continue
   let last
   for(let i=0;i<=100;i++){
    const n=leg.n.clone().applyAxisAngle(leg.axis,leg.angle*i/100)
    const p=coordinates(n)
    if(Math.abs(p.lat)===90)p.lon=coordinates(n.applyAxisAngle(leg.axis,i?-1e-5:1e-5)).lon
    const [x,y]=pixel(p,w,h)
    if(!i||Math.abs(x-last)>=w/2-1e-6)ctx.moveTo(x,y)
    else ctx.lineTo(x,y)
    last=x
   }
  }
  ctx.stroke();ctx.restore()
 }
 function daylight(){
  if(body.id==='Sun')return null
  const mask=document.createElement('canvas')
  mask.width=360;mask.height=180
  const c=mask.getContext('2d'),pixels=c.createImageData(360,180)
  const sun=body.p.clone().negate().normalize().applyQuaternion(body.rotation.clone().invert())
  for(let y=0;y<180;y++){
   const lat=(89.5-y)*deg
   const k=Math.cos(lat),vertical=sun.y*Math.sin(lat)
   for(let x=0;x<360;x++){
    const lon=(x-179.5)*deg,i=(360*y+x)*4
    const light=k*(sun.x*Math.cos(lon)-sun.z*Math.sin(lon))+vertical
    pixels.data.set([0,9,31,Math.round(135*clamp(.5-light*6))],i)
   }
  }
  c.putImageData(pixels,0,0);return mask
 }
 function draw(){
  if(root.hidden||!canvas.clientWidth)return
  const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2,devicePixelRatio)
  canvas.width=plate.width=Math.round(w*d);canvas.height=plate.height=Math.round(h*d)
  bg.scale(d,d)
  const grad=bg.createLinearGradient(0,0,0,h)
  grad.addColorStop(0,'#102c48');grad.addColorStop(.5,'#234968');grad.addColorStop(1,'#102c48')
  bg.fillStyle=grad;bg.fillRect(0,0,w,h)
  if(image)bg.drawImage(image,0,0,w,h)
  if(polar)bg.drawImage(polar,0,0,w,h*.2)
  if(shade)bg.drawImage(shade,0,0,w,h)
  bg.font=(w<500?'10':'12')+'px Mono, sans-serif'
  bg.textAlign='center';bg.textBaseline='middle'
  bg.shadowBlur=3;bg.shadowColor='black'
  for(let i=1;i<12;i++){
   const major=i===6
   bg.strokeStyle=major?'#effaff88':'#d2eaff40'
   bg.beginPath()
   bg.moveTo(w*i/12,0);bg.lineTo(w*i/12,h)
   if(i%2===0){bg.moveTo(0,h*i/12);bg.lineTo(w,h*i/12)}
   bg.stroke()
  }
  bg.fillStyle='#edf7ff'
  for(let i=-2;i<=2;i++){
   bg.fillText(i?Math.abs(i*60)+'°'+(i<0?'W':'E'):'0°',w*(.5+i/6),h-12)
   bg.fillText(i?Math.abs(i*30)+'°'+(i<0?'N':'S'):'0°',23,h*(.5+i/6))
  }
  bg.fillText('N',w*.5,13)
  function marker(p,color,r){
   const [x,y]=pixel(p,w,h)
   bg.beginPath();bg.arc(x,y,r,0,Math.PI*2);bg.fillStyle=color;bg.fill()
   bg.strokeStyle='#081427';bg.lineWidth=2;bg.stroke()
   bg.beginPath();bg.arc(x,y,r+3,0,Math.PI*2);bg.strokeStyle=color;bg.lineWidth=1;bg.stroke()
  }
  for(const site of Object.values(surveys[body.id]||{})){
   if(site.lat<90&&(body.id!=='Mars'||body.dem))marker({...site,lon:wrapLon(site.lon)},'#ffd38b',3)
   if(site.focus?.lat===-90){
    const x=w/2
    bg.beginPath();bg.moveTo(x,h);bg.lineTo(x-6,h-9);bg.lineTo(x+6,h-9)
    bg.fillStyle='#ff9870';bg.fill()
   }else if(site.focus)marker(site.focus,'#ff9870',4)
  }
  marker(current,'#66f2ff',5)
  preview(cursor,selection)
 }
 function close(){
  root.hidden=true;revision++;image=shade=body=polar=null
  canvas.width=plate.width=1
 }
 function launch(point,alt=level){
  if(fly(point,alt,drive()))close()
  else notify('目前無法繞行，請先在星環外停穩')
 }
 function open(){
  body=f.mapBody
  if(!body)return
  const high=orbitHeight(body)
  $('siteLevels').hidden=!high
  setLevel(high?'overhead':'keep')
  $('mapLight').checked=f.nightVision
  const ticket=++revision
  current=coordinates(underShip(body,f.pos))
  const saved=f.mapSite||current
  $('samePoint').textContent=(f.mapSite?'原選地點 · ':'正下方 · ')+geoLabel(saved)
  $('samePoint').onpointerenter=()=>preview(saved)
  $('samePoint').onclick=()=>launch(saved)
  cursor=saved;selection=level
  $('localTitle').textContent=body.name
  $('underShip').textContent=geoLabel(current)
  $('mapQuality').textContent=body.map?'載入底圖中…':'無表面圖 · 模型經緯網'
  $('mapSites').replaceChildren()
  for(const site of Object.values(surveys[body.id]||{})){
   if(body.id==='Mars'&&!body.dem)continue
   const btn=document.createElement('button')
   btn.textContent=site.name+(site.focus?' 側觀':'')
   const height=document.createElement('small')
   height.textContent=high?geoLabel(site):range(site.h);btn.append(height)
   btn.onpointerenter=()=>preview(site,siteLevel(site))
   btn.onclick=()=>launch(site,siteLevel(site))
   $('mapSites').append(btn)
  }
  root.hidden=false;image=null;shade=daylight()
  draw();canvas.focus({preventScroll:true})
  if(!body.map)return
  if(body.id==='Titan')loadPolar(body).then(data=>{
   if(ticket!==revision)return
   polar=data?polarMap(data):null
   $('mapQuality').textContent=data?'北極雷達合成 · 藍色為湖海':'北極雷達未載入 · 僅顯示雲層'
   draw()
  })
  const bitmap=new Image()
  bitmap.onload=()=>{
   if(ticket!==revision)return
   image=bitmap
   if(body.id==='Neptune')$('mapQuality').textContent='1989 年風暴重建 · 金色觀測點'
   else if(body.id!=='Titan')$('mapQuality').textContent=body.id==='Sun'?'光球示意圖':Object.values(surveys[body.id]||{}).some(s=>s.focus)?'橙色噴發區 · 金色側觀點':'合成底圖 · 深色為夜側'
   draw()
  }
  bitmap.onerror=()=>{if(ticket===revision)$('mapQuality').textContent='底圖未載入 · 模型經緯網'}
  bitmap.src='assets/'+body.map+'.webp'
 }
 const pick=e=>{
  const r=canvas.getBoundingClientRect()
  return mapPoint((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)
 }
 canvas.onpointermove=e=>{if(e.pointerType!=='touch')preview(pick(e))}
 canvas.onclick=e=>launch(pick(e))
 canvas.onkeydown=e=>{
  if(e.code==='Enter'){e.preventDefault();launch(cursor,selection);return}
  const step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.code]
  if(!step)return
  e.preventDefault()
  const k=e.shiftKey?1:5
  preview(mapPoint((180+cursor.lon+step[0]*k)/360,(90-cursor.lat+step[1]*k)/180))
 }
 for(const btn of root.querySelectorAll('[data-place]')){
  btn.onpointerenter=()=>preview(place(btn.dataset.place))
  btn.onclick=()=>launch(place(btn.dataset.place))
 }
 for(const btn of root.querySelectorAll('[data-level]'))btn.onclick=()=>{
  setLevel(btn.dataset.level)
  preview(cursor)
  canvas.focus({preventScroll:true})
 }
 $('localDrive').onchange=()=>{preview(cursor,selection);canvas.focus({preventScroll:true})}
 $('mapLight').onchange=()=>{f.nightVision=$('mapLight').checked}
 addEventListener('resize',draw)
 function shortcut(code){
  const key=shortcuts[code]
  const b=f.mapBody
  if(!key||!b)return false
  if(root.hidden&&(f.landing||f.free||f.speed||f.command))return false
  current=coordinates(underShip(b,f.pos))
  launch(place(key),root.hidden?(orbitHeight(b)?'overhead':'keep'):level)
  return true
 }
 return {open,close,shortcut,get opened(){return !root.hidden}}
}
