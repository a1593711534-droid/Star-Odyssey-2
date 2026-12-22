import {clamp,deg,range} from './system.js'
import {altitude} from './environment.js'

export function closest(bodies,pos,target){
 const hits=[]
 for(const b of bodies){
  if(!b.r||b.region||b.id===target.id)continue
  const d=altitude(b,pos)
  if(hits.length===4&&d>=hits[3].d)continue
  hits.push({b,d})
  hits.sort((a,b)=>a.d-b.d)
  if(hits.length>4)hits.pop()
 }
 return hits
}

// Work in CSS pixels so an oblique arrow has the correct angle at any aspect.
export function bearing(p,w,h){
 let x=p.x*w/2,y=-p.y*h/2
 const away=!p.ahead||Math.abs(p.x)>1||Math.abs(p.y)>1
 if(away&&Math.abs(x)+Math.abs(y)<1e-7)x=1
 const angle=Math.atan2(y,x)
 const sx=(w/2-27)/Math.abs(x),sy=(h/2-27)/Math.abs(y)
 const k=away?Math.min(sx,sy):1
 return {x:w/2+x*k,y:h/2+y*k,angle,away,side:sx<sy}
}
const overlaps=(r,b)=>r.left<b.right+4&&r.right>b.left-4&&r.top<b.bottom+4&&r.bottom>b.top-4
export function place(p,w,h,width,blocked,pin=false){
 const mid=pin?26:22
 const x0=clamp(p.x,mid+1,w-mid-1),y0=clamp(p.y,mid+1,h-mid-1)
 // Nearest feasible point on a free rectangle has either the original
 // coordinate or one touching an obstacle. Also try the opposite label side.
 let chosen,score=Infinity
 const ys=[y0]
 for(const b of blocked)ys.push(b.top-mid-5,b.bottom+mid+5)
 for(const flip of [x0>w/2,x0<=w/2]){
  const dx=flip?width-mid:mid
  const xs=[x0]
  for(const b of blocked)xs.push(b.left+dx-width-5,b.right+dx+5)
  for(const x of xs){
   const left=x-dx,right=left+width
   if(left<0||right>w)continue
   const cost=(x-x0)**2*(p.away&&p.side?4:1)
   if(cost>=score)continue
   for(const y of ys){
    if(y<mid||y>h-mid)continue
    const dist=cost+(y-y0)**2*(p.away&&!p.side?4:1)
    if(dist>=score)continue
    const rect={left,right,top:y-mid,bottom:y+mid}
    if(blocked.some(b=>overlaps(rect,b)))continue
    chosen={x,y,flip,rect};score=dist
    if(score===0)break
   }
  }
  if(pin||score===0)break
 }
 // Last resort on tiny displays with several panels open.
 if(!chosen){
  const flip=x0>w/2,left=x0-(flip?width-mid:mid)
  chosen={x:x0,y:y0,flip,rect:{left,right:left+width,top:y0-mid,bottom:y0+mid}}
 }
 blocked.push(chosen.rect)
 return chosen
}
function position(el,p,spot){
 const {x,y,flip}=spot
 el.classList.toggle('away',p.away)
 el.classList.toggle('flip',flip)
 el.style.left=x+'px';el.style.top=y+'px'
 if(p.away)el.style.setProperty('--angle',p.angle/deg+45+'deg')
 const dx=p.x-x,dy=p.y-y,len=p.away?0:Math.hypot(dx,dy)
 el.classList.toggle('shifted',len>13)
 if(len>13){
  el.style.setProperty('--line',len+'px')
  el.style.setProperty('--direction',Math.atan2(dy,dx)+'rad')
 }
}
export function nearby(sys,f,view,lock,notify){
 const $=s=>document.getElementById(s)
 const root=$('contacts'),toggle=$('radar'),pin=$('pin'),aim=$('aim')
 const path=$('velocity')
 const buttons=new Map()
 let enabled=true,busy=false,worker,partial=false,rows=[],target,obstacles=[],paused=false
 let refresh=0,rescan=0,lastScan=null,lastTT=0,width=0,height=0
 function status(failed){
  if(failed&&!partial&&enabled)notify('附近偵測 · 部分小天體資料尚未載入')
  partial=failed
  toggle.title=(enabled?'隱藏':'顯示')+'附近天體  V'+(partial?' · 資料不完整':'')
 }
 toggle.onclick=()=>{
  enabled=!enabled
  toggle.classList.toggle('on',enabled)
  toggle.setAttribute('aria-pressed',String(enabled))
  root.hidden=!enabled;refresh=0;status(partial)
  notify(enabled?'附近天體偵測已開啟':'附近天體標記已隱藏')
 }
 function scan(now,limit){
  if(busy||worker===null||now<rescan)return
  if(lastScan&&lastScan.distanceTo(f.pos)<500&&Math.abs(sys.tt-lastTT)*86400<8&&!partial)return
  try{
   if(!worker){
    worker=new Worker(new URL('nearby-worker.js',import.meta.url),{type:'module'})
    worker.onmessage=({data})=>{
     busy=false;refresh=0;rows=data.rows;status(data.partial)
     if(partial)rescan=performance.now()+15000
    }
    worker.onerror=()=>{worker.terminate();worker=null;status(true)}
   }
   lastScan=f.pos.clone();lastTT=sys.tt;busy=true;rescan=now+500
   worker.postMessage({pos:f.pos.toArray(),tt:lastTT,limit,ignore:f.target.id})
  }catch{worker=null;status(true)}
 }
 function update(now){
  let hits=closest(sys.bodies,f.pos,f.target)
  scan(now,hits[3]?.d??Infinity)
  const extra=rows.filter(row=>!sys.lookup['s'+row[0]]).map(row=>sys.addMinor(row,true))
  hits=closest([...hits.map(x=>x.b),...extra],f.pos,f.target)
  for(const [id,item] of buttons)if(!hits.some(x=>x.b.id===id)){
   item.el.remove();buttons.delete(id)
  }
  for(const {b,d} of hits){
   let item=buttons.get(b.id)
   if(!item){
    const el=document.createElement('button')
    el.type='button';el.dataset.body=b.id
    el.innerHTML='<i></i><span><b></b><small></small></span>'
    el.querySelector('b').textContent=b.sb&&b.name.length>13?b.sb[0]:b.name
    el.title='鎖定 · '+b.name
    el.setAttribute('aria-label',el.title)
    el.onclick=()=>lock(sys.lookup[b.id]||sys.addMinor(b.sb))
    root.append(el)
    item={el,distance:el.querySelector('small')};buttons.set(b.id,item)
   }
   item.b=b
   item.distance.textContent=range(Math.max(0,d))
  }
 }
 function draw(now){
  const w=innerWidth,h=innerHeight
  if(paused&&f.mode!=='warp'){refresh=0;lastScan=null;rescan=0}
  paused=f.mode==='warp'
  root.hidden=!enabled||paused||!f.hull||!!view.lens
  if(f.target!==target){
   target=f.target;refresh=0;lastScan=null
  }
  if(now>=refresh||w!==width||h!==height){
   width=w;height=h;refresh=now+240
   obstacles=[...document.querySelectorAll('.brand,nav,#destination,#sensor,#route,#drive,#actions,#status,#gears,#warning,#message')].filter(el=>el.id!=='message'||el.style.opacity==='1').map(el=>el.getBoundingClientRect()).filter(r=>r.width&&r.height)
   if(!root.hidden)update(now)
  }
  const blocked=obstacles.slice(),p=bearing(view.project(f.target),w,h)
  pin.hidden=!!f.landing||f.overhead||!!f.transfer||f.warp>.14||!f.hull||f.pos.distanceTo(f.target.p)<.001
  if(!pin.hidden)position(pin,p,place(p,w,h,52,blocked,true))
  const forward=bearing(view.project(),w,h)
  aim.hidden=!!view.lens||forward.away||f.mode!=='manual'||!f.hull||(!p.away&&Math.hypot(p.x-forward.x,p.y-forward.y)<21)
  if(!aim.hidden){
   aim.style.left=forward.x+'px';aim.style.top=forward.y+'px'
  }
  path.hidden=!!view.lens||!f.hull||f.speed<.000001||f.mode==='warp'
  if(!path.hidden){
   const pt=bearing(view.project(null,true),w,h)
   // Only shift edge arrows. The flight path vector must remain exact in view.
   const spot=pt.away?place(pt,w,h,52,blocked,true):pt
   path.style.left=spot.x+'px';path.style.top=spot.y+'px'
   path.classList.toggle('away',pt.away)
   path.style.setProperty('--turn',pt.angle+'rad')
   if(!pt.away)blocked.push({left:pt.x-19,right:pt.x+19,top:pt.y-14,bottom:pt.y+14})
  }
  if(root.hidden)return
  const size=w<=720||h<520?110:136
  for(const {b,el} of buttons.values()){
   const pt=bearing(view.project(b),w,h)
   position(el,pt,place(pt,w,h,size,blocked))
  }
 }
 return {draw}
}
