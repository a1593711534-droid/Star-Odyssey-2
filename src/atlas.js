import {gears,throttle} from './flight.js'
import {orbitHeight} from './landing.js'
import {targetHeight,altitude,fluid,surveys} from './environment.js'
import {speed} from './system.js'
import {AU,C,LY,V,fmt,range,duration,ecl,kepler,groups,deg,clamp} from './system.js'
const $=s=>document.getElementById(s)
import {response,packed} from './data.js'
const regionText={
 dust:'黃道附近的行星際塵埃，使散射的日光形成黃道光。',
 belt:'主帶分布在火星與木星之間。真實間距很大，大多數位置看不見附近的小行星。',
 L4:'木星公轉方向前方約 60°，特洛伊小行星聚集區。',L5:'木星後方約 60° 的特洛伊小行星聚集區。',
 kuiper:'海王星外約 30–50 AU 的冰質天體分布區。',disc:'高偏心率天體所及的廣大空間，沒有固定外緣。',
 shock:'超音速太陽風在這附近降為次音速。位置隨方向和太陽活動變化。',
 pause:'太陽風電漿與星際介質交界，航點取 122 AU，實際位置隨方向及時間改變。',
 oort:'推測存在的球殼狀冰質小天體群，尚無直接觀測。航點位於假想內緣。',
 year:'距日一儒略光年。以光速直飛此距離需 365.25 天，以 500 km/h 約需 216 萬年。',
 ice:'B 環上方 92 公尺。冰粒分布為統計示意，高速穿越密集環面會損傷艦體。',
 cassini:'土星 A 環與 B 環之間較稀疏的區域。航點在環面上方 2 公里。'
}
function desc(b){
 if(b.region)return regionText[b.id]
 if(b.id==='Io')return '選「佩雷火山」側觀傘狀噴發柱。依航海家 1 號影像模擬，高約 300 km。'
 if(b.id==='Enceladus')return '選「南極冰泉」側觀虎紋裂隙上方的水氣與冰粒噴流。依卡西尼號影像模擬。'
 if(b.id==='Titan')return '卡西尼雷達北極湖海 · 選「海岸甲烷雨」穿過橙霧，從低空看海岸。降雨為模擬。'
 if(b.shape)return 'JPL 三軸橢球 · 表面紋理為'+(b.map?'合成圖。':'示意。')
 if(!b.map)return '表面未採用實測圖，形狀與紋理為示意。'
 if(b.id==='Earth')return b.dem?'Blue Marble 地形 · 取樣 0.125°，高程範圍 0 至 6.4 km。':'地球測高未載入，使用平均半徑。'
 if(b.id==='Moon')return b.dem?'LOLA 測高網格 · 水平取樣 0.125°，高程量化 100 m。':'月面測高未載入，使用平均半徑。'
 if(b.id==='Mars')return b.dem?'MOLA 雷射測高 · 取樣 0.125°，含插值。觀測位置可選火山與峽谷。':'火星測高未載入，使用平均半徑。'
 if(b.id==='Jupiter')return '朱諾號觀測重建 · 北極中央與環繞的八個氣旋。雲流和閃電為模擬。'
 if(b.id==='Saturn')return '卡西尼號觀測重建 · 北緯約 77° 的六角形噴射氣流。雲流為模擬。'
 if(b.id=='Sun')return '光球層與日冕的視覺模擬。'
 if(b.id==='Neptune')return '重建航海家二號 1989 年觀測的大黑斑與伴雲。1994 年該暗斑已消失。'
 if(['Venus','Uranus'].includes(b.id))return '顯示雲層或大氣外觀。'
 return '表面採合成影像，包含補繪區域。'
}
export function atlas(sys,f,visits,fly,notify){
 let opened=false,sel=f.target,filter='home',search='',page=0,cache={},start=0,points=[],samples,clicks=[],errors=new Set()
 let filters={home:'太陽系',moon:'衛星',dwarf:'矮行星',minor:'小天體',zone:'深空',log:'已探索'}

 let core=sys.bodies.slice()
 let total=Object.values(sys.counts).reduce((a,b)=>a+b,0)+core.filter(b=>!b.region).length
 for(let [k,n] of Object.entries(filters)){
  let btn=document.createElement('button');btn.textContent=n;btn.dataset.key=k
  btn.onclick=()=>{filter=k;search=$('query').value='';page=0;refresh()}
  $('filters').append(btn)
 }
 function height(){
  return $('height').value==='fixed'?clamp(+$('alt').value,.25,1e6):$('height').value
 }
 function plan(){
  const h=height()
  $('fixed').hidden=sel.region||typeof h!=='number'
  $('observation').hidden=sel.region
  $('approach').textContent=sel.region?'區域航點':h==='orbit'?'圓軌道 · '+range(orbitHeight(sel)):(sel.id==='Sun'?'光球上方 ':fluid(sel)?'雲頂上方 ':'高度 ')+range(targetHeight(sel,h))
 }
 $('height').onchange=plan;$('alt').oninput=plan
 function positions(choice){
  const menu=$('height')
  while(menu.options.length>3)menu.remove(3)
  if(orbitHeight(sel))menu.add(new Option('入軌 · 可降落','orbit'))
  if(sel.id!=='Mars'||sel.dem){
   for(const [key,site] of Object.entries(surveys[sel.id]||{}))menu.add(new Option(site.name,key))
  }
  menu.value=choice
  if(menu.selectedIndex<0)menu.value='wide'
 }
 function open(){
  sel=f.target
  positions(typeof f.observation==='number'?'fixed':f.observation)
  if(typeof f.observation==='number')$('alt').value=f.observation
  $('limit').replaceChildren()
  for(let n of [...new Set([...gears.keys(),f.gear])].sort((a,b)=>a-b)){
   $('limit').add(new Option(n?speed(throttle(n)):'0 · 待命',String(n),false,n===f.gear))
  }
  opened=true
  filter=sel.region?'zone':sel.kind=='矮行星'?'dwarf':sel.planet||sel.id=='Moon'?'home':sel.sat?'moon':'minor'
  search=$('query').value='';page=0
  $('atlas').hidden=false;refresh()
  requestAnimationFrame(draw)
  if(!samples)response('sample.json').then(r=>r.json()).then(d=>{
   samples=d
   let date=f.time/86400000+2440587.5
   points=d.map(([group,epoch,a,e,i,o,w,m,n])=>[group,kepler(a,e,i,o,w,m+(date-epoch)*n)])
   if(opened)draw()
  }).catch(()=>{})
 }
 let requestId=0,loading=false,loaded=false,activeKey,activeRows
 function buttons(enable){for(let id of ['lock','go','jump'])$(id).disabled=!enable}
 function close(){requestId++;buttons(true);$('atlas').hidden=true;opened=false}
 async function index(){
  if(loading||loaded)return
  loading=true
  try{
   cache=await packed('names.bin')
   loaded=true;errors.clear()
  }catch(e){errors.add('names')}
  loading=false
  refresh(false)
 }
 function findSite(b,query){
  return query&&Object.entries(surveys[b.id]||{}).find(([,s])=>
   s.name.includes(query)||s.alias?.toLowerCase().includes(query))
 }
 async function select(entry){
  const id=++requestId
  if(!Array.isArray(entry)){
   sel=entry
   // A planet may already be in the list before the debounced refresh.
   const match=findSite(sel,$('query').value.trim().toLowerCase())
   buttons(true);highlight(match?.[0]);return
  }
  buttons(false)
  $('facts').textContent='正在載入 '+entry[1]+' 的軌道…'
  try{
   const key=Object.keys(cache).find(k=>cache[k].includes(entry))
   const rows=activeKey===key?activeRows:await packed(key+'.json.gz')
   if(id!==requestId)return
   const full=rows.find(r=>r[0]===entry[0])
   if(!full)throw Error('catalog')
   activeKey=key;activeRows=rows
   sel=sys.addMinor(full)
   buttons(true);highlight()
  }catch(error){
   if(id===requestId)$('facts').textContent='軌道未載入，請重選天體或檢查連線。'
  }
 }
 function refresh(reset=true){
  if(!opened)return
  let searchText=search.toLowerCase(),items=[]
  for(let el of $('filters').children)el.classList.toggle('selected',filter==el.dataset.key&&!search)
  if(search||filter=='minor'||filter=='log'){
   if(reset&&(search||filter=='log'&&[...visits].some(id=>!sys.lookup[id])))index()
   items=sys.bodies.filter(b=>search?matches([b.id,b.english,b.name,b.sb?.[0],b.sb?.[1]],searchText)||findSite(b,searchText):filter=='log'?visits.has(b.id):!!b.sb)
   if(search||filter=='log'){
    for(let chunk of Object.values(cache)){
     for(let row of chunk){
      let id='s'+row[0]
      if((search?row[1].toLowerCase().includes(searchText)||row[0].toLowerCase().includes(searchText):visits.has(id))&&!sys.lookup[id])items.push(row)
     }
    }
   }
   if(search){let index=items.findIndex(exact);if(index>0)items.unshift(...items.splice(index,1))}
  }else items=core.filter(b=>filter=='home'?b.planet&&b.id!='Pluto'||b.id=='Moon':filter=='dwarf'?b.kind=='矮行星':filter=='zone'?b.region:!!b.sat)
  if(filter=='home'&&!search)items.splice(4,0,items.pop())
  if(filter=='moon'&&!search)items.sort((a,b)=>Number(!!b.map)-Number(!!a.map))

  function matches(a,t){return a.some(x=>x&&x.toLowerCase().includes(t))}
  function exact(b){return [(b.sb||b)[0],b.english,b.name].some(t=>t?.toLowerCase()==searchText)?1:0}
  let root=$('objects'),y=root.scrollTop
  root.replaceChildren()
  if(filter=='minor'&&!search){
   let text=document.createElement('p')
   text.textContent='精選天體 · 輸入編號或英文名查詢完整目錄'
   text.className='caption';root.append(text)
  }
  start=page*60
  items.slice(start,start+60).forEach(entry=>{
   let b=Array.isArray(entry)?{name:entry[1],english:entry[2],id:'s'+entry[0],color:'b7b3ab'}:entry
   let item=document.createElement('button'),icon=document.createElement('i'),label=document.createElement('span'),caption=document.createElement('small')
   item.classList.toggle('selected',b===sel);item.dataset.id=b.id
   icon.style.backgroundColor='#'+b.color
   let sm=['earth','jupiter','moon','mercury','sun','mars','saturn'].includes(b.map)?'-sm':''
   if(b.map)icon.style.backgroundImage='url(assets/'+b.map+sm+'.webp)'
   label.textContent=b.name
   caption.textContent=[b.name==b.english?b.kind:b.english,b.parent?.name].filter(Boolean).join('  /  ')
   label.append(caption);item.append(icon,label)
   if(visits.has(b.id))item.append(document.createElement('em'))
   item.onclick=()=>select(entry)
   root.append(item)
  })
  if(!items.length)root.textContent=loading?'載入目錄中…':filter=='log'?'飛近一顆天體來建立紀錄。':'沒有符合的天體'
  if(page||items.length>start+60){
   let pages=document.createElement('div');pages.className='buttons'
   for(let n of [-1,1]){
    if(n<0?!page:items.length<=start+60)continue
    let btn=document.createElement('button')
    btn.textContent=n<0?'‹ 上一頁':'下一頁 ›';btn.onclick=()=>{page+=n;refresh()}
    pages.append(btn)
   }
   root.append(pages)
  }
  root.scrollTop=reset?0:y
  $('indexCount').textContent=search?fmt(items.length)+' 筆符合'+(loading?' · 載入中…':errors.size?' · 部分目錄未載入':''):fmt(total)+' 顆天體  ·  已探索 '+fmt(visits.size)
  if(reset){requestId++;buttons(true);highlight()}
 }
 function highlight(choice){
  for(let btn of $('objects').querySelectorAll('button'))btn.classList.toggle('selected',btn.dataset.id==sel.id)
  positions(choice||$('height').value)
  plan()
  const b=sel,dist=Math.max(0,altitude(b,f.pos))
  let name=b.name+(b.english==b.name?'':'  '+b.english)
  let div=$('facts');div.replaceChildren()
  let h=document.createElement('h2'),sub=document.createElement('small')
  h.textContent=name;sub.textContent=b.kind;h.append(sub);div.append(h)
  function p(str){let el=document.createElement('p');el.textContent=str;div.append(el)}
  p((fluid(b)?b.id==='Sun'?'距光球 ':'距雲頂 ':b.region?'距航點 ':'距表面 ')+range(dist)+'　·　光行時 '+duration(dist/C))
  if(b.r)p((b.rUnknown&&!b.estimate?'半徑未確認，使用 1 km 代理':(b.sizeSource?b.sizeSource+' ':'')+(b.estimate?'估計':'')+'半徑 '+range(b.r))+(b.per?'　·　公轉 '+(b.per>800?fmt(b.per/365.25,2)+' 年':fmt(b.per,3)+' 天'):''))
  p((b.method||'示意航點')+'　·　'+desc(b))
  requestAnimationFrame(draw)
 }
 function draw(){
  if(!opened)return
  let canvas=$('map'),w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  let dpr=Math.min(devicePixelRatio,2)
  canvas.width=w*dpr;canvas.height=h*dpr
  let ctx=canvas.getContext('2d');ctx.scale(dpr,dpr)
  let R=Math.min(w*.43,h*.45),cx=w*.5,cy=h*.5
  let maxDist=Math.max(36,sel.p.length()/AU*1.2)
  let rad=a=>R*Math.log(1+6*a)/Math.log(1+maxDist*6)
  function project(v){
   let a=Math.atan2(v.z,v.x),r=rad(Math.sqrt(v.x*v.x+v.z*v.z))
   return [cx+Math.cos(a)*r,cy+Math.sin(a)*r]
  }
  function circle(x,y,r,color,outline=false){
   ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2)
   if(outline){ctx.strokeStyle=color;ctx.stroke()}else{ctx.fillStyle=color;ctx.fill()}
  }
  clicks=[]
  for(let [g,v] of points){
   if(v.length()>maxDist*1.2)continue
   let [x,y]=project(v)
   ctx.fillStyle=g=='TJN'?'#ffc3736f':g=='TNO'?'#9ccaff47':'#bdd6ed39'
   ctx.fillRect(x,y,.95,.95)
  }
  let selected=sel.parent||sel
  let labels=[]
  for(let b of [...core.filter(b=>b.planet&&b.id!='Pluto'),...(selected.planet&&selected.id!='Pluto'?[]:[selected])]){
   let locked=b===selected
   let [x,y]=project(ecl(b.p).divideScalar(AU))
   if(b.a&&b.planet)circle(cx,cy,rad(b.a/AU),'#baddff27',true)
   let r=b.id=='Sun'?7:b.id=='Jupiter'||b.id=='Saturn'?5:3.8
   ctx.shadowBlur=locked?12:6;ctx.shadowColor='#'+b.color;circle(x,y,r,'#'+b.color);ctx.shadowBlur=0
   if(locked)circle(x,y,11,'#ffcb79',true)
   ctx.font='12px Space, sans-serif'
   let text=locked?sel.name:b.name
   if((locked||w>340)&&text.length<=12){
    let width=ctx.measureText(text).width,xx=x+10,yy=y-9
    if(xx+width>w)xx=x-10-width
    for(let i=0;i<5&&labels.some(([lx,ly])=>Math.abs(lx-xx)<37&&Math.abs(ly-yy)<15);i++)yy+=16
    labels.push([xx,yy]);ctx.fillStyle=locked?'#ffd28c':'#c7d9ea';ctx.fillText(text,xx,yy)
   }
   clicks.push([x,y,b])
  }
  let [x,y]=project(ecl(f.pos).divideScalar(AU))
  if(x>4&&y>4&&x<w-4&&y<h-4){
   ctx.strokeStyle='#82eaff';ctx.beginPath();ctx.moveTo(x-6,y+12);ctx.lineTo(x,y+4);ctx.lineTo(x+6,y+12);ctx.stroke()
  }
 }
 let delay
 $('query').oninput=()=>{clearTimeout(delay);delay=setTimeout(()=>{search=$('query').value.trim();page=0;refresh()},220)}
 $('map').onclick=e=>{
  let r=$('map').getBoundingClientRect()
  let near=clicks.find(([x,y])=>Math.hypot(x-e.clientX+r.left,y-e.clientY+r.top)<15)
  if(near)select(near[2])
 }
 for(let [id,action] of [['lock','manual'],['go','auto'],['jump','warp']])$(id).onclick=()=>{close();fly(sel,action,height(),+$('limit').value)}
 addEventListener('resize',draw)
 return {open,close,get opened(){return opened}}
}
