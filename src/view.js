import * as T from 'three'
import {displays} from './bridge.js'
import {terrainSurface} from './terrain.js'
import {plumeCloud} from './plumes.js'
import {altitude,axes,halfDepth,surveyFor,nightGain,vortexCenter,vortexEast,vortexNorth,vortexRadii} from './environment.js'
import {gridWidth,loadPolar} from './polar.js'
import {methaneRain,windscreen} from './rain.js'
import {instruments,surfaceFinish} from './instruments.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {V,up,minus,deg,C,AU,clamp} from './system.js'
import {surfaceV,surface,atmosphere,skydome,quadV,ringV,ringF,shockLayer} from './shaders.js'
const uniforms=obj=>Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,{value:v}]))
function rng(seed=384){
 return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
const media='assets/'
const small=['stars','earth','earth_clouds','saturn','jupiter','sun','moon','mars','mercury']
const air={Sun:[1,'ff8822'],Earth:[1,'4c9dff'],Venus:[.87,'ffc47c'],Mars:[.26,'fa8851'],Jupiter:[.4,'ffe1b3'],Saturn:[.4,'f9d192'],Uranus:[.59,'9be8ff'],Neptune:[.57,'6fb3ff'],Titan:[.75,'fca450'],Pluto:[.1,'82b4ff']}
const vec=hex=>V(...hex.match(/../g).map(x=>parseInt(x,16)/255))
function spriteMap(){
 let canvas=document.createElement('canvas')
 canvas.width=canvas.height=128
 let ctx=canvas.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64)
 for(let [t,a] of [[0,1],[.12,.76],[.25,.31],[.5,.094],[1,0]])g.addColorStop(t,'rgba(255,255,255,'+a+')')
 ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
 return new T.CanvasTexture(canvas)
}
function sprite(scene,map,color,x,y,z,w,h){
 let obj=new T.Sprite(new T.SpriteMaterial({color,map,transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
 obj.position.set(x,y,z);obj.scale.set(w,h,1);scene.add(obj);return obj
}
function skyStars(scene){
 let rand=rng(),xyz=[],colors=[]
 for(let i=0;i<7400;i++){
  let u=rand()*2-1,t=rand()*Math.PI*2,a=Math.sqrt(1-u*u)
  xyz.push(a*Math.cos(t)*120,u*120,a*Math.sin(t)*120)
  let level=rand()**3*.8+.048
  colors.push(level*(.75+rand()*.48),level,level*(.84+rand()*.59))
 }
 let geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 let dust=new T.Points(geo,new T.PointsMaterial({vertexColors:true,size:1.25,sizeAttenuation:false,depthWrite:false,transparent:true,blending:T.AdditiveBlending}))
 scene.add(dust);return dust
}
function ringSystem(b,geo,tex,mobile){
 let g=new T.Group(),dims=V(b.rings[0]/b.r,b.rings[1]/b.r,halfDepth(b)/b.r)
 let u=uniforms({dims,rings:tex,band:b.id=='Saturn'?1:b.id=='Uranus'?2:b.id=='Jupiter'?3:4,lightDir:V()})
 let ring=new T.Mesh(geo,new T.ShaderMaterial({vertexShader:ringV,fragmentShader:ringF,transparent:true,side:T.DoubleSide,depthWrite:false,uniforms:u}))
 ring.frustumCulled=false
 g.add(ring)
 let n=mobile?12000:31000,random=rng(458),coords=[]
 for(let i=0;i<n;i++){
  let t=random(),phi=2*Math.PI*random()
  if(b.id=='Saturn'&&(t<.04||t>.97||(t>.68&&t<.73&&random()>.08)))continue
  let r=dims.x+t*(dims.y-dims.x)
  coords.push(Math.cos(phi)*r,(random()-.5)*dims.z*2,Math.sin(phi)*r)
 }
 let cloud=new T.BufferGeometry()
 cloud.setAttribute('position',new T.Float32BufferAttribute(coords,3))
 let points=new T.Points(cloud,new T.PointsMaterial({size:1,sizeAttenuation:false,color:0xffe6bf,opacity:.36,transparent:true,depthWrite:false}))
 g.add(points)
 return {g,update(dir,b,tm){
  g.quaternion.copy(b.rotation)
  u.lightDir.value.copy(dir).applyQuaternion(g.quaternion.clone().invert())
  points.rotation.y=tm*.00015
 }}
}
function cockpitDust(layer,rock){
 let group=new T.Group(),rand=rng(57),m=new T.MeshStandardMaterial({color:0xe3eaf1,roughness:.83,flatShading:true})
 let field=new T.InstancedMesh(rock,m,4400)
 let local=[]
 for(let i=0;i<4400;i++){
  local.push({x:rand()-.5,y:rand()-.5,z:rand()-.5,a:rand()*7,size:rand()**3*2.2+.08})
 }
 field.frustumCulled=false
 group.add(field);layer.add(group);group.scale.setScalar(.001)
 let mat=new T.Object3D(),last=0,previous,xOffset=0,zOffset=0
 for(let i=0;i<local.length;i++){
  const brightness=.42+.58*rand()
  field.setColorAt(i,new T.Color(brightness*.94,brightness*.97,brightness))
 }
 return (b,f,tm)=>{
  group.visible=!!b&&Math.abs(f.ring?.height)<1.5
  if(!group.visible){previous=null;return}
  const zone=f.ring
  field.count=Math.ceil(4400*zone.density)
  const {radial,along,orbit,relative}=zone
  const dt=b===previous?tm-last:0
  last=tm;previous=b
  xOffset-=dt*relative.dot(along)*1000
  zOffset-=dt*relative.dot(radial)*1000
  for(let i=0;i<field.count;i++){
   const d=local[i]
   // Co-orbiting flyby view. Differential angular speed gives the nearby ice shear.
   const width=i%4===0?550:2700
   const z=((d.z*width+zOffset)%width+width*1.5)%width-width*.5
   const shift=xOffset-tm*orbit*z*1.5/zone.r
   const x=((d.x*width+shift)%width+width*1.5)%width-width*.5
   mat.position.set(x,(d.y*2*halfDepth(b)-zone.height)*1000,z)
   mat.scale.set(d.size,d.size*.63,d.size*1.3)
   mat.rotation.set(d.a+tm*.21,d.a,tm*.05)
   mat.updateMatrix();field.setMatrixAt(i,mat.matrix)
  }
  field.instanceMatrix.needsUpdate=true
  group.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(along,b.axis,radial))
 }
}
export async function createView(canvas,sys,f){
 let mobile=navigator.maxTouchPoints>0
 let renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:true,logarithmicDepthBuffer:true,powerPreference:'high-performance'})
 renderer.autoClear=false
 const sky=new T.Scene(),world=new T.Scene(),bay=world
 const camera=new T.PerspectiveCamera(55,1,.000001,3e14)
 const modelLoader=new GLTFLoader(),loader=new T.TextureLoader(),textures=new Map()
 let frame=0,tm=0,cab=false,zoom=1,distance=1,free=new T.Quaternion(),sensors=false,renderScale=mobile?1:Math.min(devicePixelRatio,1.5)
 function load(name,low=false){
  let key=name+(low&&small.includes(name)?'-sm':'')
  if(!textures.has(key))textures.set(key,loader.loadAsync(media+key+'.webp').then(t=>{
   t.wrapS=T.RepeatWrapping;t.flipY=false;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());return t
  }))
  return textures.get(key)
 }
 let [kit,hull,interior,stars,earth,cloud,night,ring]=await Promise.all([
  ...['Celestial','Odyssey','Cockpit'].map(n=>modelLoader.loadAsync(media+n+'.glb').then(v=>v.scene)),
  load('stars'),load('earth',true),load('earth_clouds',true),load('earth_nightmap'),load('rings')
 ])
 let geom=Object.fromEntries(kit.children.map(o=>[o.name,o.geometry]))
 let sU=uniforms({travel:V(),tm:0,aspect:1,focus:.5,att:new T.Matrix3(),stars,effect:0,warp:0,sun:V(),sunR:0,zenith:V(),airTint:V(),heightKm:0,airLevel:0,cloudBase:0,cloudDepth:1,cloudCover:0,submerged:0})
 let back=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:sU,vertexShader:quadV,fragmentShader:skydome,depthWrite:false,depthTest:false}))
 for(const name of ['storm','lightning','iceJet','methane','enhance'])sU[name]={value:0}
 back.frustumCulled=false;back.renderOrder=-10;sky.add(back)
 let pinpoints=skyStars(sky)
 let flare=spriteMap(),lod=new Map(),markers=new Map()
 let keyLight=new T.DirectionalLight(0xfff0dc,2.05),fill=new T.DirectionalLight(0x90bcff,1.02)
 fill.position.set(-6,3,4)
 let rim=new T.DirectionalLight(0xb5e2ff,2.9)
 rim.position.set(4,4,-5)
 bay.add(hull,interior,keyLight,fill,rim,new T.HemisphereLight(0xc5d8f5,0x49546b,1.06))
 let lightCraft=surfaceFinish(renderer,bay,hull,interior),scanner=instruments(world,sys)
 hull.scale.setScalar(.001);interior.scale.setScalar(.001)
 const plasma=uniforms({tm:0,heat:0})
 const shock=new T.Mesh(geom.Globe,new T.ShaderMaterial({
  vertexShader:surfaceV,fragmentShader:shockLayer,uniforms:plasma,
  transparent:true,depthWrite:false,blending:T.AdditiveBlending
 }))
 shock.scale.set(.103,.078,.239);world.add(shock)
 let lcd=displays(interior),glass=windscreen(interior)
 const chart=new T.Group()
 chart.position.set(0,-.64,5);interior.add(chart)
 for(let i=1;i<=5;i++){
  const r=i*.25
  const orbit=new T.Mesh(new T.RingGeometry(r-.005,r+.005,96),new T.MeshBasicMaterial({color:0x6edbff,transparent:true,opacity:.62,side:T.DoubleSide}))
  orbit.rotation.x=-Math.PI*.5
  chart.add(orbit)
  const dot=new T.Mesh(new T.SphereGeometry(.052,10,8),new T.MeshBasicMaterial({color:i===3?0xffb44d:0x77deff}))
  dot.position.set(r*Math.sin(i*4),0,r*Math.cos(i*4));chart.add(dot)
 }
 chart.add(new T.Mesh(new T.SphereGeometry(.104,16,12),new T.MeshBasicMaterial({color:0xffd69f})))
 const ambient=new T.PointLight(0x6adfff,.000022,.012,2)
 ambient.position.set(0,1,2);interior.add(ambient)
 let engines=[]
 for(let s of [-1,1])for(let [x,z,size] of [[47,150,17]]){
  let glows=[sprite(hull,flare,0x1f9aff,s*x,0,z+2,7.6*size,7.6*size),sprite(hull,flare,0x36bcff,s*x,0,z+2,11*size,.36*size)]
  let jet=sprite(hull,flare,0x33aaff,s*x,.15,z+1.06,2.3*size,5*size)
  engines.push({jet,glows,size,z})
 }
 // Jets oppose thrust in local ship coordinates. Keep the faint chamber
 // emission on the GLB while coasting, without a visible exhaust plume.
 const ports=[]
 for(const s of [-1,1]){
  for(const x of [8.7,14])ports.push([V(x*s,-4,-137.6),V(0,0,-1)])
  for(const z of [-106,112,36])ports.push([V((z<0?27:70.2)*s,0,z),V(s,0,0)])
  for(const z of [121,63,7])for(const y of [-1,1])ports.push([V(47*s,23.3*y,z),V(0,y,0)])
 }
 const jets=ports.map(([p,n])=>{
  const plume=sprite(hull,flare,0x83e3ff,0,0,0,1,1)
  return (effort,t)=>{
   const k=-n.dot(effort)
   plume.visible=k>.01
   if(!plume.visible)return
   plume.position.copy(p).addScaledVector(n,3*k)
   plume.material.opacity=.76*k
   const size=(7+21*k)*(1+.09*Math.cos(t*29+p.x))
   plume.scale.set(size,size,1)
  }
 })
 let dust=cockpitDust(bay,new T.IcosahedronGeometry(1,0))
 const rain=methaneRain(world,mobile,rng(867))
 function bodyView(b){
  let g=new T.Group(),[strength,tint]=air[b.id]||[0,b.color]
  let kind=b.id=='Sun'?1:b.id=='Earth'?2:b.id=='Saturn'?5:b.id=='Jupiter'?6:b.id==='Titan'?7:b.id==='Neptune'?8:!b.map?3:(strength<.3?4:0)
  let u=uniforms({near:0,moon:b.id==='Moon'?1:0,terrain:b.dem?1:0,tm:0,sun:V(),pole:b.axis,kind:b.map?3:kind,air:strength,tint:vec(tint),day:earth,cloud,night,ring,detail:b.id=='Sun'?1.24:1.06,shade:1})
  u.survey={value:0};u.topography={value:earth};u.tile={value:V()}
  u.radiusKm={value:b.r};u.bow={value:V()}
  u.vent={value:b.id==='Io'?1:b.id==='Enceladus'?2:0}
  for(const name of ['zenith','heightKm','airLevel','cloudBase','cloudDepth','cloudCover','storm','lightning','iceJet','methane','enhance'])u[name]=sU[name]
  Object.assign(u,uniforms({radarBlend:0,figure:axes(b),stormCenter:vortexCenter,stormEast:vortexEast,stormNorth:vortexNorth,
   stormScale:new T.Vector2(b.r/vortexRadii[0],b.r/vortexRadii[1])}))
  let geo=geom.Globe
  if(!b.map&&!b.shape&&b.r<230)geo=geom['Rock'+(b.group=='comet'?5:Math.abs([...b.id].reduce((n,x)=>n+x.charCodeAt(0),0))%5)]
  let body=new T.Mesh(geo,new T.ShaderMaterial({uniforms:u,vertexShader:surfaceV,fragmentShader:surface}))
  const terrain=b.dem?terrainSurface(b,body,mobile):null
  body.scale.copy(axes(b))
  g.add(body)
  if(b.map){
   const assign=t=>{u.day.value=t;u.kind.value=kind}
   load(b.map,true).then(assign).then(()=>small.includes(b.map)&&load(b.map).then(assign)).catch(()=>{u.kind.value=3})
   if(b.id=='Earth')load('earth_clouds').then(t=>u.cloud.value=t).catch(()=>{})
  }
  if(strength){
   let shell=new T.Mesh(geom.Globe,new T.ShaderMaterial({uniforms:u,vertexShader:surfaceV,fragmentShader:atmosphere,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
   shell.scale.copy(body.scale).multiplyScalar(u.detail.value)
   body.rotation.order='YXZ'
   g.add(shell)
  }
  let ringGroup=b.rings?ringSystem(b,geom.Annulus,ring,mobile):null
  if(ringGroup)g.add(ringGroup.g)
  const plume=plumeCloud(b,mobile,rng(2612))
  if(plume)g.add(plume.points)
  let tail
  if(b.group=='comet'){
   tail=new T.Group()
   for(let j=0;j<26;j++){
    let t=sprite(tail,flare,j%2?0x9fcfff:0xfff1c4,0,0,0,2+j*.22,2+j*.22)
    t.material.opacity=.48/(1+j*.16)
   }
   g.add(tail)
  }
  world.add(g)
  let entry={g,terrain,seen:tm,update(rel){
   terrain?.update(rel)
   this.seen=tm
   g.position.copy(rel);g.scale.setScalar(b.r)
   u.tm.value=tm;u.near.value=f.environment?.b===b?clamp((1.16-rel.length()/b.r)/.13):0
   u.survey.value=nightGain(b,rel.length(),f.gain)
   if(b.dem)u.bow.value.set(0,0,-1).applyQuaternion(f.att)
   if(b.id==='Titan'&&rel.length()<b.r*6){
    if(!b.radar&&!b.loadingRadar&&tm>=(this.retryAt||0)){
     this.retryAt=tm+60
     loadPolar(b)
    }
    if(b.radar&&!this.polar){
     const t=this.polar=new T.DataTexture(b.radar,gridWidth,gridWidth,T.RedFormat)
     t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter
     t.needsUpdate=true
     u.topography.value=t
    }
   }
   // Radar visibility is independent of the local map's night boost.
   if(this.polar)u.radarBlend.value=clamp((1600-altitude(b,f.pos))/400)
   if(b.id==='Mars'&&b.dem&&rel.length()<b.r+1250){
    const n=rel.clone().negate().normalize().applyQuaternion(b.rotation.clone().invert())
    const lon=(360-Math.atan2(n.z,n.x)/deg)%360,lat=Math.asin(n.y)/deg
    const tile=lon<263&&lon>189&&lat>1?'olympus':lon>270&&lon<340&&lat<1?'valles':null
    if(tile&&tile!==this.relief){
     this.relief=tile
     u.tile.value.z=0
     load(tile).then(t=>{
      if(this.relief!==tile)return
      u.topography.value=t
      u.tile.value.set(tile==='olympus'?216:291,tile==='olympus'?26:-5,1)
     }).catch(()=>{u.tile.value.z=0})
    }
   }
   u.sun.value.copy(b.p).negate().normalize()
   u.shade.value=1
   if(b.sat){
    let offset=minus(b.parent.p,b.p),h=offset.dot(u.sun.value)
    if(h>0&&offset.addScaledVector(u.sun.value,-h).length()<b.parent.r)u.shade.value=.09
   }
   body.quaternion.copy(b.rotation)
   plume?.update(tm,rel.length(),canvas.height*camera.projectionMatrix.elements[5]*.5,u.sun.value,u.shade.value,u.survey.value)
   if(g.children[1]&&strength)g.children[1].quaternion.copy(b.rotation)
   ringGroup?.update(u.sun.value,b,tm)
   if(tail){
    tail.visible=b.p.length()<5*AU
    tail.children.forEach((t,j)=>t.position.copy(u.sun.value).multiplyScalar(-j*.8))
   }
  }}
  lod.set(b,entry);return entry
 }
 function resize(){
  renderer.setPixelRatio(renderScale)
  renderer.setSize(innerWidth,innerHeight,false)
  camera.aspect=innerWidth/innerHeight
 }
 resize();addEventListener('resize',resize)
 const temp=V(),camQ=new T.Quaternion(),weye=V()
 const amber=new T.Color(0xffaf68),daylight=keyLight.color.clone(),cool=fill.color.clone(),edge=rim.color.clone()
 let surveyTilt=0,lens=null,panYaw=0,panPitch=0
 const optics=new T.Matrix4(),zero=V(),along=V()
 function reset(){
  free.identity();distance=zoom=1;panYaw=panPitch=0
 }
 function setLens(value){
  lens=value;reset()
 }
 function draw(dt){
  if(lens&&f.landing?.stage!=='hover'&&!(lens==='nadir'&&f.overhead))setLens(null)
  frame++;tm+=dt
  let w=f.warp,k=clamp(f.speed/C),power=f.mode==='manual'?Math.max(0,-f.effort.z):Math.max(w,k*.9,clamp(f.thrust/1e5))
  camera.fov=(54+8*k+15*w+(camera.aspect<1?10:0))/zoom
  camera.updateProjectionMatrix()
  camQ.copy(f.att).multiply(free)
  const focus=f.holding&&(f.mapSite?.focus||surveyFor(f.target,f.observation)?.focus)
  surveyTilt+=((focus ? .115-focus.pitch : 0)-surveyTilt)*(1-Math.exp(-dt*4))
  const groundLook=f.landing?clamp((8-(f.environment?.h??8))/7):0
  if(!cab)camQ.multiply(new T.Quaternion().setFromEuler(new T.Euler((-.235+surveyTilt+.095*clamp((300-(f.environment?.h??300))/200)-.14*groundLook)/zoom,.30/zoom,0,'YXZ')))
  if(cab)camQ.multiply(new T.Quaternion().setFromAxisAngle(V(1,0,0),-.035/zoom))
  camera.quaternion.copy(camQ)
  const chaseKm=distance*(camera.aspect<1?.74:camera.aspect<1.4?.56:.49)
  camera.position.copy(cab?V(0,.03074,-.0569).applyQuaternion(f.att):V(.056,.152,1).multiplyScalar(chaseKm).applyQuaternion(camQ))
  if(lens==='ground'){
   // Surface camera at the terrain under the ship. Use a local offset
   // so the two-metre eye height survives even at interplanetary scales.
   const down=minus(f.ref.p,f.pos).normalize()
   camera.position.copy(down).multiplyScalar(altitude(f.ref,f.pos)-.002)
   camera.quaternion.copy(f.att).multiply(camQ.setFromEuler(new T.Euler(panPitch-.12,panYaw,0,'YXZ')))
  }else if(lens==='nadir'){
   // A dedicated nadir instrument. Track the sub-spacecraft point even
   // when the vessel is yawed, and never change its actual attitude.
   const down=minus(f.ref.p,f.pos).normalize()
   along.set(0,0,-1).applyQuaternion(f.att).projectOnPlane(down)
   if(along.lengthSq()<1e-8)along.copy(up).applyQuaternion(f.att)
   camera.quaternion.setFromRotationMatrix(optics.lookAt(zero,down,along.normalize()))
   camera.position.set(0,0,0)
  }
  if(!lens&&f.environment?.buffet)camera.rotateX(f.environment.buffet*Math.sin(tm*29)*.009)
  if(f.shock>.005)camera.rotateZ(Math.sin(tm*66)*f.shock*.06)
  camera.updateMatrixWorld()
  sU.focus.value=Math.tan(camera.fov*deg*.5)
  sU.att.value.setFromMatrix4(camera.matrixWorld)
  sU.travel.value.copy(f.direction).transformDirection(camera.matrixWorldInverse)
  sU.sun.value.copy(sys.lookup.Sun.p).sub(f.pos).sub(camera.position)
  sU.sunR.value=sys.lookup.Sun.r/sU.sun.value.length()
  sU.sun.value.normalize()
  const env=f.environment
  sU.storm.value=env?.storm||0
  sU.lightning.value=env?.lightning||0
  sU.airLevel.value=0
  sU.methane.value=env?.b.id==='Titan'?clamp((42-env.h)/23):0
  sU.iceJet.value=env?.jet||0
  sU.enhance.value=env?nightGain(env.b,env.b.p.distanceTo(f.pos),f.gain):0
  if(env&&(env.rho||env.solar)){
   const b=env.b,h=env.h
   sU.zenith.value.copy(f.pos).sub(b.p).normalize()
   sU.airTint.value.copy(vec(air[b.id][1]))
   sU.heightKm.value=h
   sU.airLevel.value=env.solar?clamp(1-h/2600)*.14:clamp(env.rho*1.64)
   sU.submerged.value=env.depth?clamp(-h/12):0
   const layer=({Earth:[4.6,3.7,.89],Mars:[7,7,.14],Venus:[57,12,.96],Titan:[22,16,.66],Sun:[0,250,0],Jupiter:[6,19,.99],Saturn:[14,28,.94]})[b.id]||[14,23,.92]
   sU.cloudBase.value=layer[0];sU.cloudDepth.value=layer[1];sU.cloudCover.value=layer[2]
  }
  sU.tm.value=tm;sU.aspect.value=camera.aspect
  sU.effect.value=f.mode=='warp'?w:Math.max(k,w);sU.warp.value=w
  pinpoints.material.opacity=(1-sU.effect.value)*(1-Math.max(sU.methane.value,sU.iceJet.value,clamp(sU.airLevel.value*3)))
  let inside=null
  if(frame%120==0){
   // Keep shared meshes and the launch textures. Release maps for previous flybys.
   let keep=new Set(['earth-sm','earth_clouds-sm','earth_nightmap','rings','stars'])
   for(let [b,v] of lod){
    if(tm-v.seen<12||f.target===b){
     if(b.map){keep.add(b.map);keep.add(b.map+'-sm')}
     if(v.relief)keep.add(v.relief)
     if(b.id=='Earth')keep.add('earth_clouds')
     continue
    }
    v.g.traverse(o=>{
     if(o.material)o.material.dispose()
     if(o.isPoints)o.geometry.dispose()
    })
    v.polar?.dispose()
    v.terrain?.dispose();world.remove(v.g);lod.delete(b)
   }
   for(let [name,promise] of textures){
    if(keep.has(name))continue
    textures.delete(name);promise.then(t=>t.dispose()).catch(()=>{})
   }
  }
  for(let b of sys.bodies){
   if(!b.r)continue
   let rel=temp.copy(b.p).sub(f.pos),dist=rel.length(),angular=b.r/dist
   let mesh=lod.get(b),m=markers.get(b)
   let visible=angular>.00055||b.rings&&angular>.00022
   if(visible){
    mesh=mesh||bodyView(b);mesh.g.visible=true;mesh.update(rel)
    if(b.rings&&dist<b.rings[1]&&dist>b.rings[0]&&Math.abs(rel.dot(b.axis))<12)inside=b
   }else if(mesh)mesh.g.visible=false
   if(!visible&&(b.planet||b===f.target||angular>1.8e-5)&&b.id!='Sun'){
    if(!m){m=sprite(world,flare,'#'+b.color,0,0,0,1,1);markers.set(b,m)}
    m.visible=true
    m.position.copy(rel);m.scale.setScalar(dist*clamp(angular*12,.004,.013))
    m.material.opacity=clamp(angular*1e5,.22,.95)
   }else if(m)m.visible=false
  }
  dust(inside,f,tm)
  rain(f,camera,dt)
  glass(dt,env)
  scanner.draw(f,tm)
  interior.visible=cab&&!lens;hull.visible=lens==='ground'||(!cab&&!lens)
  plasma.tm.value=tm
  plasma.heat.value=clamp((f.landing?.heat||0)*2.2)
  shock.visible=!cab&&plasma.heat.value>.02
  if(shock.visible){
   shock.quaternion.copy(f.att)
   shock.position.set(0,0,.062).applyQuaternion(f.att)
  }
  interior.position.set(0,.030,-.059).applyQuaternion(f.att)
  interior.quaternion.copy(f.att);hull.quaternion.copy(f.att)
  chart.rotation.y=tm*.12
  if(cab)lcd(f,tm)
  keyLight.position.copy(sU.sun.value)
  const fog=sU.methane.value
  keyLight.color.copy(daylight).lerp(amber,fog)
  fill.color.copy(cool).lerp(amber,.78*fog)
  rim.color.copy(edge).lerp(amber,.91*fog)
  rim.position.set(4,4,-5).applyQuaternion(f.att)
  fill.position.set(-6,3,4).applyQuaternion(f.att)
  for(let {jet,glows,size,z} of engines){
   glows[0].material.opacity=.32+.66*power+.034*Math.sin(tm*21)
   jet.material.opacity=.04+power*.9
   jet.scale.y=(3+power*11)*size
   jet.position.z=z+(.5+power*4)*size
  }
  if(!cab)for(const jet of jets)jet(f.effort,tm)
  lightCraft(cab&&!lens)
  renderer.clear()
  renderer.render(sky,camera)
  renderer.clearDepth()
  renderer.render(world,camera)
 }
 function project(b,velocity=false){
  if(b)weye.copy(b.p).sub(f.pos).applyMatrix4(camera.matrixWorldInverse)
  else if(velocity)weye.copy(f.direction).transformDirection(camera.matrixWorldInverse)
  else weye.set(0,0,-1).applyQuaternion(f.att).transformDirection(camera.matrixWorldInverse)
  // Keep the true side of objects behind the observer for edge bearings.
  const m=camera.projectionMatrix.elements,z=Math.max(1e-12,Math.abs(weye.z))
  return {x:weye.x*m[0]/z,y:weye.y*m[5]/z,ahead:weye.z<0}
 }
 return {draw,resize,project,scan:scanner.toggle,setLens,get lens(){return lens},
  get cab(){return cab},cockpit(){cab=!cab;setLens(null);resize()},
  get zoom(){return zoom},zoomBy(n){const scale=zoom*n/distance;zoom=clamp(scale,1,10);distance=cab||lens?1:clamp(1/scale,1,200)},
  reset,
  pan(dx,dy){
   if(lens==='ground'){
    panYaw-=dx;panPitch=clamp(panPitch+dy,.12-Math.PI/2,.12+Math.PI/2)
   }else if(!lens)free.multiply(new T.Quaternion().setFromEuler(new T.Euler(dy,-dx,0,'YXZ')))
  },
  low(){renderScale=Math.max(.68,renderScale*.8);resize()},get scale(){return renderScale}}
}
