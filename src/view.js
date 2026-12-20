import * as T from 'three'
import {throttle} from './flight.js'
import {terrainSurface} from './terrain.js'
import {axes} from './environment.js'
import {instruments,surfaceFinish} from './instruments.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {V,up,minus,deg,C,AU,clamp,fmt,speed,range} from './system.js'
import {surfaceV,surface,atmosphere,skydome,quadV,ringV,ringF} from './shaders.js'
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
function shipDisplay(cockpit){
 let canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
 canvas.width=1400;canvas.height=224
 let map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace
 let mesh=new T.Mesh(new T.PlaneGeometry(2.59,.414),new T.MeshBasicMaterial({map}))
 mesh.position.set(0,-.805,-2.34)
 cockpit.add(mesh)
 return f=>{
  ctx.fillStyle='#03111b';ctx.fillRect(0,0,1400,224)
  function label(text,x,y,size,color='#9aeaff'){
   ctx.fillStyle=color;ctx.font=size+'px Raj, sans-serif';ctx.fillText(text,x,y)
  }
  label('REL   /   '+f.ref.english.slice(0,14).toUpperCase(),42,49,26);label(speed(f.speed),42,133,62,'white')
  label('NAV   /   '+f.mode.toUpperCase(),544,49,27,'#ffc672')
  label(f.target.english.slice(0,14).toUpperCase(),544,121,45,'white')
  label(range(f.pos.distanceTo(f.target.p)),544,185,36)
  label('INTEGRITY   '+f.hull+'%',1040,49,30)
  label(f.shield>.2?'SHIELD  '+Math.round(f.shield*100)+'%':f.environment?'ALT   '+range(f.environment.h):f.mode==='auto'?'CAP  '+speed(throttle(f.gear)):'ODYSSEY    //    02',1040,183,27,'#ffa856')
  for(let i=0;i<32;i++){
   ctx.fillStyle=i<f.hull*.32?'#7bdbff':'#293746'
   ctx.fillRect(1040+i*10,76,6,46)
   ctx.fillStyle=i<Math.max(1,Math.log10(f.speed+1)*5)?'#ffc675':'#1c465b'
   ctx.fillRect(42+i*12,165,8,20)
  }
  map.needsUpdate=true
 }
}
function ringSystem(b,geo,tex,mobile){
 let g=new T.Group(),dims=V(b.rings[0]/b.r,b.rings[1]/b.r,.012/b.r)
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
 let mat=new T.Object3D()
 return (b,f,tm)=>{
  group.visible=!!b&&Math.abs(f.ring?.height)<1.5
  if(!group.visible)return
  const zone=f.ring
  field.count=Math.ceil(4400*zone.density)
  const radial=f.pos.clone().sub(b.p).addScaledVector(b.axis,-zone.height).normalize()
  const along=V().crossVectors(b.axis,radial)
  const speed=Math.sqrt(({Saturn:37931207,Jupiter:126686530,Uranus:5793950,Neptune:6835100}[b.id]||1)/zone.r)
  for(let i=0;i<field.count;i++){
   const d=local[i]
   // Co-orbiting flyby view. Differential angular speed gives the nearby ice shear.
   const width=i%4===0?550:2700
   const drift=f.ref.id==='ice'?0:speed*1000
   const shift=tm*(drift-speed*d.z*width*1.5/zone.r)
   const x=((d.x*width+shift)%width+width*1.5)%width-width*.5
   const z=((d.z*width-zone.r*1000)%width+width*1.5)%width-width*.5
   mat.position.set(x,d.y*22-zone.height*1000,z)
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
 let sU=uniforms({tm:0,aspect:1,focus:.5,att:new T.Matrix3(),stars,effect:0,warp:0,sun:V(),sunR:0,zenith:V(),airTint:V(),heightKm:0,airLevel:0,cloudBase:0,cloudDepth:1,cloudCover:0,submerged:0})
 let back=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:sU,vertexShader:quadV,fragmentShader:skydome,depthWrite:false,depthTest:false}))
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
 let lcd=shipDisplay(interior)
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
 let dust=cockpitDust(bay,new T.IcosahedronGeometry(1,0))
 function bodyView(b){
  let g=new T.Group(),[strength,tint]=air[b.id]||[0,b.color]
  let kind=b.id=='Sun'?1:b.id=='Earth'?2:b.id=='Saturn'?5:!b.map?3:(strength<.3?4:0)
  let u=uniforms({near:0,moon:b.id==='Moon'?1:0,terrain:b.dem?1:0,tm:0,sun:V(),pole:b.axis,kind:b.map?3:kind,air:strength,tint:vec(tint),day:earth,cloud,night,ring,detail:b.id=='Sun'?1.24:1.06,shade:1})
  for(const name of ['zenith','heightKm','airLevel','cloudBase','cloudDepth','cloudCover'])u[name]=sU[name]
  let geo=geom.Globe
  if(!b.map&&b.r<230)geo=geom['Rock'+(b.group=='comet'?5:Math.abs([...b.id].reduce((n,x)=>n+x.charCodeAt(0),0))%5)]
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
   u.sun.value.copy(b.p).negate().normalize()
   u.shade.value=1
   if(b.sat){
    let offset=minus(b.parent.p,b.p),h=offset.dot(u.sun.value)
    if(h>0&&offset.addScaledVector(u.sun.value,-h).length()<b.parent.r)u.shade.value=.09
   }
   body.quaternion.copy(b.rotation)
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
 function draw(dt){
  frame++;tm+=dt
  let w=f.warp,k=clamp(f.speed/C),power=Math.max(w,k*.9,clamp(Math.log10(f.speed+1)/8),clamp(f.thrust/1e5))
  camera.fov=(54+8*k+15*w+(camera.aspect<1?10:0))/zoom
  camera.updateProjectionMatrix()
  camQ.copy(f.att).multiply(free)
  if(!cab)camQ.multiply(new T.Quaternion().setFromEuler(new T.Euler((-.235+.095*clamp((300-(f.environment?.h??300))/200))/zoom,.30/zoom,0,'YXZ')))
  if(cab)camQ.multiply(new T.Quaternion().setFromAxisAngle(V(1,0,0),-.105/zoom))
  camera.quaternion.copy(camQ)
  const chaseKm=distance*(camera.aspect<1?.74:camera.aspect<1.4?.56:.49)
  camera.position.copy(cab?V(0,.030,-.059).applyQuaternion(f.att):V(.056,.152,1).multiplyScalar(chaseKm).applyQuaternion(camQ))
  if(f.environment?.buffet)camera.rotateX(f.environment.buffet*Math.sin(tm*29)*.009)
  if(f.shock>.005)camera.rotateZ(Math.sin(tm*66)*f.shock*.06)
  camera.updateMatrixWorld()
  sU.focus.value=Math.tan(camera.fov*deg*.5)
  sU.att.value.setFromMatrix4(camera.matrixWorld)
  sU.sun.value.copy(f.pos).negate().normalize()
  sU.sunR.value=695700/f.pos.length()
  const env=f.environment
  sU.airLevel.value=0
  if(env&&(env.rho||env.solar)){
   const b=env.b,h=env.h
   sU.zenith.value.copy(f.pos).sub(b.p).normalize()
   sU.airTint.value.copy(vec(air[b.id][1]))
   sU.heightKm.value=h
   sU.airLevel.value=env.solar?clamp(1-h/2600)*.14:clamp(env.rho*1.64)
   sU.submerged.value=env.depth?clamp(-h/12):0
   const layer=({Earth:[4.6,3.7,.89],Mars:[7,7,.14],Venus:[57,12,.96],Titan:[22,16,.66],Sun:[0,250,0]})[b.id]||[14,23,.92]
   sU.cloudBase.value=layer[0];sU.cloudDepth.value=layer[1];sU.cloudCover.value=layer[2]
  }
  sU.tm.value=tm;sU.aspect.value=camera.aspect
  sU.effect.value=f.mode=='warp'?w:Math.max(k,w);sU.warp.value=w
  pinpoints.material.opacity=1-sU.effect.value
  let inside=null
  if(frame%120==0){
   // Keep shared meshes and the launch textures. Release maps for previous flybys.
   let keep=new Set(['earth-sm','earth_clouds-sm','earth_nightmap','rings','stars'])
   for(let [b,v] of lod){
    if(tm-v.seen<12||f.target===b){
     if(b.map){keep.add(b.map);keep.add(b.map+'-sm')}
     if(b.id=='Earth')keep.add('earth_clouds')
     continue
    }
    v.g.traverse(o=>{
     if(o.material)o.material.dispose()
     if(o.isPoints)o.geometry.dispose()
    })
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
  scanner.draw(f,tm)
  interior.visible=cab;hull.visible=!cab
  interior.position.set(0,.030,-.059).applyQuaternion(f.att)
  interior.quaternion.copy(f.att);hull.quaternion.copy(f.att)
  chart.rotation.y=tm*.12
  if(cab&&frame%3===0)lcd(f)
  keyLight.position.copy(sU.sun.value)
  rim.position.set(4,4,-5).applyQuaternion(f.att)
  fill.position.set(-6,3,4).applyQuaternion(f.att)
  for(let {jet,glows,size,z} of engines){
   glows[0].material.opacity=.75+.24*power+.034*Math.sin(tm*21)
   jet.material.opacity=.18+power*.76
   jet.scale.y=(3+power*11)*size
   jet.position.z=z+(.5+power*4)*size
  }
  lightCraft(cab)
  renderer.clear()
  renderer.render(sky,camera)
  renderer.clearDepth()
  renderer.render(world,camera)
 }
 function project(b){
  if(b)weye.copy(b.p).sub(f.pos).applyMatrix4(camera.matrixWorldInverse)
  else weye.set(0,0,-1).applyQuaternion(f.att).transformDirection(camera.matrixWorldInverse)
  // Keep the true side of objects behind the observer for edge bearings.
  const m=camera.projectionMatrix.elements,z=Math.max(1e-12,Math.abs(weye.z))
  return {x:weye.x*m[0]/z,y:weye.y*m[5]/z,ahead:weye.z<0}
 }
 return {draw,resize,project,scan:scanner.toggle,get cab(){return cab},cockpit(){cab=!cab;zoom=distance=1;free.identity();resize()},get zoom(){return zoom},zoomBy(n){const scale=zoom*n/distance;zoom=clamp(scale,1,10);distance=cab?1:clamp(1/scale,1,200)},reset(){zoom=distance=1;free.identity()},pan(dx,dy){free.multiply(new T.Quaternion().setFromEuler(new T.Euler(dy,-dx,0,'YXZ')))},low(){renderScale=Math.max(.68,renderScale*.8);resize()},get scale(){return renderScale}}
}
