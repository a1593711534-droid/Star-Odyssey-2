import {system,fmt,C,AU,clamp,speed,range,duration} from './system.js'
import {altitude,fluid,surveyFor,plumeSite,surfaceNormal,radius,nightGain} from './environment.js'
import {flight,throttle,gears,gearFor} from './flight.js'
import {createView} from './view.js'
import {atlas} from './atlas.js'
import {localMap} from './local-map.js'
import {geoLabel,underShip,coordinates} from './local-route.js'
import {radarAt} from './polar.js'
import {keyboard} from './controls.js'
import {TRIM} from './drive.js'
import {orbitHeight} from './landing.js'
import {nearby} from './nearby.js'
import {soundtrack} from './audio.js'
const $=s=>document.getElementById(s)
const paths={
 orbit:'M18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0M5 12C-6 26 30 8 20 6l-3 1',
 land:'M12 3v13m-5-5 5 5 5-5M3 17v4h18v-4',
 globe:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M2 12h20M12 2C5 8 5 16 12 22C19 16 19 8 12 2Z',
 radar:'M12 12l8-8M15 2.46a10 10 0 1 0 6.54 6.54M12 6a6 6 0 1 0 6 6M12 11a1 1 0 1 1-.01 0M5 6l1 1',
 camera:'M3 6h12v12H3zM15 10l6-4v12l-6-4z',
 scan:'M3 9V4h5M16 4h5v5M21 15v5h-5M8 20H3v-5M2 12h5l2-4 4 8 2-4h7',
 sound:'M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14',
 mute:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2M12 17h.01',
 full:'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
 close:'M5 5l14 14M5 19L19 5',
 map:'M19.9 12A7.9 7.9 0 1 1 4.1 12a7.9 7.9 0 1 1 15.8 0M5 10C-6 22 8 19 16 13S24 4 18 6M15 4l1-2m5 4 2-1',
 target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v5m0 12v5M1 12h5m12 0h5M12 11v2M11 12h2',
 warp:'M3 4l8 8-8 8M12 4l8 8-8 8',
 pilot:'M12 2L3 21l9-4 9 4zM12 17v-6',
 shield:'M12 2L3.8 5v6q.5 7 8.2 11 7.7-4 8.2-11V5zM8.5 12l2.5 2.5 5-5',
 brake:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M2 6q-3 6 0 12M22 6q3 6 0 12M10 9v6M14 9v6',
 speed:'M2 18a10 10 0 1 1 20 0M12 14l5-6M4 11l2 1M8 6l1 2m3-3v2m6 5 2-1M13 15a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
 down:'M5 9l7 7 7-7',find:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6'
}
function icon(el,id){el.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[id]+'"/></svg>'}
for(let el of document.querySelectorAll('[data-icon]'))icon(el,el.dataset.icon)
const audio=soundtrack()
async function init(){
 const get=async (name,mode='json')=>{
  let r=await fetch('assets/'+name)
  if(!r.ok)throw Error(name)
  return r[mode]()
 }
 const sys=system(...await Promise.all([get('catalog.json'),get('orbits.json'),get('orbits.bin','arrayBuffer')]))
 await Promise.all([['Earth','earth-dem.bin',Int8Array],['Moon','lola.bin',Int8Array],['Mars','mola.bin',Int16Array]].map(async ([id,path,Grid])=>{
  try{
   let data=await get(path,'arrayBuffer')
   const bytes=2880*1440*Grid.BYTES_PER_ELEMENT
   if(new Uint8Array(data)[0]===31&&data.byteLength!==bytes){
    data=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
   }
   if(data.byteLength!==bytes)throw Error(path)
   sys.lookup[id].dem=new Grid(data)
  }catch{console.warn(id+' terrain unavailable')}
 }))
 sys.update(Date.now())
 let visits=new Set(),mute=false,activated=false,timer
 try{visits=new Set(JSON.parse(localStorage.getItem('odyssey-surveys')||'[]'));mute=localStorage.getItem('odyssey-muted')=='yes'}catch{}
 function notify(msg){
  let el=$('message');el.textContent=msg;el.style.opacity=1
  clearTimeout(timer);timer=setTimeout(()=>el.style.opacity=0,2600)
 }
 function record(b){
  if(visits.has(b.id))return
  visits.add(b.id)
  try{localStorage.setItem('odyssey-surveys',JSON.stringify([...visits]))}catch{}
 }
 function event(name,b){
  if(['capture','orbit','coast','hover','vertical','mapBrake'].includes(name))controls.clear()
  if(name==='mapBrake')notify('先減速，再飛往指定地點 · 空白鍵取消')
  if(name==='vertical'){record(b);view.setLens(null);notify('定點下降 · '+geoLabel(f.mapSite))}
  if(name==='capture')record(b)
  if(name==='orbit')notify('已入軌 · O 縮時　G 選落點　L 沿軌降落')
  if(name==='coast')notify('離軌減速 · 將在航向前方降落')
  if(name==='hover')notify('0 地面環視　U 俯視　W／S 前後　A／D 轉向　I／K 升降')
  if(['brake','arrive','hit','depth','auto','warp','repair','manual','assist','inertial','parked','obstruction'].includes(name))controls.clear()
  audio.fx(name)
  if(name=='arrive'){
   record(b)
   if(f.overhead&&!f.mapSite.focus&&f.mapSite.bearing===undefined)view.setLens('nadir')
   notify('已抵達 '+b.name+(b.region?'':' · '+range(altitude(b,f.pos)))+(f.mapSite?' · '+geoLabel(f.mapSite):b.r?' · G 天體地圖':' · 探索紀錄 '+visits.size))
  }
  if(name==='manual')notify('已解除自駕 · 維持航速')
  if(name==='parked')notify('已煞停 · 定點觀測')
  if(name==='obstruction')notify('前方有 '+b.name+' · 已停止繞行')
  if(name==='blocked')notify('航路受阻 · '+b.name+' · 已煞車，請改選航點')
  if(name==='ice')notify('穿過環面 · 微粒防護啟動')
  if(name==='depth')notify('超出深度模型 · 防護系統接手，已轉向外側')
  if(name=='hit')notify('碰撞警告  ·  '+f.damage+'  ·  '+b.name+'  ·  船體 '+f.hull+'%')
  if(name==='inertial')notify('慣性飛行 · 鬆手滑行，按住方向推進')
  if(name==='assist')notify('輔助駕駛 · 已接手配平')
  if(name=='brake')notify(f.speed?'反推煞車中':'推進中止')
  if(name=='warp'||name=='auto')$('message').style.opacity=0
  if(name=='repair'){notify('船體已修復');$('wreck').hidden=true}
 }
 const f=flight(sys,event)
 const view=await createView($('space'),sys,f)
 const controls=keyboard(f,view)
 const radar=nearby(sys,f,view,b=>{
  controls.clear();f.select(b)
  notify('已鎖定 · '+b.name+'　 T 對準　 P 自駕　 J 穿梭')
 },notify)
 record(f.target)
 function fly(b,mode,choice,limit){
  f.select(b,choice);view.reset()
  if(mode==='auto'&&f.gear!==limit)f.set(limit)
  if(mode=='manual'){f.aim();notify('已鎖定  ·  '+b.name)}
  else f.start(mode)
 }
 const chart=atlas(sys,f,visits,fly,notify)
 const globe=localMap(f,(point,level,drive)=>{
  if(!f.relocate(point,level,drive))return false
  controls.clear();view.reset();return true
 },notify)
 let sensors=false,warned=null,waitingForStop=false,waitingForOrbit=null
 function overlay(){return chart.opened||globe.opened||!$('manual').hidden}
 function close(){
  waitingForStop=false;waitingForOrbit=null;chart.close();globe.close();$('manual').hidden=$('gears').hidden=true
  controls.clear()
 }
 function toggleLocal(){
  if(globe.opened||waitingForStop){close();return}
  close()
  if(!f.mapBody){notify('抵達天體附近後可開啟天體地圖');return}
  if(!f.landing&&(f.speed||f.command)){
   f.brake();waitingForStop=true;notify('煞停後開啟天體地圖 · Esc 取消')
  }else globe.open()
 }
 function toggleMap(){
  if(chart.opened)close()
  else{close();chart.open()}
 }
 function guide(){
  let open=$('manual').hidden;close();$('manual').hidden=!open
 }
 function audioIcon(){
  icon($('sound'),audio.active?'sound':'mute')
  $('sound').title=audio.active?'靜音  N':'開啟音效與配樂  N'
 }
 function toggleAudio(){
  mute=audio.active;activated=true;audio.enable(!mute);audioIcon()
  try{localStorage.setItem('odyssey-muted',mute?'yes':'no')}catch{}
 }
 function unlock(e){
  if(activated||e.target.closest?.('#sound'))return
  if(!mute){audio.enable(true);audioIcon()}
  activated=true
 }
 document.addEventListener('pointerdown',unlock)
 for(let closeBtn of document.querySelectorAll('.close'))closeBtn.onclick=close
 $('help').onclick=guide;$('openMap').onclick=$('info').onclick=toggleMap
 $('openLocal').onclick=toggleLocal
 $('sound').onclick=toggleAudio
 $('camera').onclick=()=>{view.cockpit();$('camera').classList.toggle('on',view.cab);notify(view.cab?'駕駛艙視角':'第三人稱視角')}
 for(const lens of ['ground','nadir'])$(lens).onclick=()=>{
  if(f.landing?.stage!=='hover'&&!(lens==='nadir'&&f.overhead))return
  view.setLens(view.lens===lens?null:lens);readouts()
 }
 $('scan').onclick=()=>{sensors=!sensors;view.scan(sensors);$('sensor').hidden=!sensors;$('scan').classList.toggle('on',sensors)}
 if(!document.fullscreenEnabled&&!document.webkitFullscreenEnabled)$('full').hidden=true
 $('full').onclick=async()=>{
  let d=document,el=d.documentElement
  try{
   if(d.fullscreenElement||d.webkitFullscreenElement)await (d.exitFullscreen||d.webkitExitFullscreen).call(d)
   else await (el.requestFullscreen||el.webkitRequestFullscreen).call(el)
  }catch{notify('此瀏覽器無法使用全螢幕')}
 }
 $('pilot').onclick=()=>{
  if(f.landing)return
  if(!f.transfer)view.reset()
  if(f.mode==='manual'&&!f.free)f.set(f.capGear,'hold')
  f.start('auto')
 }
 $('warp').onclick=()=>{if(!f.landing){view.reset();f.start('warp')}}
 function landingAction(){
  if(waitingForOrbit){waitingForOrbit=null;notify('已取消入軌');return}
  if(!f.landing){
   if(!orbitHeight(f.localBody)){notify('請先抵達地球、月球或火星附近並載入測高');return}
   if(f.speed||f.command||f.free){
    waitingForOrbit=f.localBody;f.brake();notify('煞停後自動入軌 · Esc 取消');return
   }
  }
  if(f.land()){view.reset();readouts()}
  else if(f.landing?.stage==='hover')notify('請先放開方向鍵，停穩後再升空')
  else notify('請等候引導完成')
 }
 $('orbit').onclick=$('land').onclick=landingAction
 $('exitFlight').onclick=()=>{controls.clear();f.leaveGuidance();readouts()}
 $('orbitRate').onclick=()=>{f.orbitRate();readouts()}
 $('pin').onclick=()=>{controls.clear();view.reset();f.aim()}
 $('brake').onclick=()=>{waitingForOrbit=null;f.brake()}
 $('assist').onclick=()=>{f.inertial(!f.free);readouts()}
 for(const el of document.querySelectorAll('#thrustPad button,#pedals button')){
  el.onpointerdown=e=>{
   if(f.mode!=='manual'&&f.landing?.stage!=='hover')return
   const key=el.dataset.key
   if(key==='KeyW'&&!f.landing&&!f.free&&!f.cap)notify('上限為零 · 點 ＋ 選擇速度')
   e.preventDefault();el.setPointerCapture(e.pointerId);controls.change(key,true)
  }
  el.onpointerup=el.onpointercancel=el.onlostpointercapture=()=>controls.change(el.dataset.key,false)
  el.oncontextmenu=e=>e.preventDefault()
 }
 $('repair').onclick=f.repair
 function choose(n){
  if(f.mode==='manual'){
   if(f.free)f.inertial(false)
   f.setCap(n)
  }else if(f.mode==='auto'&&!f.transfer)f.set(n)
  adjust()
 }
 $('throttle').oninput=e=>choose(+e.target.value)
 function adjust(){
  let g=f.mode==='manual'?f.capGear:f.gear
  $('throttle').value=g
  document.querySelector('.ticks').style.setProperty('--val',g/13*100+'%')
  $('throttle').setAttribute('aria-valuetext',speed(throttle(g)))
 }
 $('exact').onsubmit=e=>{
  e.preventDefault()
  let value=+$('value').value*({'km/h':1/3600,'km/s':1,c:C}[$('units').value])
  if(!Number.isFinite(value)||value<0||value>5*C){notify('速度範圍為 0 至 5c');return}
  choose(gearFor(value));$('gears').hidden=true;$('value').blur()
 }
 $('dial').onclick=()=>{controls.clear();$('gears').hidden=!$('gears').hidden}
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('#dial,#gears'))$('gears').hidden=true})
 gears.forEach((k,i)=>{
  let btn=document.createElement('button');btn.dataset.g=i
  btn.textContent=i==1?'500 km/h':speed(k)
  $('gears').append(btn)
 })
 for(let el of document.querySelectorAll('[data-g]'))el.onclick=()=>{choose(+el.dataset.g);$('gears').hidden=true}
 addEventListener('keydown',e=>{
  if(e.code=='Escape'){if(!overlay())view.reset();close();return}
  if(e.target.matches?.('input:not([type=range]),select')||e.ctrlKey||e.altKey||e.metaKey)return
  if(!f.hull){if(e.code=='Enter')f.repair();return}
  if(e.code=="KeyN"&&!e.repeat){toggleAudio();return}
  if(e.code=='KeyM'&&!e.repeat){toggleMap();return}
  if(e.code=='KeyG'&&!e.repeat){toggleLocal();return}
  if(e.code=='KeyH'&&!e.repeat){guide();return}
  if(!e.repeat&&(!overlay()||globe.opened)&&globe.shortcut(e.code)){e.preventDefault();return}
  if(overlay())return
  unlock(e)
  if(e.code==='KeyY'&&!e.repeat){
   f.nightVision=!f.nightVision
   notify('暗面增亮 · '+(f.nightVision?'開啟':'關閉'))
   return
  }
  if(e.code.startsWith('Arrow')||e.code=='Space')e.preventDefault()
  if(e.repeat)return
  controls.change(e.code,true)
  if(!f.free&&f.mode==='manual'&&e.code==='KeyW'&&!f.cap)notify('上限為零 · 按 ] 或點 ＋ 選擇速度')
  const hot={KeyL:'land',KeyO:'orbitRate',KeyU:'nadir',Digit0:'ground',Numpad0:'ground',KeyB:'assist',KeyC:'camera',KeyV:'radar',KeyN:'sound',KeyR:'scan',KeyF:'full',KeyT:'pin',KeyJ:'warp',KeyP:'pilot',Space:'brake'}
  if(hot[e.code])$(hot[e.code]).click()
 })
 addEventListener('keyup',e=>controls.change(e.code,false))
 addEventListener('blur',controls.clear)
 let pointers=new Map(),canvas=$('space')
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId,[e.clientX,e.clientY,e.button])
 }
 canvas.onpointerup=canvas.onpointercancel=e=>pointers.delete(e.pointerId)
 canvas.onpointermove=e=>{
  let before=pointers.get(e.pointerId)
  if(!before)return
  let x=e.clientX,y=e.clientY
  pointers.set(e.pointerId,[x,y,before[2]])
  if(pointers.size==2){
   let other=[...pointers].find(([id])=>id!=e.pointerId)[1]
   view.zoomBy(Math.max(1,Math.hypot(x-other[0],y-other[1]))/Math.max(1,Math.hypot(before[0]-other[0],before[1]-other[1])))
   return
  }
  let dx=(x-before[0])*.003/view.zoom,dy=(before[1]-y)*.003/view.zoom
  if(before[2]==2||view.cab||view.lens||f.mode!='manual')view.pan(dx,dy)
  else f.drag(dx,dy)
 }
 canvas.onwheel=e=>{e.preventDefault();view.zoomBy(Math.exp(-e.deltaY*.0015))}
 canvas.ondblclick=()=>view.reset()
 document.addEventListener('visibilitychange',()=>{
  controls.clear();now=performance.now()
  if(activated&&!mute){audio.enable(!document.hidden);audioIcon()}
 })
 let modeLabel={manual:'手動航行',auto:'自動駕駛',warp:'星際穿梭'}
 function guidancePanel(g,dist){
  const orbit=g.stage==='orbit',hover=g.stage==='hover',entry=g.stage==='entry'
  const scale=f.timeScale>1?' · ×'+fmt(f.timeScale):''
  const sink=fmt(g.radial*1000,1)+' m/s'
  const geo=geoLabel(coordinates(underShip(f.ref,f.pos)))
  $('frame').textContent=f.ref.name+(['entry','final','vertical','hover','capture'].includes(g.stage)?'地表':'星心')
  $('mode').textContent=f.phase
  $('command').textContent=hover?(g.tangent<0?'後退 ':g.tangent>0?'前進 ':'懸停 ')+fmt(Math.abs(g.tangent)*1000,1)+' m/s':orbit?'週期 '+duration(g.period):'升降率 '+sink
  $('route').querySelector('strong').textContent=f.phase+scale
  const detail={
   capture:'目標高度 '+range(orbitHeight(f.ref)),
   burn:'圓軌道速度 '+speed(g.circular),
   orbit:geo+' · G 選落點　L 沿軌降落',
   vertical:geo+' · 淨空 '+range(dist),
   coast:'離軌 Δv '+fmt(g.dv*1000)+' m/s · '+duration(g.remaining)+' 後減速',
   entry:g.air?'熱負載 '+fmt(g.heat*100)+'% · 動壓 '+fmt(g.pressure,2)+' kPa':'下降率 '+sink,
   final:'淨空 '+range(dist)+' · '+sink,
   hover:view.lens==='ground'?geo+' · 拖曳環視':(g.assist?'地形避讓 · ':'')+geo+' · '+sink
  }
  $('route').querySelector('span').textContent=detail[g.stage]
  if(view.lens==='ground')$('route').querySelector('strong').textContent='地面鏡頭 · 離地 2 m'
  $('route').querySelector('b').style.width=100*(entry&&g.air?clamp(g.heat):g.progress)+'%'
  $('land').querySelector('span').textContent=hover?g.fixed?'返回原點上空':'升回軌道':'沿軌降落'
  $('orbitRate').querySelector('span').textContent=f.timeScale>1?'恢復實時':'縮時 ×60'
  $('exitFlight').querySelector('span').textContent=hover?'退出懸浮':'中止引導'
  $('route').querySelector('div').hidden=hover
  if(hover)$('mode').textContent=g.assist?'懸浮 · 地形避讓':'懸浮 · 地形跟隨'
 }
 function thrustKeys(hover){
  const pad=$('thrustPad')
  if(pad.dataset.hover!==String(hover)){
   pad.dataset.hover=String(hover)
   pad.setAttribute('aria-label',hover?'地表飛行':'慣性飛行推進器')
   for(const [i,key,label] of hover?[[3,'A','左轉'],[5,'D','右轉']]:[[3,'Z','左移'],[5,'X','右移']]){
    const el=pad.children[i]
    el.dataset.key='Key'+key;el.setAttribute('aria-label',label)
    el.firstChild.nodeValue=label;el.lastElementChild.textContent=key
   }
  }
  for(const el of pad.children)el.classList.toggle('engaged',controls.pressed(el.dataset.key))
 }
 function readouts(){
  let b=f.target,dist=altitude(b,f.pos),way=b.region
  if(dist<Math.max(.01,b.r*2))record(b)
  $('target').textContent=b.name
  $('target').classList.toggle('long',b.name.length>4)
  $('english').textContent=b.name==b.english||b.english.length>19?'':b.english.toUpperCase()
  $('distance').innerHTML=(view.lens==='ground'?'艦體離地':way?'航點距離':b.id=='Sun'?'距光球':fluid(b)?'距雲頂':b.dem?b.id==='Moon'?'月面高度':'地表高度':'距表面')+' <b>'+(dist<0?'−':'')+range(Math.abs(dist))+'</b>'
  let notes=[]
  if(b.region)notes.push(b.id=='oort'?'假想區域':'示意航點')
  else if(!b.map)notes.push('表面示意')
  const site=f.mapSite?.name?f.mapSite:surveyFor(b,f.observation)
  if(b.id==='Neptune'&&dist<b.r*4&&!site?.name.includes('1989'))notes.push('1989 年風暴重建')
  if(b.id==='Titan'&&dist<1600){
   if(!b.radar)notes.push(b.loadingRadar?'雷達載入中':'雷達未載入')
   else if(radarAt(b.radar,underShip(b,f.pos)))notes.push('雷達合成')
  }
  if(f.mapSite)notes.push((f.landing?.fixed?'原選地點 ':'')+geoLabel(f.mapSite))
  if(b.id==='Earth'&&dist<900&&Math.abs(underShip(b,f.pos).y)>.9945)notes.push('極區冰雪示意')
  if(site)notes.push(site.name+(site.focus?' · 噴流模擬':''))
  const litBody=f.environment?.b||f.ref
  if(nightGain(litBody,litBody.p.distanceTo(f.pos),f.gain)>.05)notes.push('暗面增亮')
  if(['Moon','Earth','Mars'].includes(b.id)&&!b.dem)notes.push('測高未載入')
  if(b.id==='Mars'&&b.dem&&dist<650)notes.push('MOLA 測高')
  if(f.environment?.b===b&&dist<500){
   const coastal=site?.name==='海岸甲烷雨'&&f.environment.rain>.01
   notes.push(coastal?'降雨模擬':f.environment.kind+' · 模擬')
  }
  if(f.ring)notes.push('環帶取樣 · 距環面 '+range(Math.abs(f.ring.height)))
  if(b.estimate)notes.push('半徑估算')
  else if(b.rUnknown)notes.push('尺寸未確認')
  $('modelNote').hidden=!notes.length;$('modelNote').textContent=notes.join(' · ')
  let v=speed(f.speed).split(' ')
  $('dial').firstElementChild.textContent=v[0]
  $('dial').firstElementChild.style.fontSize=v[0].length>7?'25px':''
  $('dial').querySelector('small').textContent=v[1]
  $('frame').textContent=f.ref?f.ref.name:'目標系'
  const cap=f.mode==='manual'?f.cap:f.command
  const free=f.free,manual=f.mode==='manual'
  const g=f.landing,hover=g?.stage==='hover',orbit=g?.stage==='orbit'
  const nearbyBody=f.mapBody
  const back=view.cab?'返回艦橋':'返回外觀'
  $('ground').hidden=!hover
  $('ground').querySelector('span').textContent=view.lens==='ground'?back:'地面環視'
  $('ground').setAttribute('aria-pressed',String(view.lens==='ground'))
  $('nadir').hidden=!hover&&!f.overhead
  $('nadir').querySelector('span').textContent=view.lens==='nadir'?back:'垂直俯視'
  $('nadir').setAttribute('aria-pressed',String(view.lens==='nadir'))
  $('groundSight').hidden=view.lens!=='nadir'
  if(view.lens==='nadir')$('groundSight').querySelector('span').textContent='艦底鏡頭 · '+geoLabel(coordinates(underShip(f.ref,f.pos)))+' · '+fmt(view.zoom,1)+'×'
  $('orbit').hidden=!!g||!orbitHeight(nearbyBody)
  $('orbit').querySelector('span').textContent=waitingForOrbit?'取消入軌':f.overhead?'原地降落':f.speed||f.command?'煞停入軌':'自由入軌'
  if($('orbit').dataset.action!==(f.overhead?'land':'orbit')){
   $('orbit').dataset.action=f.overhead?'land':'orbit'
   icon($('orbit').querySelector('i'),$('orbit').dataset.action)
  }
  $('land').hidden=!orbit&&!hover
  $('orbitRate').hidden=!orbit
  $('exitFlight').hidden=!g
  $('pilot').hidden=!!g
  $('openLocal').hidden=!nearbyBody
  $('openLocal').querySelector('span').textContent=waitingForStop?'取消看圖':orbit?'選擇落點':!g&&(f.speed||f.command)?'煞停看圖':'天體地圖'
  $('openLocal').title=(!g&&(f.speed||f.command)?'煞停後開啟':'開啟')+(nearbyBody?.name||'')+'地圖  G'
  $('assist').hidden=!manual
  $('assist').setAttribute('aria-pressed',String(free))
  $('assist').querySelector('span').textContent=free?'慣性飛行':'輔助駕駛'
  $('thrustPad').hidden=!free&&!hover
  if(hover||free)thrustKeys(hover)
  $('pedals').hidden=!manual||free
  for(const button of $('pedals').children)button.classList.toggle('engaged',controls.pressed(button.dataset.key))
  const locked=!!g||!!f.transfer||f.mode==='warp'
  document.querySelector('.ticks').hidden=document.querySelector('.presets').hidden=free||locked
  $('dial').disabled=locked
  if(locked)$('gears').hidden=true
  const stop=f.stopping,hazard=f.hazard()
  const danger=manual&&!f.holding&&!f.emergency&&f.hull&&f.gravity>=TRIM*.9
  $('warning').hidden=!hazard&&!danger
  $('warning').classList.toggle('gravity',!hazard)
  if(hazard){
   if(warned!==hazard.b)audio.fx('warning')
   $('warning').textContent='碰撞預警 · '+hazard.b.name+' · 約 '+fmt(hazard.seconds,1)+' 秒'
  }else if(danger){
   if(!warned)audio.fx('warning')
   $('warning').textContent=(free?'強引力':f.residual?'重力超出配平能力':'接近配平極限')+' · '+fmt(f.gravity*1000,2)+' m/s² · 可緊急煞車'
  }
  warned=hazard?.b||danger
  $('stopping').hidden=!manual||f.speed<.00001
  $('stopping').textContent=(stop.field?'場煞 ':'煞停 ')+range(stop.distance)+' · '+(stop.seconds<100?fmt(stop.seconds,1)+' 秒':duration(stop.seconds))
  $('drift').hidden=!manual||f.speed<.00001
  $('drift').textContent=(f.slip>Math.PI/2?'倒飛 ':'航向偏角 ')+fmt(f.slip*180/Math.PI,1)+'°'
  const thrust=100*f.effort.length()
  const state=f.emergency&&f.speed?'煞車中':f.holding&&f.gravity>TRIM?'強引力區':f.residual?'引力漂移':f.thrust>1e-6?'加速中':f.thrust<-.000001?'減速中':f.speed>cap+.00001?'超限':''
  $('command').textContent=free?(thrust>.01?'推力 '+fmt(thrust)+'%':'無推力')+' · 引力 '+fmt(f.gravity*1000,2)+' m/s²':f.mode==='warp'?'曲率推進':(manual?'手動上限 ':'自駕上限 ')+speed(cap)+(state?' · '+state:'')
  if(f.transfer)$('command').textContent=(f.transfer.slow?'限制 1 g':'場推進 · 科幻')+(f.timeScale>1?' · 時間 ×'+fmt(f.timeScale):' · 相對地表')
  $('health').style.setProperty('--val',f.hull+'%')
  $('health').style.setProperty('--hp',f.hull>55?'#a3e1fc':f.hull>25?'#ffca74':'#ff7155')
  $('status').querySelector('b').textContent=f.hull+'%'
  $('mode').innerHTML='<em></em>'+(f.hull<40?'操控受損':f.holding?'定點觀測':free?'自由航行':f.mode==='warp'?'曲率場':f.emergency?'緊急配平':f.residual?'配平超載':f.field?'場推進 · 科幻':manual?'重力配平':modeLabel[f.mode])
  $('route').hidden=f.mode=='manual'
  $('pilot').classList.toggle('on',f.mode=='auto')
  $('pilot').querySelector('span').textContent=f.transfer?'中途停留':f.mode=='auto'?'取消自駕':'自動駕駛'
  $('warp').hidden=!!f.transfer||!!g
  $('warp').querySelector('span').textContent=f.mode=='warp'?'中止穿梭':'星際穿梭'
  $('route').querySelector('strong').textContent=f.phase
  $('route').querySelector('span').textContent=f.mode=='auto'?!f.gear?'點左下角速度起航':!Number.isFinite(f.eta)?'航程重新估算中':'預計 '+duration(f.eta)+' · 光行時 '+duration(f.remaining/C):'WARP  /  '+duration(f.eta)
  if(f.transfer)$('route').querySelector('span').textContent=geoLabel(f.mapSite)+(f.timeScale>1?' · 等待 ':' · ')+duration(f.eta)
  $('route').querySelector('b').style.width=100*f.progress+'%'
  $('route').classList.toggle('flight',!!g)
  $('route').classList.toggle('hot',g?.stage==='entry'&&g.air)
  $('route').querySelector('div').hidden=false
  if(g)guidancePanel(g,dist)
  if(f.overhead)$('mode').textContent='定點觀測 · 隨地表自轉'
  if(f.pendingMap)$('mode').textContent='定點導航 · 減速中'
  if(!f.hull)$('wreck').hidden=false
  adjust()
  if(sensors){
   let r=f.pos.length()/AU
   let nearest=sys.bodies.filter(b=>b.planet).sort((a,b)=>a.p.distanceTo(f.pos)/a.r-b.p.distanceTo(f.pos)/b.r)[0]
   let n=nearest.p.distanceTo(f.pos)/nearest.r
   let field={Earth:31000,Jupiter:428000,Saturn:21000,Mercury:190,Uranus:23000,Neptune:14000}[nearest.id]
   let mag=field&&n<100?fmt(field/n**3,2)+' nT':'—'
   let zone=r<.15?'日冕附近':r<2?'內太陽系':r<3.4?'主帶日距':r<30?'外太陽系':r<50?'古柏帶日距':r<90?'散射盤日距':r<122?'日鞘':r<2000?'星際介質':'假想奧爾特雲'
   let e=f.environment
   let conditions=e?'<br>'+e.b.name+' · '+e.kind+(e.rho?'<br>氣壓 '+e.pressure.toPrecision(3)+' kPa<br>密度 '+e.rho.toPrecision(3)+' kg/m³<br>風速 '+fmt(e.wind,1)+' m/s':'')+'<br>熱防護 '+fmt(f.shield*100)+'%':''
   if(manual)conditions+='<br>引力 '+fmt(f.gravity*1000,3)+' m/s²<br>'+(free?'未配平':f.holding||f.emergency?'定點配平':f.residual?'剩餘引力 '+fmt(f.residual*1000,2)+' m/s²':'配平負載 '+fmt(100*f.gravity/TRIM)+'%')
   const plume=plumeSite(b)
   if(plume&&dist<b.r*4){
    const n=surfaceNormal(plume.focus).applyQuaternion(b.rotation)
    const origin=b.p.clone().addScaledVector(n,radius(b,n))
    conditions+='<br>'+plume.name+' · '+(b.id==='Io'?'火山噴發柱':'水氣與冰粒')+'<br>距噴發區中心 '+range(f.pos.distanceTo(origin))
   }
   if(e?.storm)conditions+='<br>雷暴活動 '+fmt(e.storm*100)+'%'+(e.lightning>.1?' · 雲內放電':'')
   if(e?.rain>.01)conditions+='<br>甲烷雨強度 '+fmt(e.rain*100)+'%'
   if(e?.jet>.01)conditions+='<br>雲流強度 '+fmt(e.jet*100)+'%'
   if(g)conditions+='<br>引力 '+fmt(f.gravity*1000,3)+' m/s²<br>升降率 '+fmt(g.radial*1000,1)+' m/s'+(g.air?'<br>再入動壓 '+fmt(g.pressure,2)+' kPa<br>熱負載 '+fmt(g.heat*100)+'%':'')
   if(b.id==='Titan'&&dist<1600){
    const radar=radarAt(b.radar,underShip(b,f.pos))
    conditions+='<br>正下方 · '+(!radar?'無雷達分類':radar>175?'液態烴海域':'陸地')
   }
   if(f.ring)conditions+='<br>距環面 '+range(Math.abs(f.ring.height))+' · 相對密度 '+fmt(f.ring.density*100)+'%<br>相對環冰 '+speed(f.ring.relative.length())
   $('sensor').innerHTML='<b>環境感測 · 模型估算</b><br>橙線 太陽風　藍線 磁場<br>'+zone+'  /  '+fmt(r,3)+' AU<br>日照 '+(1361/r**2).toPrecision(3)+' W/m²<br>太陽風質子 '+(r<90?(5/r**2).toPrecision(3)+' cm⁻³':'—')+'<br>行星偶極場 '+mag+'<br>塵埃與氣體 · '+(r>122?'星際':'行星際')+'<br>'+new Date(f.time).toISOString().slice(0,19).replace('T',' ')+' UTC'+conditions
  }
 }
 let now=performance.now(),since=0,frames=0,slow=0
 function animate(t){
  let dt=Math.max(0,(t-now)*.001);now=t
  requestAnimationFrame(animate)
  if(document.hidden||overlay())return
  dt=Math.min(.5,dt)
  controls.tick()
  f.tick(dt);view.draw(dt);audio.update(f,view.cab)
  if(waitingForOrbit){
   if(f.localBody!==waitingForOrbit||!f.emergency)waitingForOrbit=null
   else if(!f.speed){waitingForOrbit=null;landingAction()}
  }
  if(waitingForStop){
   if(!f.localBody||f.command||f.free)waitingForStop=false
   else if(!f.speed){waitingForStop=false;globe.open()}
  }
  radar.draw(t)
  $('impact').style.opacity=f.shock
  $('reentry').style.opacity=clamp((f.landing?.heat||0)*(view.cab?1.55:.88))
  since+=dt;frames++
  if(since>.095){readouts();since=0}
  if(dt>.042)slow++;else slow=Math.max(0,slow-1)
  if(slow>48&&view.scale>.69){view.low();slow=0}
 }
 readouts()
 view.draw(0)
 $('loading').hidden=true;now=performance.now();requestAnimationFrame(animate)
}
init().catch(error=>{
 console.error(error)
 $('loading').querySelector('span').textContent='載入未完成，請確認 WebGL 2 與網路連線後重新整理。'
})
