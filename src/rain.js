import * as T from 'three'
import {V,clamp} from './system.js'

// Reflections and moving drops are attached to the curved Blender pane.
export function windscreen(interior){
 const u={wet:{value:0},time:{value:0}}
 interior.traverse(o=>{
  if(o.material?.name!=='windscreen')return
  o.castShadow=false
  o.renderOrder=4
  o.material.dispose()
  o.material=new T.ShaderMaterial({
   uniforms:u,transparent:true,depthWrite:false,side:T.DoubleSide,
   vertexShader:`
    #include <common>
    #include <logdepthbuf_pars_vertex>
    varying vec3 pane;
    void main(){
     pane=position;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     #include <logdepthbuf_vertex>
    }`,
   fragmentShader:`
    #include <common>
    #include <logdepthbuf_pars_fragment>
    uniform float wet,time;
    varying vec3 pane;
    float rand2(vec2 p){
     vec3 a=fract(p.xyx*vec3(.1137,.127,.148));
     a+=dot(a,a.yzx+32.52);
     return fract((a.x+a.y)*a.z);
    }
    vec2 bead(vec2 p,float speed){
     float phase=rand2(vec2(floor(p.x),2.6));
     p.y+=time*speed*(.36+phase)+phase*7.;
     vec2 id=floor(p);
     float k=rand2(id);
     vec2 q=fract(p)-.5;
     q.x+=.58*(rand2(id+2.5)-.5)+.036*sin(p.y*4.+phase*6.);
     q.y*=2.5;
     float r=.042+.11*k*k;
     float d=length(q);
     float edge=max(.009,.63*fwidth(d));
     float body=(1.-smoothstep(r-edge,r+edge,d))*smoothstep(.28,.65,k);
     float trail=(1.-smoothstep(.0,.036,abs(q.x)))*smoothstep(0.,.14,q.y)*(1.-smoothstep(.14,1.15,q.y))*step(.8,k);
     return vec2(body,body*smoothstep(-.024,.038,q.y-q.x)+.24*trail);
    }
    void main(){
     #include <logdepthbuf_fragment>
     vec2 metres=vec2(10.*atan(pane.x,-pane.z),pane.y);
     float edge=abs(metres.x);
     float strip=abs(pane.y-3.74+.019*edge*edge);
     float tint=.014+.038*smoothstep(3.,13.,edge)+.07*exp(-strip*23.);
     vec3 c=vec3(.5,.85,1.)*tint;
     float opacity=tint;
     if(wet>.001){
      vec2 v=metres*vec2(5.3,2.);
      vec2 drops=bead(v,.72)+bead(v*1.84+2.3,.42);
      c+=vec3(1.,.89,.61)*drops.y*wet*.61;
      opacity+=wet*(.52*drops.x+.22*drops.y);
     }
     gl_FragColor=vec4(c/max(.001,opacity),min(.85,opacity));
    }`
  })
 })
 return (dt,env)=>{
  u.time.value+=dt
  const rain=env?.rain||0
  u.wet.value+=(rain-u.wet.value)*(1-Math.exp(-dt*(rain?2.4:.8)))
 }
}

// Streaks in metres around the camera. Both endpoints share the same seed
// and wrapping point. The depth buffer keeps the rain outside the bridge.
export function methaneRain(scene,mobile,random){
 const count=mobile?3800:7800
 let rain,drift=V()
 function create(){
  const geo=new T.BufferGeometry(),xyz=[],edge=[]
  for(let i=0;i<count;i++){
   const p=[random(),random(),random()]
   xyz.push(...p,...p);edge.push(0,1)
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('tip',new T.Float32BufferAttribute(edge,1))
  const material=new T.ShaderMaterial({
   uniforms:{offset:{value:V()},streak:{value:V()},intensity:{value:0}},
   transparent:true,depthWrite:false,
   vertexShader:`
    #include <common>
    #include <logdepthbuf_pars_vertex>
    attribute float tip;
    uniform vec3 offset,streak;
    uniform float intensity;
    varying float alpha;
    void main(){
     float width=position.x>.5?110.:41.;
     vec3 v=(fract(position+offset/width)-.5)*width;
     float r=length(v);
     float fade=smoothstep(10.,13.,r)*(1.-smoothstep(.32,.50,r/width));
     alpha=fade*intensity*mix(.11,.8,tip)*(.52+.48*position.y);
     v+=streak*(.53+position.z)*tip;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
     #include <logdepthbuf_vertex>
    }`,
   fragmentShader:`
    #include <common>
    #include <logdepthbuf_pars_fragment>
    varying float alpha;
    void main(){
     #include <logdepthbuf_fragment>
     gl_FragColor=vec4(1.,.87,.62,alpha);
    }`
  })
  rain=new T.LineSegments(geo,material)
  rain.frustumCulled=false
  rain.scale.setScalar(.001)
  scene.add(rain)
 }
 return (f,camera,dt)=>{
  const e=f.environment
  if(!e?.rain||f.speed>1){
   if(rain)rain.visible=false
   return
  }
  if(!rain)create()
  rain.visible=true
  rain.position.copy(camera.position)
  const u=rain.material.uniforms
  drift.copy(e.b.p).sub(f.pos).normalize().multiplyScalar(5)
  drift.addScaledVector(e.flow,e.wind).addScaledVector(f.direction,-f.speed*1000)
  u.offset.value.addScaledVector(drift,dt).set(
   u.offset.value.x%4510,u.offset.value.y%4510,u.offset.value.z%4510)
  u.streak.value.copy(drift).multiplyScalar(.086).clampLength(.2,2.5)
  u.intensity.value=e.rain*clamp((1-f.speed)*2)
 }
}
