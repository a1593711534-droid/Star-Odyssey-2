import * as T from 'three'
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
 let mesh=new T.Mesh(new T.PlaneGeometry(1.026,.164),new T.MeshBasicMaterial({map}))
 mesh.position.set(0,-.442,-1.008)
 cockpit.add(mesh)
 return f=>{
  ctx.fillStyle='#03111b';ctx.fillRect(0,0,1400,224)
  function label(text,x,y,size,color='#9aeaff'){
   ctx.fillStyle=color;ctx.font=size+'px Raj, sans-serif';ctx.fillText(text,x,y)
  }
  label('VELOCITY    /    REL',42,49,26);label(speed(f.speed),42,133,62,'white')
  label('NAV   /   '+f.mode.toUpperCase(),544,49,27,'#ffc672')
  label(f.target.english.slice(0,14).toUpperCase(),544,121,45,'white')
  label(range(f.pos.distanceTo(f.target.p)),544,185,36)
  label('INTEGRITY   '+f.hull+'%',1040,49,30)
  label('ODYSSEY    //    02',1040,183,29,'#ffa856')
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
 let group=new T.Group(),rand=rng(57),m=new T.MeshStandardMaterial({color:0x93928f,roughness:.92})
 let field=new T.InstancedMesh(rock,m,280)
 let local=[]
 for(let i=0;i<280;i++){
  local.push({x:rand()-.5,y:rand()-.5,z:rand()-.5,a:rand()*7,size:rand()**4*1.22+.04})
 }
 field.frustumCulled=false
 group.add(field);layer.add(group)
 let mat=new T.Object3D()
 return (b,f,tm)=>{
  group.visible=!!b
  if(!b)return
  for(let [i,d] of local.entries()){
   mat.position.set(((d.x+tm*.018)%1+1)%1-.5,d.y*.13,d.z).multiplyScalar(245)
   mat.scale.setScalar(d.size)
   mat.rotation.set(d.a+tm*.21,d.a,tm*.05)
   mat.updateMatrix();field.setMatrixAt(i,mat.matrix)
  }
  field.instanceMatrix.needsUpdate=true
  group.quaternion.copy(f.att).invert().multiply(b.rotation)
 }
}
export async function createView(canvas,sys,f){
 let mobile=navigator.maxTouchPoints>0
 let renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:true,logarithmicDepthBuffer:true,powerPreference:'high-performance'})
 renderer.autoClear=false
 const sky=new T.Scene(),world=new T.Scene(),bay=new T.Scene()
 const camera=new T.PerspectiveCamera(55,1,.000001,3e14),chase=new T.PerspectiveCamera(55,1,.02,350)
 const modelLoader=new GLTFLoader(),loader=new T.TextureLoader(),textures=new Map()
 let frame=0,tm=0,cab=false,zoom=1,free=new T.Quaternion(),sensors=false,renderScale=mobile?1:Math.min(devicePixelRatio,1.5)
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
 let sU=uniforms({tm:0,aspect:1,focus:.5,att:new T.Matrix3(),stars,effect:0,warp:0,sun:V(),sunR:0})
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
 let lcd=shipDisplay(interior)
 let engines=[]
 for(let s of [-1,1])for(let [x,z,size] of [[3.36,5.39,1],[5.76,4.93,.49]]){
  let glows=[sprite(hull,flare,0x1f9aff,s*x,.15,z+.24,6.9*size,5.1*size),sprite(hull,flare,0x36bcff,s*x,.15,z+.3,11*size,.36*size)]
  let jet=sprite(hull,flare,0x33aaff,s*x,.15,z+1.06,2.3*size,5*size)
  engines.push({jet,glows,size,z})
 }
 let dust=cockpitDust(bay,new T.IcosahedronGeometry(1,0))
 function bodyView(b){
  let g=new T.Group(),[strength,tint]=air[b.id]||[0,b.color]
  let kind=b.id=='Sun'?1:b.id=='Earth'?2:b.id=='Saturn'?5:!b.map?3:(strength<.3?4:0)
  let u=uniforms({tm:0,sun:V(),pole:b.axis,kind:b.map?3:kind,air:strength,tint:vec(tint),day:earth,cloud,night,ring,detail:b.id=='Sun'?1.24:1.06,shade:1})
  let geo=geom.Globe
  if(!b.map&&b.r<230)geo=geom['Rock'+(b.group=='comet'?5:Math.abs([...b.id].reduce((n,x)=>n+x.charCodeAt(0),0))%5)]
  let body=new T.Mesh(geo,new T.ShaderMaterial({uniforms:u,vertexShader:surfaceV,fragmentShader:surface}))
  if(b.id=='s136108')body.scale.set(1.54,.72,.94)
  if(b.planet&&b.r>15000&&b.id!='Sun'){
   let flatten={Jupiter:71492,Saturn:60268,Uranus:25559,Neptune:24764}[b.id]/b.r
   body.scale.set(flatten,1/flatten**2,flatten)
  }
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
  let entry={g,seen:tm,update(rel){
   this.seen=tm
   g.position.copy(rel);g.scale.setScalar(b.r)
   u.tm.value=tm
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
  camera.aspect=chase.aspect=innerWidth/innerHeight
  chase.fov=cab?60:49
  chase.updateProjectionMatrix()
 }
 resize();addEventListener('resize',resize)
 const temp=V(),camQ=new T.Quaternion(),weye=V()
 function draw(dt){
  frame++;tm+=dt
  let w=f.warp,k=clamp(f.speed/C),power=Math.max(w,k*.9,clamp(Math.log10(f.speed+1)/8))
  camera.fov=(54+8*k+15*w+(camera.aspect<1?10:0))/zoom
  camera.updateProjectionMatrix()
  camQ.copy(f.att).multiply(free)
  camera.quaternion.copy(camQ)
  if(f.shock>.005)camera.rotateZ(Math.sin(tm*66)*f.shock*.06)
  camera.updateMatrixWorld()
  sU.focus.value=Math.tan(camera.fov*deg*.5)
  sU.att.value.setFromMatrix4(camera.matrixWorld)
  sU.sun.value.copy(f.pos).negate().normalize()
  sU.sunR.value=695700/f.pos.length()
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
    world.remove(v.g);lod.delete(b)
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
  renderer.clear()
  renderer.render(sky,camera)
  renderer.clearDepth()
  renderer.render(world,camera)
  renderer.clearDepth()
  interior.visible=cab;hull.visible=!cab
  interior.position.y=.1;interior.scale.x=Math.min(1,camera.aspect/1.53)
  if(cab&&frame%4==0)lcd(f)
  camQ.copy(camera.quaternion).invert()
  keyLight.position.copy(sU.sun.value).applyQuaternion(camQ)
  let z=(camera.aspect<1?49:camera.aspect<1.4?43:39)+power*5
  hull.position.set(-z*.038,-z*.145+Math.sin(tm*1.3)*.048,-z)
  hull.rotation.set(.276+Math.sin(tm*.72)*.01,-.24+f.bank*.43,-.115+f.bank+Math.sin(tm*.8)*.009,'YXZ')
  if(free.angleTo(new T.Quaternion())>.001)hull.quaternion.premultiply(free.clone().invert())
  for(let {jet,glows,size,z} of engines){
   glows[0].material.opacity=.75+.24*power+.034*Math.sin(tm*21)
   jet.material.opacity=.18+power*.76
   jet.scale.y=(3+power*11)*size
   jet.position.z=z+(.5+power*4)*size
  }
  lightCraft(cab)
  renderer.render(bay,chase)
 }
 function project(b){
  weye.copy(b.p).sub(f.pos).applyQuaternion(camQ)
  let ahead=weye.z<0
  let v=weye.clone().project(dummy())
  return {x:v.x,y:v.y,ahead}
 }
 const proj=new T.PerspectiveCamera()
 function dummy(){proj.projectionMatrix.copy(camera.projectionMatrix);return proj}
 return {draw,resize,project,scan:scanner.toggle,get cab(){return cab},cockpit(){cab=!cab;free.identity();resize()},get zoom(){return zoom},zoomBy(n){zoom=clamp(zoom*n,1,10)},reset(){zoom=1;free.identity()},pan(dx,dy){free.multiply(new T.Quaternion().setFromEuler(new T.Euler(dy,-dx,0,'YXZ')))},low(){renderScale=Math.max(.68,renderScale*.8);resize()},get scale(){return renderScale}}
}
