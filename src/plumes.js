import * as T from 'three'
import {V,clamp} from './system.js'
import {axes,surfaceNormal,plumeSite} from './environment.js'

// Body-fixed kilometres. Each point samples a small volume of gas or
// suspended grains. The GPU transports a fixed set of parcels, with no
// per-frame particle allocation. Motion is accelerated for observation.
const vertex=`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 spread;
attribute vec4 parcel;
uniform float tm,ice,pixels,light;
varying vec4 color;
void main(){
 float t=fract(parcel.x+tm*parcel.y);
 float seed=parcel.x*891.7;
 vec3 p;
 float size,alpha;
 vec3 tint;
 if(ice>.5){
  // Independent, slightly diverging streams along the four fractures.
  // Dilution with height makes the diffuse component fade into space.
  p=position+spread*t;
  size=parcel.z*(.54+2.6*t);
  alpha=1.48*parcel.w*(1.-smoothstep(.06,1.,t))/(1.+4.2*t);
  tint=mix(vec3(.25,.61,1.),vec3(.86,.97,1.),.55+.38*sin(seed));
 }else{
  // A confined rising column flares out into a broad umbrella.
  // Falling ejecta progressively spread out and rejoin the curved surface.
  float rise=smoothstep(0.,.46,t);
  float fall=max(0.,(t-.46)/.54);
  float h=parcel.w*(1.-pow(max(0.,1.-t/.46),2.)-fall*fall);
  float fan=.065*rise+.935*pow(t,1.86);
  vec3 side=spread*fan;
  float wave=sin(seed+t*12.)*sin(3.14159*t);
  p=normalize(position+side)*(length(position)+h+wave*6.);
  size=parcel.z*(.36+1.45*rise);
  alpha=.032*(.6+.4*rise)*(1.-smoothstep(.44,1.,t));
  float edge=smoothstep(.33,.48,t)*(1.-smoothstep(.49,.64,t));
  tint=mix(vec3(1.,.34,.085),vec3(.42,.50,.67),smoothstep(.01,.32,t));
  tint+=vec3(.31,.35,.4)*edge*(.55+.45*sin(seed));
  tint=mix(tint,vec3(.85,.59,.28),smoothstep(.53,.94,t));
 }
 vec4 mv=modelViewMatrix*vec4(p,1.);
 float diameter=pixels*size/max(.001,-mv.z);
 gl_PointSize=clamp(diameter,1.,86.);
 gl_Position=projectionMatrix*mv;
 color=vec4(tint,alpha*light*min(1.,diameter*diameter));
 #include <logdepthbuf_vertex>
}`
const fragment=`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec4 color;
void main(){
 #include <logdepthbuf_fragment>
 vec2 q=2.*gl_PointCoord-1.;
 float d=max(0.,1.-dot(q,q));
 gl_FragColor=vec4(color.rgb,color.a*d*d*d);
}`

export function plumeCloud(b,mobile,random){
 const site=plumeSite(b)
 if(!site)return
 const ice=b.id==='Enceladus',axis=surfaceNormal(site.focus)
 const shape=axes(b).multiplyScalar(b.r)
 const surface=n=>n.clone().divideScalar(n.clone().divide(shape).length())
 const east=V().crossVectors(V(0,1,0),axis).normalize()
 const north=V().crossVectors(axis,east)
 const vents=[]
 // Sample clusters across roughly 135 km of each fracture. Spacing,
 // tilt, individual locations and intensity are illustrative.
 if(ice)for(let i=0;i<4;i++)for(let j=0;j<7;j++){
  const x=(i-1.5)*34+(random()-.5)*4,z=(j-3)*21+(random()-.5)*9
  const n=V(x,-Math.sqrt(b.r*b.r-x*x-z*z),z).normalize()
  const dir=n.clone().add(V(random()-.5,0,random()-.5).multiplyScalar(.36)).normalize()
  vents.push({p:surface(n),dir,weight:.15+.85*random()**2})
 }
 const count=mobile?11000:23000
 const positions=[],spreads=[],parcels=[]
 const phase=()=>random()*Math.PI*2
 for(let i=0;i<count;i++){
  const a=phase(),u=Math.cos(a),v=Math.sin(a)
  if(ice){
   const {p,dir,weight}=vents[i%vents.length]
   const height=80+random()*155,wide=random()<.27
   const cone=(wide?.36:.07)*random()**1.6
   const spread=dir.clone().add(V(u,0,v).multiplyScalar(cone)).multiplyScalar(height)
   positions.push(...p.toArray());spreads.push(...spread.toArray())
   parcels.push(random(),(3.8+random()*3)/height,wide?12:3+random()*3,weight*(wide?.018:.085))
  }else{
   const tangent=east.clone().multiplyScalar(u).addScaledVector(north,v)
   const n=axis.clone().addScaledVector(tangent,.006*random()).normalize()
   positions.push(...surface(n).toArray())
   spreads.push(...tangent.multiplyScalar(340+random()*425).toArray())
   const apex=300-105*random()**3+12*Math.cos(7*a)
   parcels.push(random(),.018+.007*random(),12+random()*28,apex)
  }
 }
 const geo=new T.BufferGeometry()
 for(const [name,array,size] of [['position',positions,3],['spread',spreads,3],['parcel',parcels,4]]){
  geo.setAttribute(name,new T.Float32BufferAttribute(array,size))
 }
 const uniforms={tm:{value:0},pixels:{value:0},light:{value:1},ice:{value:+ice}}
 const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
  uniforms,transparent:true,depthWrite:false,blending:ice?T.AdditiveBlending:T.NormalBlending})
 const points=new T.Points(geo,material)
 points.frustumCulled=false
 points.scale.setScalar(1/b.r)
 return {points,update(time,distance,pixels,sun,shade,enhance){
  points.visible=distance<12*b.r
  if(!points.visible)return
  points.quaternion.copy(b.rotation)
  const mu=axis.clone().applyQuaternion(b.rotation).dot(sun)
  const lighting=Math.max(.78*enhance,.12+.88*shade*clamp((mu+.5)*1.7))
  uniforms.light.value=lighting*clamp(12-distance/b.r)*23000/count
  uniforms.pixels.value=pixels
  uniforms.tm.value=time
 }}
}
