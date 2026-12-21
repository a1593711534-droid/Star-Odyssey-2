import physical from './physical.json' with {type:'json'}
import {Vector3, Quaternion,Matrix4} from 'three'
import {HelioVector, RotationAxis, JupiterMoons, MakeTime} from 'astronomy-engine'
import {deg,AU,wrap,tilt,orbitInto,minorInto} from './orbits.js'
export {deg,AU,wrap}
export const V=(x,y,z)=>new Vector3(x,y,z),up=V(0,1,0),C=299792.458,LY=C*31557600
export const clamp=(a,l=0,h=1)=>Math.max(l,Math.min(h,a))
export const smooth=x=>clamp(x)**2*(3-2*clamp(x))
export const minus=(a,b)=>a.clone().sub(b)
export const fmt=(x,d=0)=>x.toLocaleString('en-US',{maximumFractionDigits:d,minimumFractionDigits:d})
export function range(k){
 if(k>=AU*5000)return fmt(k/LY,3)+' ly'
 if(k>=1e7)return fmt(k/AU,4)+' AU'
 if(k>0&&k<1)return fmt(k*1000,1)+' m'
 return fmt(k,k>=100?0:2)+' km'
}
export function speed(k){
 if(k>=.01*C-1e-8)return fmt(k/C,k>=10*C?0:4)+' c'
 if(k>=1-1e-10)return fmt(k,k<10?3:2)+' km/s'
 return fmt(k*3600,Math.abs(Math.round(k*3600)-k*3600)>.01?1:0)+' km/h'
}
export function duration(s){
 if(!Number.isFinite(s))return '—'
 if(s>=31557600)return fmt(s/31557600,1)+' 年'
 if(s>=86400)return fmt(s/86400,1)+' 天'
 if(s>=3600)return fmt(s/3600,2)+' 小時'
 if(s<1)return fmt(s,s>.01?2:5)+' 秒'
 return s>60?Math.floor(s/60)+'′ '+Math.floor(s%60)+'″':Math.ceil(s)+' 秒'
}
const planets=[
 ['Sun','太陽',695700,0,0,'fff0bb'],['Mercury','水星',2439.4,.387,87.969,'b9b2a7'],['Venus','金星',6051.8,.723,224.7,'ead1a6'],['Earth','地球',6371.0084,1,365.256,'589ff5'],['Mars','火星',3389.5,1.524,686.98,'e9895a'],['Jupiter','木星',69911,5.203,4332.59,'e1bba0'],['Saturn','土星',58232,9.54,10759.22,'ebd2a0'],['Uranus','天王星',25362,19.2,30688.5,'8dd7df'],['Neptune','海王星',24622,30.07,60182,'5589ed'],['Pluto','冥王星',1188.3,39.48,90560,'c49a7e']]
const named={Moon:'月球',Phobos:'火衛一',Deimos:'火衛二',Io:'木衛一',Europa:'木衛二',Ganymede:'木衛三',Callisto:'木衛四',Amalthea:'木衛五',Titan:'土衛六',Enceladus:'土衛二',Mimas:'土衛一',Tethys:'土衛三',Dione:'土衛四',Rhea:'土衛五',Hyperion:'土衛七',Iapetus:'土衛八',Phoebe:'土衛九',Triton:'海衛一',Nereid:'海衛二',Charon:'冥衛一',Styx:'冥衛五',Nix:'冥衛二',Kerberos:'冥衛四',Hydra:'冥衛三',Ariel:'天衛一',Umbriel:'天衛二',Titania:'天衛三',Oberon:'天衛四',Miranda:'天衛五'}
const minor={1:'穀神星',136199:'鬩神星',136108:'妊神星',136472:'鳥神星',4:'灶神星',2:'智神星',3:'婚神星',10:'健神星',16:'靈神星',433:'愛神星',101955:'貝努',162173:'龍宮',99942:'阿波菲斯',25143:'糸川',3200:'法厄同',624:'赫克托',617:'帕特羅克洛斯',10199:'女凱龍星',2060:'凱龍星',90377:'賽德娜',50000:'創神星',90482:'亡神星',225088:'共工星',486958:'天涯海角','1P':'哈雷彗星','67P':'丘留莫夫－格拉西緬科','109P':'斯威夫特－塔特爾','55P':'坦普爾－塔特爾','9P':'坦普爾一號','81P':'維爾德二號'}
const specialR={136199:1200,136108:715,136472:714,90377:497.5,50000:555,90482:455,225088:615,486958:9}
export const groups={main:'小行星帶',near:'近地與越火',trojan:'特洛伊',outer:'外太陽系',comet:'彗星'}
const groupOf=g=>({TJN:'trojan',CEN:'outer',TNO:'outer',HTC:'comet',JFc:'comet',APO:'near',AMO:'near',ATE:'near',IEO:'near',MCA:'near'}[g]||'main')
const eq=(v,s=1)=>V(v.x*s,v.z*s,-v.y*s)
const ecliptic=new Quaternion().setFromAxisAngle(V(1,0,0),tilt)
export const ecl=v=>v.clone().applyQuaternion(ecliptic.clone().invert())
export const kepler=(a,e,i,node,w,m)=>orbitInto(V(),a,e,i,node,w,m)
function plane(pole){
 let x=V().crossVectors(up,pole).normalize()
 if(x.lengthSq()<.1)x=V(1,0,0)
 return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,pole,V().crossVectors(x,pole)))
}
export const minorPosition=(sb,t)=>minorInto(V(),sb,t)
function elements(b,t){
 if(b.sb)return minorPosition(b.sb,t)
 let [,,,frame,epoch,a,e,w,m,i,o,p,pa,pn,ra,dec]=b.sat
 let d=t-epoch,delta=360*d/365.25,sign=i<90?1:-1
 if(pa)w+=delta/pa
 if(pn)o-=sign*delta/pn
 let v=kepler(a,e,i,o,w,m+360*d/p)
 if(frame=='ecliptic')return v.applyQuaternion(ecliptic)
 if(frame=='equatorial')return v.applyQuaternion(plane(b.parent.axis))
 return v.applyQuaternion(plane(V(Math.cos(dec*deg)*Math.cos(ra*deg),Math.sin(dec*deg),-Math.cos(dec*deg)*Math.sin(ra*deg))))
}
function hermite([arr,len,dt],seconds){
 let u=seconds/dt
 if(u<0||u>=len-1)return null
 let i=Math.floor(u)*6,f=u%1,q=1-f
 function dim(i){return arr[i]*q*q*(1+2*f)+arr[i+6]*f*f*(3-2*f)+dt*f*q*(q*arr[i+3]-f*arr[i+9])}
 return V(dim(i),dim(i+2),-dim(i+1))
}
const maps='Sun Mercury Venus Earth Mars Jupiter Saturn Uranus Neptune Pluto Moon Io Europa Ganymede Callisto Titan Enceladus Triton Charon Mimas Rhea Tethys Iapetus Dione Miranda Titania Oberon Ariel Umbriel'.split(' ')
export const rings={Saturn:[66900,140220],Jupiter:[92000,226000],Uranus:[38000,51400],Neptune:[41000,63000],s136108:[2252,2322],s10199:[386,408]}
export function system(catalog,info,data){
 let bodies=[],lookup={},tracks={},last,sampledAt
 for(let [k,[off,len,dt,stride]] of Object.entries(info)){
  tracks[k]=[new (stride===8?Float64Array:Float32Array)(data,off,len*6),len,dt]
 }
 function add(id,name,english,r,kind,other={},temporary=false){
  if(lookup[id])return lookup[id]
  let b={id,name,english,r,kind,gm:physical.gm[id]||0,p:V(),velocity:V(),axis:up.clone(),rotation:new Quaternion(),map:maps.includes(id)?id.toLowerCase():null,color:'b5bbc3',rings:rings[id],...other}
  if(!temporary){lookup[id]=b;bodies.push(b)}
  return b
 }
 planets.forEach(([id,name,r,a,per,color],index)=>add(id,name,id,r,index==0?'恆星':index==9?'矮行星':'行星',{index,color,a:a*AU,per,planet:true}))
 for(let sat of catalog.moons){
  let [id,parent,r]=sat
  const shape=physical.shape[id],diameter=physical.diameter[id]
  const estimated=shape?Math.cbrt(shape[0]*shape[1]*shape[2]):diameter/2
  const label=({Magaclite:'Megaclite',Philophrosyn:'Philophrosyne'})[id]||id
  add(id,named[id]||label,label,r||estimated||1,'天然衛星',{
   parent:lookup[parent],rUnknown:!r&&!estimated,estimate:!r&&!!estimated,shape,
   sizeSource:r?'JPL':shape?'JPL 三軸等體積':diameter?'Sheppard':'',a:sat[5],per:sat[11],sat,color:id=='Titan'?'f6b969':id=='Io'?'efcf83':'c5c1b8'})
 }
 function addMinor(sb,temporary=false){
  let [des,fullname,g,r]=sb,group=groupOf(g),dwarf=['1','136199','136108','136472'].includes(des)
  let eng=minor[des]?fullname.replace(/^\d+ /,'').split(' (')[0]:fullname
  let b=add('s'+des,minor[des]||fullname,eng,specialR[des]||Math.abs(r)||1,dwarf?'矮行星':g=='CEN'?'半人馬小行星':g=='TNO'?'海王星外天體':groups[group],{sb,group,a:sb[5]*AU,per:360/sb[11],rUnknown:r<=0&&!specialR[des],estimate:r<0||!!specialR[des],map:des=='1'?'ceres':des=='4'?'vesta':null,color:group=='outer'?'cc9a87':'c2b49d'},temporary)
  if(last)locate(b,...last)
  return b
 }
 catalog.major.forEach(sb=>addMinor(sb))
 const regions=[
 ['dust','黃道塵埃','Zodiacal dust',1.4,.1],['belt','主小行星帶','Main belt',2.76,2],['L4','木星前導群','Trojan L4',5.2,0],['L5','木星後隨群','Trojan L5',5.2,0],['kuiper','古柏帶','Kuiper belt',44,1],['disc','散射盤','Scattered disc',79,2],['shock','終端震波','Termination shock',90,3],['pause','日球層頂','Heliopause',122,2],['oort','奧爾特雲','Oort cloud',3000,1],['year','一光年標記','Light year',LY/AU,0]
 ]
 for(let [id,name,label,au,ang] of regions)add(id,name,label,0,'深空航點',{a:au*AU,ang,region:true,color:'90cfed'})
 let saturn=lookup.Saturn
 add('ice','土星 B 環近飛','B ring flyby',0,'星環航點',{region:true,parent:saturn,a:108000})
 add('cassini','卡西尼縫','Cassini Division',0,'星環航點',{region:true,parent:saturn,a:119500})
 function locate(b,date,t,seconds,gal){
  if(b.region){
   if(b.id==='cassini'||b.id==='ice')b.p.copy(V(b.a,b.id==='ice'?.092:2,0).applyAxisAngle(up,b.id==='ice'?seconds*Math.sqrt(saturn.gm/b.a**3):0).applyQuaternion(plane(saturn.axis))).add(saturn.p)
   else if(b.id.startsWith('L'))b.p.copy(lookup.Jupiter.p).applyAxisAngle(up.clone().applyQuaternion(ecliptic),b.id=='L4'?Math.PI/3:-Math.PI/3)
   else b.p.set(b.a,0,0).applyAxisAngle(up,b.ang).applyQuaternion(ecliptic)
   return
  }
  let v=tracks[b.id]&&hermite(tracks[b.id],seconds),spin=0
  b.method=v?'JPL Horizons 插值':'軌道根數近似'
  if(b.planet||b.id=='Moon'){
   let ax=RotationAxis(b.id,date)
   b.axis.copy(eq(ax.north)).normalize()
   spin=ax.spin
  }
  if(!v){
   if(b.planet||b.id=='Moon'){
    v=eq(HelioVector(b.id,date),AU)
    if(b.id=='Moon')v.sub(eq(HelioVector('Earth',date),AU))
    b.method='Astronomy Engine'
   }else if(b.sat&&gal[b.id.toLowerCase()]){
    v=eq(gal[b.id.toLowerCase()],AU)
    b.method='Astronomy Engine'
   }else v=elements(b,t)
  }
  if(b.sat&&b.id!='Moon'){
   b.axis.copy(b.parent.axis)
   let rel=v.clone().applyQuaternion(plane(b.axis).invert())
   spin=Math.atan2(rel.z,-rel.x)/deg
  }else if(b.sb)spin=b.sb[12]?t*24*360/b.sb[12]:0
  b.rotation.copy(plane(b.axis)).multiply(new Quaternion().setFromAxisAngle(up,deg*wrap(spin)))
  b.p.copy(v)
  if(b.parent)b.p.add(b.parent.p)
 }
 function update(ms){
  let date=MakeTime(new Date(ms)),seconds=(date.tt+2451545-2461345.5)*86400
  last=[date,date.tt,seconds,JupiterMoons(date)]
  // Estimate motion from successive ephemerides. Very short sampling periods
  // amplify millisecond quantisation, and time skips invalidate old positions.
  const interval=(ms-sampledAt)/1000,refresh=!(interval>=0&&interval<.25)
  for(let b of bodies){
   locate(b,...last)
   if(!refresh)continue
   if(b.previous&&interval>0&&interval<=2)b.velocity.subVectors(b.p,b.previous).divideScalar(interval)
   else b.velocity.set(0,0,0)
   ;(b.previous??=V()).copy(b.p)
  }
  if(refresh)sampledAt=ms
 }
 return {bodies,ringBodies:bodies.filter(b=>b.rings),lookup,update,addMinor,get tt(){return last[1]},counts:catalog.counts}
}
