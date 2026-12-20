import * as T from 'three'
import {V,AU,minus,deg,clamp,up,kepler} from './system.js'
export function instruments(world,sys){
 const group=new T.Group()
 world.add(group);group.visible=false
 const magnets={Mercury:1.4,Earth:10,Jupiter:51,Saturn:18,Uranus:18,Neptune:22}
 const clouds=new T.Group(),magnet=new T.Group()
 group.add(clouds,magnet)
 const model=[]
 for(let lon=0;lon<2*Math.PI;lon+=Math.PI/5)for(let limit of [1.45,2.4,4.5,8,14,28,50]){
  let max=Math.acos(1/Math.sqrt(limit))
  function line(n){
   let a=max*(n/26-1),r=limit*Math.cos(a)**2
   return [r*Math.cos(a)*Math.cos(lon),r*Math.sin(a),r*Math.cos(a)*Math.sin(lon)]
  }
  for(let i=0;i<52;i++)model.push(...line(i),...line(i+1))
 }
 const field=new T.BufferGeometry()
 field.setAttribute('position',new T.Float32BufferAttribute(model,3))
 magnet.add(new T.LineSegments(field,new T.LineBasicMaterial({color:0x64e4fb,depthWrite:false,transparent:true,opacity:.21,blending:T.AdditiveBlending})))
 const ecliptic=V(1,0,0)
 let samples,ready=false
 function populate(){
  if(!samples)return
  const sets={main:[],TJN:[],TNO:[],CEN:[],oort:[]},jd=Date.now()/86400000+2440587.5
  for(let [g,epoch,a,e,i,o,w,m,n] of samples){
   let v=kepler(a*AU,e,i,o,w,m+(jd-epoch)*n).applyAxisAngle(ecliptic,23.4392911*deg)
   ;(sets[g]||sets.main).push(...v.toArray())
  }
  for(let j=0;j<4500;j++){
   let r=2000*AU*(50**Math.random()),phi=Math.random()*2*Math.PI,y=Math.random()*2-1,t=Math.sqrt(1-y*y)
   sets.oort.push(r*t*Math.cos(phi),r*y,r*t*Math.sin(phi))
  }
  for(let [key,arr] of Object.entries(sets)){
   let geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.Float32BufferAttribute(arr,3))
   let cloud=new T.Points(geo,new T.PointsMaterial({color:({TJN:0xffbb55,TNO:0x75b7fa,CEN:0xfc7c5d,oort:0xa8adea})[key]||0x98cabc,size:key=='oort'?1.4:2,sizeAttenuation:false,transparent:true,opacity:.56,depthWrite:false}))
   cloud.name=key;cloud.frustumCulled=false;clouds.add(cloud)
  }
 }
 const windGeo=new T.BufferGeometry()
 let windPositions=new T.BufferAttribute(new Float32Array(420*6),3)
 windGeo.setAttribute('position',windPositions)
 let wind=new T.LineSegments(windGeo,new T.LineBasicMaterial({color:0xffbd69,depthWrite:false,transparent:true,opacity:.39,blending:T.AdditiveBlending}))
 wind.frustumCulled=false;group.add(wind)
 let seeds=Array.from({length:420},()=>[Math.random(),Math.random()*2-1,Math.random()*2-1])
 function toggle(value){
  group.visible=value
  if(value&&!ready){
   ready=true
   fetch('assets/sample.json').then(r=>r.json()).then(d=>{samples=d;populate()}).catch(()=>{ready=false})
  }
 }
 function draw(f,t){
  if(!group.visible)return
  clouds.position.copy(f.pos).negate()
  let au=f.pos.length()/AU
  let nearest=null,n=Infinity
  for(let id of Object.keys(magnets)){
   let b=sys.lookup[id],r=b.p.distanceTo(f.pos)/b.r
   if(r<n){n=r;nearest=b}
  }
  let limit=magnets[nearest.id]
  magnet.visible=n<limit*3
  if(magnet.visible){
   magnet.position.copy(nearest.p).sub(f.pos)
   magnet.quaternion.setFromUnitVectors(up,nearest.axis)
   magnet.scale.setScalar(nearest.r)
   let count=[1.45,2.4,4.5,8,14,28,50].filter(x=>x<limit*1.05).length
   if(field.drawRange.count!==104*count){
    let indices=[]
    for(let i=0;i<10;i++)for(let j=0;j<count*104;j++)indices.push(i*7*104+j)
    field.setIndex(indices);field.setDrawRange(0,indices.length)
   }
  }
  for(let cloud of clouds.children)cloud.visible=cloud.name!='oort'||au>1800
  wind.visible=au<122
  if(wind.visible){
   wind.quaternion.setFromUnitVectors(V(1,0,0),f.pos.clone().normalize())
   let scale=magnet.visible?nearest.r*3:50000
   let rate=au<90?1:.27
   for(let i=0;i<seeds.length;i++){
    let [s,y,z]=seeds[i],x=(s+t*.16*rate)%1*2-1
    if(magnet.visible&&x*x+y*y+z*z<.054)z+=.25
    windPositions.setXYZ(i*2,x*scale,y*scale,z*scale)
    windPositions.setXYZ(i*2+1,(x+.034*rate)*scale,y*scale,z*scale)
   }
   windPositions.needsUpdate=true
  }
 }
 return {draw,toggle}
}
// Small physically based studio reflections for cabin glass, ceramics and machined edges.
export function surfaceFinish(renderer,bay,hull,interior){
 const w=128,h=64,src=new Float32Array(w*h*4)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  let k=(y*w+x)*4,level=.015+.04*y/h
  if(y>34&&y<47&&x>15&&x<27)level=2.9
  if(y>=24&&y<32&&x>=72&&x<81)level=1.8
  if(y>42&&y<45&&x>=93&&x<118)level=5.5
  src.set([level*.79,level*.91,level*1.12,1],k)
 }
 let tex=new T.DataTexture(src,w,h,T.RGBAFormat,T.FloatType)
 tex.mapping=T.EquirectangularReflectionMapping;tex.needsUpdate=true
 if(renderer.extensions.has('EXT_color_buffer_float')){
  let gen=new T.PMREMGenerator(renderer)
  bay.environment=gen.fromEquirectangular(tex).texture
  gen.dispose();tex.dispose()
 }
 for(let craft of [hull,interior])craft.traverse(o=>{
  if(!o.isMesh||!o.material.isMeshStandardMaterial||o.material.emissiveIntensity>1)return
  o.castShadow=true;o.receiveShadow=true
  let mat=o.material
  if(mat.name=='porcelain')mat.roughness=.4
  if(mat.name=='canopy')mat.metalness=.89
  mat.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 coord;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncoord=position;')
   shader.fragmentShader='varying vec3 coord;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 q=vec2(coord.x+coord.y*.72,coord.z+coord.y*.43)*vec2(${craft===hull?'.16,.13':'1.44,1.07'});
    vec2 tile=floor(q), panel=fract(q);
    float mottling=fract(sin(dot(tile,vec2(41.87,17.29)))*4051.72);
    float lint=fract(sin(dot(floor(291.*q),vec2(72.37,51.97)))*158.72);
    float seam=max(smoothstep(.968,1.,panel.x),smoothstep(.963,1.,panel.y));
    float screw=1.-smoothstep(.013,.035,length(min(1.-panel,panel)-.062));
    diffuseColor.rgb*=.82+.18*mottling+.067*lint-.35*seam-.36*screw;
   `)
  }
 })
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFSoftShadowMap
 const key=new T.DirectionalLight(0xd3e6ff,2.05)
 key.castShadow=true;key.shadow.mapSize.set(1024,1024)
 Object.assign(key.shadow.camera,{left:-.18,right:.18,bottom:-.18,top:.18,near:.04,far:1.2})
 key.shadow.camera.updateProjectionMatrix()
 key.shadow.bias=-.00018;key.shadow.normalBias=.00016
 bay.add(key,key.target)
 return cab=>{
  key.visible=!cab
  key.target.position.copy(hull.position)
  key.position.copy(hull.position).add(V(-.42,.33,-.16).applyQuaternion(hull.quaternion))
 }
}
