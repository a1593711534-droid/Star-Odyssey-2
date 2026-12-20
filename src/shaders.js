const noise=`
float hash(vec2 p) {
 vec3 p3=fract(p.xyx*.1031); p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float n2(vec2 p){
 vec2 i=floor(p),u=fract(p); u=u*u*(3.-2.*u);
 return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);
}
float fb(vec2 p) {
 mat2 m=mat2(1.64,1.21,-1.21,1.64);
 return .52*n2(p)+.26*n2(p=m*p)+.13*n2(p=m*p)+.065*n2(p=m*p)+.0325*n2(m*p);
}
`
export const quadV=`varying vec2 p;void main(){p=position.xy;gl_Position=vec4(p,.99999,1.);}`
export const skydome=`
varying vec2 p;
uniform float tm,aspect,focus,effect,warp,sunR;
uniform vec3 sun;
uniform mat3 att;
uniform sampler2D stars;
`+noise+`
vec2 sphere(vec3 d){return vec2(atan(d.z,d.x)*.15915494+.5,acos(clamp(d.y,-1.,1.))*.3183099);}
void main(){
 vec2 q=p*vec2(aspect,1.);
 float r=length(q)+.0001;
 vec3 local=normalize(vec3(q*focus,-1.));
 float beta=.955*min(1.,effect);
 float z=-local.z;
 float shift=(z-beta)/max(.01,1.-beta*z);
 vec3 dir=att*normalize(vec3(normalize(q)*sqrt(max(0.,1.-shift*shift)),-shift));
 vec2 uv=sphere(dir);
 vec3 sampleStar=texture2D(stars,uv).rgb;
 float band=exp(-abs(dir.y)*4.2);
 float neb=fb(dir.xz*5.+dir.y*7.);
 float turb=fb(dir.xz*17.+dir.y*26.+neb*2.);
 vec3 c=vec3(.007,.013,.031)+sampleStar*vec3(.78,.89,1.16);
 c+=band*(vec3(.031,.088,.163)*neb+vec3(.145,.081,.124)*turb*turb)*(.28+neb);
 c+=vec3(.014,.029,.053)*neb;
 c*=mix(vec3(1.),vec3(.66,1.16,1.85)*(.65+z),effect);
 float sep=length(dir-sun);
 float scale=max(.003,sunR);
 float h=sep/scale;
 float rays=sin(atan((dir-sun).y,(dir-sun).x)*37.+tm*.13)*.1;
 c+=vec3(1.,.69,.32)*(.12/(h*.36+.15)+.38*exp(-h*.73)+.7*exp(-max(0.,h-1.)*3.)*(1.+rays));
 if(effect>.003||warp>.01){
  float a=atan(q.y,q.x)*.15915494;
  float roll=tm*(.3+warp*.42);
  float tang=a+.045*sin(log(r)*1.9+roll)*warp;
  float trail=0.;
  for(int i=0;i<3;i++){
   float layer=float(i)+1.;
   float lane=tang*(186.+layer*97.);
   float rand=hash(vec2(floor(lane),layer));
   float streak=fract((log(r)*.47+rand*17.-tm*(.5+rand*.9)*(.32+effect+warp)));
   trail+=pow(1.-abs(fract(lane)-.5)*2.,7.)*pow(1.-streak,11.-effect*6.)*step(.72,rand);
  }
  float mist=fb(vec2(tang*39.,log(r)*3.7-tm*3.));
  vec3 deep=mix(vec3(.05,.42,1.),vec3(.66,.26,1.),.4+.4*sin(a*14.+roll));
  c+=trail*vec3(.55,.83,1.)*(effect*.9+warp*3.)*smoothstep(.07,.5,r);
  c+=warp*warp*(deep*pow(mist,2.)*2.+vec3(.53,.79,1.)*.055/(r+.032)+deep*.2*r);
 }
 gl_FragColor=vec4(c,1.);
}`
export const surfaceV=`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 tex;
varying vec3 norm,view,pos;
void main(){
 tex=uv;
 pos=position;
 norm=normalize(mat3(modelMatrix)*normal);
 vec4 w=modelMatrix*vec4(position,1.);
 view=-w.xyz;
 gl_Position=projectionMatrix*viewMatrix*w;
 #include <logdepthbuf_vertex>
}`
const header=`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 tex;
varying vec3 norm,view,pos;
uniform float tm,air,kind,detail,shade;
uniform vec3 sun,tint,pole;
uniform sampler2D day,cloud,night,ring;
`
export const surface=header+noise+`
void main(){
 #include <logdepthbuf_fragment>
 vec3 N=normalize(norm),V=normalize(view);
 float mu=clamp(dot(N,V),0.,1.),nd=dot(N,sun);
 float edge=1.-mu;
 vec2 uv=tex;
 vec3 base=texture2D(day,uv).rgb;
 float cloudiness=0.;
 vec3 glow=vec3(0.);
 float relief=0.;
 if(kind==1.){
  vec2 p=tex*vec2(382.,191.);
  float t=fb(p+vec2(tm*.11,0.));
  vec3 photo=vec3(1.7,1.14,.61)*base*1.14+vec3(.42,.19,.041)*t;
  gl_FragColor=vec4(photo*(.65+.5*pow(mu,.54))+vec3(1.,.35,.02)*pow(edge,6.),1.);return;
 }
 if(kind==2.){
  vec2 c=uv+vec2(mod(tm*.000003,1.),0.);
  float cover=texture2D(cloud,c).r;
  float shadow=texture2D(cloud,c+vec2(-.00032,.00012)).r;
  float isWater=smoothstep(.015,.084,base.b-base.r)*smoothstep(.02,.071,base.b-base.g);
  base=mix(base*vec3(1.03,1.08,1.06),base*vec3(.42,.83,1.12)+vec3(0.,.052,.19),isWater);
  base*=1.-shadow*.56;
  cloudiness=clamp(cover*1.28,0.,1.);
  base=mix(base,vec3(.96,.985,1.)*(.88+.24*(cover-shadow)),cloudiness);
  vec3 city=texture2D(night,uv).rgb;
  glow=pow(city,vec3(1.32))*vec3(1.45,1.13,.76)*(1.-cloudiness*.77)*(1.-smoothstep(-.24,.075,nd));
  float spec=pow(max(0.,dot(reflect(-sun,N),V)),110.);
  base+=spec*vec3(.83,.85,.86)*isWater*(1.-cloudiness);
 }
 if(kind==3.){
  vec2 p=vec2(atan(pos.x,pos.z),asin(clamp(pos.y,-1.,1.)))*vec2(4.,6.);
  float h=fb(p*3.)*.7+fb(32.*p)*.3;
  base=tint*(.35+h*.8);
 }
 if(kind==3.||kind==4.){
  float grain=fb((pos.xy+pos.z)*175.);
  float h=dot(base,vec3(.3,.5,.2))+.055*grain;
  vec3 dx=dFdx(pos),dy=dFdy(pos);
  vec3 grad=dFdx(h)*cross(dy,normalize(pos))+dFdy(h)*cross(normalize(pos),dx);
  relief=clamp(dot(grad,sun)/max(.000001,length(cross(dx,dy)))*.0018,-.18,.18);
  base*=.92+.16*grain;
 }
 float lit=pow(max(.0,nd+relief),.52);
 float dayAmount=smoothstep(-.14,.17,nd);
 if(kind==5.){
  float denom=dot(sun,pole);
  float h=-dot(N,pole)/(abs(denom)<.001?.001:denom);
  float k=(length(N+sun*h)-1.149)/1.26;
  if(h>0.&&k>0.&&k<1.)lit*=1.-.78*texture2D(ring,vec2(k,.5)).a;
 }
 vec3 col=base*(vec3(.021,.03,.052)+1.13*lit*shade)+glow;
 if(air>0.){
  float haze=pow(edge,2.45)*.58+.052+.21*pow(edge,10.);
  float sunlit=smoothstep(-.38,.37,nd);
  col+=tint*air*(haze*(.052+.96*sunlit)+.042*dayAmount);
  col+=vec3(1.,.45,.21)*air*pow(max(0.,1.-abs(nd)),18.)*(.09+.37*edge)*smoothstep(.06,.8,mu);
  col+=air*(.5*tint+.5)*pow(edge,15.)*(.06+.65*sunlit);
 }
 gl_FragColor=vec4(col,1.);
}`
export const atmosphere=header+`
void main(){
 #include <logdepthbuf_fragment>
 vec3 N=normalize(norm);
 float facing=dot(N,normalize(view));
 float d=sqrt(max(0.,1.-facing*facing))*detail-1.;
 if(d<-.00025)discard;
 float day=smoothstep(-.38,.26,dot(N,sun));
 float val=exp(-max(0.,d)*(kind==1.?12.:95.))*(1.-smoothstep((detail-1.)*.6,detail-1.,d));
 vec3 c=(kind==1.?vec3(1.,.37,.045):tint)*(.032+.83*day)*val;
 gl_FragColor=vec4(c,air);
}`
export const ringV=`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 rp;
uniform vec3 dims;
void main(){
 float t=length(position.xz)-1.;
 rp=vec3(normalize(position.xz)*mix(dims.x,dims.y,t),position.y*dims.z).xzy;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(rp,1.);
 #include <logdepthbuf_vertex>
}`
export const ringF=`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 rp;
uniform vec3 dims,lightDir;
uniform float band;
uniform sampler2D rings;
`+noise+`
void main(){
 #include <logdepthbuf_fragment>
 float r=length(rp.xz);
 float t=(r-dims.x)/(dims.y-dims.x);
 vec4 material=texture2D(rings,vec2(t,.5));
 float structure=.96+(.05*n2(vec2(t*2300.,1.))+.035*sin(t*1434.))*(1.-smoothstep(.00015,.0012,fwidth(t)));
 float d=dot(rp,lightDir);
 float shad=d<0.?smoothstep(.94,1.035,length(rp-d*lightDir)):1.;
 float a=material.a;
 vec3 col=vec3(1.,.894,.745)*(.46+.52*material.r);
 if(band!=1.){
  float thin=step(.86,n2(vec2(floor(t*162.),2.)));
  a=band==2.?(.04+.43*thin):band==3.?.08+.25*thin:.11+.84*thin;
  col=vec3(.63,.7,.76);
 }
 gl_FragColor=vec4(col*structure*(.1+.86*shad),clamp(a*1.13,0.,1.));
}`
