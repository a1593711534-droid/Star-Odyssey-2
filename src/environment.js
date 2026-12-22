import {clamp,minus,V,deg,smooth} from './system.js'

// Body-fixed planetocentric coordinates, east-positive. The polar surveys
// frame the whole circulation system, not a point inside the upper clouds.
export const surveys={
 // lat/lon mark the ship, not the vent. Sight along the limb to see the
 // full height of the plume. Pele's 255.28° W is 104.72° E here.
 Io:{pele:{name:'佩雷火山',lat:7.29,lon:104.72,h:365,focus:{lat:-18.71,lon:104.72,h:142,pitch:-.05}}},
 Enceladus:{jets:{name:'南極冰泉',lat:-50,lon:38,h:150,focus:{lat:-90,lon:0,h:60,pitch:-.10}}},
 Mars:{
  olympus:{name:'奧林帕斯山',lat:18.4,lon:226,h:535},
  valles:{name:'水手號峽谷',lat:-13.74,lon:300.8,h:305}
 },
 Jupiter:{north:{name:'北極氣旋群',lat:90,lon:0,h:25000}},
 Saturn:{north:{name:'北極六角風暴',lat:90,lon:0,h:41000}},
 Titan:{
  ligeia:{name:'麗姬亞海',alias:'Ligeia Mare 利蓋亞海',lat:79.7,lon:112.1,h:525},
  kraken:{name:'克拉肯海',alias:'Kraken Mare',lat:68,lon:50,h:1150},
  rain:{name:'海岸甲烷雨',alias:'methane rain',lat:77.18,lon:119.3,h:6,bearing:27,pitch:-.37}
 },
 Neptune:{
  dark:{name:'大黑斑 · 1989',alias:'Great Dark Spot',lat:-22.5,lon:18,h:11400},
  cirrus:{name:'南緣伴雲',alias:'高空冰雲 cirrus',lat:-30,lon:21,h:34,bearing:86,pitch:-.19}
 }
}
export const surveyFor=(b,setting)=>surveys[b.id]?.[setting]
export const plumeSite=b=>b.id==='Io'?surveys.Io.pele:b.id==='Enceladus'?surveys.Enceladus.jets:null
export function surfaceNormal({lat,lon}){
 const a=lat*deg,l=lon*deg
 return V(Math.cos(a)*Math.cos(l),Math.sin(a),-Math.cos(a)*Math.sin(l))
}

// Kilometres on the unit sphere's local tangent plane. The vortex longitude
// registers the historic model with our texture, not an ephemeris prediction.
export const vortexCenter=surfaceNormal(surveys.Neptune.dark)
export const vortexEast=V().crossVectors(V(0,1,0),vortexCenter).normalize()
export const vortexNorth=V().crossVectors(vortexCenter,vortexEast)
export const vortexRadii=[6300,3250]
const rainCenter=surfaceNormal(surveys.Titan.rain)
export function weatherAt(b,n,h,seconds){
 const d=n.clone().applyQuaternion(b.rotation.clone().invert())
 if(b.id==='Titan'){
  const km=d.distanceTo(rainCenter)*b.r
  const front=smooth((168-km)/116)*smooth((19-h)/11)
  return {rain:front*(.72+.16*Math.sin(seconds*.43)+.12*Math.sin(seconds*.77))}
 }
 if(b.id==='Neptune'&&d.dot(vortexCenter)>0){
  const x=d.dot(vortexEast)*b.r/vortexRadii[0],y=d.dot(vortexNorth)*b.r/vortexRadii[1]
  const r=Math.hypot(x,y)
  const edge=Math.exp(-((r-1)**2)*8)
  return {edge,jet:edge*smooth((120-h)/72)}
 }
 return {}
}

// Geometry in kilometres. The gas giants use the same oblate reference as the renderer.
const equator={Jupiter:71492,Saturn:60268,Uranus:25559,Neptune:24764}
export const fluid=b=>b.id==='Sun'||!!equator[b.id]
export function axes(b){
 if(b.shape){
  const [x,y,z]=b.shape
  return V(x,z,y).divideScalar(b.r)
 }
 const a=equator[b.id]/b.r
 return a?V(a,1/(a*a),a):b.id==='s136108'?V(1.54,.72,.94):V(1,1,1)
}
const polarMeans=new WeakMap()
export function terrainHeight(data,n){
 if(!data)return 0
 let u=(.5-Math.atan2(n.z,n.x)/(2*Math.PI))*2880-.5
 const raw=Math.acos(clamp(n.y,-1,1))*1440/Math.PI-.5,v=clamp(raw,0,1439)
 let x=Math.floor(u),y=Math.floor(v),i=(x+2880)%2880,j=(i+1)%2880
 const row=k=>data[k*2880+i]*(1-u+x)+data[k*2880+j]*(u-x)
 const h=row(y)*(1-v+y)+row(Math.min(1439,y+1))*(v-y)
 if(raw===v)return .1*h
 // The DEM contains cell centres. All meridians converge to a single
 // height in the last half-cell between the polar row and each pole.
 if(!polarMeans.has(data)){
  const mean=start=>data.subarray(start,start+2880).reduce((a,b)=>a+b,0)/2880
  polarMeans.set(data,[mean(0),mean(1439*2880)])
 }
 const pole=polarMeans.get(data)[n.y>0?0:1]
 return .1*(Math.abs(n.y)>1-1e-12?pole:h+(pole-h)*2*Math.abs(raw-v))
}
export function radius(b,n){
 if(b.dem)return b.r+terrainHeight(b.dem,n.clone().applyQuaternion(b.rotation.clone().invert()))
 if(b.shape||equator[b.id]||b.id==='s136108')return b.r/n.clone().applyQuaternion(b.rotation.clone().invert()).divide(axes(b)).length()
 return b.r
}
export function altitude(b,pos){
 const v=minus(pos,b.p),d=v.length()
 return d-radius(b,v.normalize())
}
// The optics follow apparent size, independently for each visible body.
// No navigation state, point of interest or trim mode can change exposure.
export function nightGain(b,distance,gain){
 if(!b.r||b.id==='Sun')return 0
 return .72*gain*smooth((3.75-distance/b.r)/1.95)
}
export function targetHeight(b,setting){
 if(b.region)return 0
 const site=surveyFor(b,setting)
 if(site)return site.h
 // Margin for irregular shapes whose actual radius is uncertain.
 const safe=!b.shape&&!b.map&&b.r<230?.72*b.r+.22:.25
 const close={Sun:1800,Earth:7,Moon:12,Mars:18,Venus:60,Titan:40,Jupiter:30,Saturn:60,Uranus:50,Neptune:50}
 if(setting==='near')return Math.max(safe,close[b.id]??Math.min(45,Math.max(.6,b.r*.06)))
 if(typeof setting==='number')return Math.max(safe,setting)
 if(b.rings)return b.rings[1]*1.85-b.r
 return Math.max(safe,Math.min(180000,Math.pow(b.r,.81)*9.1))
}
// Approximate pressure (kPa), density (kg/m³), scale height (km), wind scale (m/s).
// These are game profiles. No weather forecast or measurement is implied.
const profiles={
 Earth:[101.325,1.225,8.5,24],Mars:[.61,.02,11,28],Venus:[9200,65,15.9,94],Titan:[147,5.3,21,32],
 Jupiter:[100,.16,27,135],Saturn:[100,.19,59,340],Uranus:[100,.42,28,190],Neptune:[100,.45,20,420]
}
export function atmosphereAt(b,height){
 const profile=profiles[b.id]
 if(!profile)return {pressure:0,rho:0}
 const [p0,rho0,H]=profile,ratio=Math.exp(clamp(-height/H,-35,5))
 return {pressure:p0*ratio,rho:rho0*ratio}
}
// Nominal full thickness of Saturn's main rings is 10 m. Other bands
// retain the generic 24 m layer until their vertical structure is modelled.
export const halfDepth=b=>b.id==='Saturn'?.005:.012
export function ringZone(b,p){
 const rel=minus(p,b.p),height=rel.dot(b.axis),r=rel.addScaledVector(b.axis,-height).length()
 const [lo,hi]=b.rings
 if(r<lo||r>hi)return null
 let sparse=b.id==='Saturn'&&r>117580&&r<122170
 const along=V().crossVectors(b.axis,rel.normalize())
 const orbit=Math.sqrt((b.gm||1)/r)
 return {b,height,r,along,radial:rel,orbit,density:(sparse?.012:b.id==='Saturn'?.85:.09)*(.82+.18*Math.sin(r*.31))}
}
export function ringMotion(zone,ref,course,speed){
 const {b,along,orbit}=zone
 const velocity=course.clone().multiplyScalar(speed)
 if(ref!==b){
  if(ref.id==='ice'&&ref.parent===b){
   const radial=minus(ref.p,b.p)
   const tangent=V().crossVectors(b.axis,radial).normalize()
   velocity.addScaledVector(tangent,Math.sqrt(b.gm/ref.a))
  }else if(ref.id!=='cassini'&&ref.velocity&&b.velocity)velocity.add(ref.velocity).sub(b.velocity)
 }
 return velocity.addScaledVector(along,-orbit)
}
export function sample(b,p,velocity,seconds){
 const h=altitude(b,p),n=minus(p,b.p).normalize(),profile=profiles[b.id],solar=b.id==='Sun'
 let wind=0,rho=0,pressure=0,buffet=0,load=0,storm=0,lightning=0
 const {rain=0,jet=0}=b.id==='Titan'||b.id==='Neptune'?weatherAt(b,n,h,seconds):{}
 const flow=V().crossVectors(b.axis,n)
 const lat=b.axis.dot(n),cell=.5+.5*Math.sin(lat*76+seconds*.19+5*n.x)*Math.cos(n.z*97-seconds*.1)
 if(profile){
  const [p0,,,w]=profile,reference=b.dem?p.distanceTo(b.p)-b.r:h
  const air=atmosphereAt(b,reference),ratio=air.pressure/p0
  pressure=air.pressure;rho=air.rho
  wind=w*(.45+cell)*Math.min(1,ratio*12)
  if(b.id==='Jupiter'){
   // A local storm cell and intermittent intracloud illumination. The
   // distribution is illustrative, with more activity towards high latitudes.
   storm=clamp((120-h)/80)*(.28+.35*cell+.37*lat*lat)
   const phase=seconds%7.7
   lightning=storm*Math.exp(-(((phase-2.1)/.19)**2))
   wind*=1+.3*storm
  }
  if(b.id==='Neptune'){
   wind=Math.min(560,wind*.76+jet*(185+65*cell))
   flow.normalize()
  }
  if(b.id==='Titan'){
   wind*=.08+.92*clamp(h/45)
   flow.normalize()
  }
  const relative=velocity.clone().addScaledVector(flow,-wind*.001).length()
  buffet=clamp(rho*4)*cell*clamp(relative*.8)*clamp(w/90)
  load=clamp(Math.sqrt(rho)*relative**3/65)
 }else if(solar)load=clamp((b.r/(b.r+Math.max(0,h)))**2)
 let kind=solar?'光球電漿':storm?'雷暴雲帶':fluid(b)?'雲頂壓力層':profile?'大氣':b.dem?'LOLA 月面':'無顯著大氣'
 if(rain>.01)kind='甲烷陣雨'
 if(jet>.1)kind='暗斑高速雲流'
 return {b,h,kind,rho,pressure,wind,flow,buffet,load,storm,lightning,rain,jet,solar,depth:fluid(b)&&h<0}
}
