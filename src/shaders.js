import {titanSky,worlds} from './weather-shaders.js'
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
const weather=`
// Local cloud coordinates in units of the layer depth, shared above and
// below the horizon. Fold the prevailing flow into convective cells.
uniform float storm,lightning,iceJet;
float cloudTop(vec2 q){
 vec2 fold=vec2(n2(q*.67+tm*.009),n2(q*.54-tm*.007));
 vec2 p=q+fold*.83;
 float large=fb(p*1.38)+.25*n2(q*.34);
 return 4.+18.*smoothstep(.32,1.,large)+2.4*fb(p*10.);
}
vec3 discharge(vec2 q,float z){
 vec2 d=q-vec2(-2.4,.5);
 float r=dot(d,d)+z*z;
 return vec3(.55,.76,1.)*lightning*(2.8*exp(-r*1.6)+.52*exp(-r*.16));
}
// One local volume for both the skydome and the globe. Its ray interval
// follows the cloud altitude, so the surface silhouette is not a hard cut.
vec3 stormDeck(vec3 ray,vec3 background){
 float h=dot(ray,zenith),mu=dot(sun,zenith);
 float day=max(enhance,smoothstep(-.24,.42,mu));
 vec3 east=normalize(cross(zenith,abs(zenith.y)<.96?vec3(0,1,0):vec3(1,0,0)));
 vec3 north=cross(zenith,east);
 vec2 bearing=vec2(dot(ray,east),dot(ray,north));
 vec2 light=vec2(dot(sun,east),dot(sun,north));
 float s=max(0.,(heightKm-25.)/max(.015,-h));
 vec3 haze=mix(vec3(.68,.74,.84),vec3(.97,.79,.61),exp(-abs(h)*9.))*(.035+.9*day);
 haze=mix(haze,vec3(.29,.56,.92)*(.06+.91*day),iceJet);
 vec3 color=mix(haze,background,smoothstep(.015,.41,h)*.84);
 vec3 energy=vec3(0.);
 float tau=1.;
 vec2 drift=vec2(.005*tm,.001*tm)+zenith.xz*70.;
 // Take larger steps in clear air, slowing down within the soft upper
 // boundary. Fixed, widely spaced planes cause bands across the horizon.
 for(int i=0;i<19;i++){
  if(tau<.025||s>430.)break;
  float z=heightKm+s*(h+s*mix(.000007,.0000203,iceJet));
  if(z>26.&&h>=0.)break;
  vec2 q=bearing*s*.023+drift;
  q=mix(q,q*vec2(.87,2.4)+vec2(-tm*.044,0.),iceJet);
  float top=cloudTop(q);
  float depth=top-z;
  float ds=clamp(-depth/(.43+abs(h)),1.9,27.);
  float density=smoothstep(-2.,3.,depth);
  if(density>.001){
   float a=1.-exp(-density*ds*.65);
   float shade=clamp((cloudTop(q+light*.13+vec2(.07,-.05))-top)*.14+.38,0.,1.);
   float textureValue=fb(q*21.+top*.03);
   float lightLevel=.26+.026*top+.44*textureValue-.4*shade-.045*max(depth,0.);
   vec3 cloud=mix(vec3(.31,.22,.23),vec3(1.03,.95,.8),clamp(lightLevel,0.,1.));
   if(iceJet>0.){
    float frost=fb(q*56.+1.3*textureValue);
    float scatter=smoothstep(.12,.93,lightLevel+.46*(frost-.5)+.1);
    cloud=mix(cloud,mix(vec3(.04,.12,.29),vec3(.93,1.08,1.25),scatter),iceJet);
   }
   cloud*=.045+day;
   if(lightning>.001)cloud+=discharge(bearing*s*.048,(z-8.)/21.);
   energy+=mix(cloud,haze,1.-exp(-s*.006))*tau*a;
   tau*=1.-a;
  }
  s+=ds;
 }
 return mix(background,color*tau+energy,1.-smoothstep(65.,120.,heightKm));
}
`
export const quadV=`varying vec2 p;void main(){p=position.xy;gl_Position=vec4(p,.99999,1.);}`
export const skydome=`
varying vec2 p;
uniform float tm,aspect,focus,effect,warp,sunR;
uniform vec3 sun,zenith,airTint,travel;
uniform float airLevel,heightKm,cloudBase,cloudDepth,cloudCover,submerged;
uniform mat3 att;
uniform sampler2D stars;
`+noise+titanSky+weather+`
vec2 sphere(vec3 d){return vec2(atan(d.z,d.x)*.15915494+.5,acos(clamp(d.y,-1.,1.))*.3183099);}
void main(){
 vec2 q=p*vec2(aspect,1.);
 vec3 local=normalize(vec3(q*focus,-1.));
 // Inverse aberration for a moving observer. Stars follow the actual
 // velocity axis, even during a slide, reverse thrust or free head-look.
 float beta=min(.998,effect);
 float z=dot(local,travel);
 vec3 tangent=local-travel*z;
 vec3 dir=att*normalize(tangent*sqrt(1.-beta*beta)+travel*(z-beta));
 float r=length(tangent)/focus+.0001;
 vec2 uv=sphere(dir);
 vec3 sampleStar=texture2D(stars,uv).rgb;
 float band=exp(-abs(dir.y)*4.2);
 float neb=fb(dir.xz*5.+dir.y*7.);
 float turb=fb(dir.xz*17.+dir.y*26.+neb*2.);
 vec3 c=vec3(.007,.013,.031)+sampleStar*vec3(.78,.89,1.16);
 c+=band*(vec3(.031,.088,.163)*neb+vec3(.145,.081,.124)*turb*turb)*(.28+neb);
 c+=vec3(.014,.029,.053)*neb;
 float factor=sqrt(1.-beta*beta)/max(.002,1.-beta*z);
 c*=mix(vec3(1.),mix(vec3(1.25,.55,.33),vec3(.66,1.16,1.85),smoothstep(.45,1.55,factor))*clamp(sqrt(factor),.3,1.7),effect);
 // The finite solar system, instrument bearings and local atmosphere share
 // the mesh camera ray. Only the distant star field above uses aberration.
 dir=att*local;
 float sep=length(dir-sun);
 float scale=max(.003,sunR);
 float h=sep/scale;
 c+=vec3(1.,.69,.32)*(.12/(h*.36+.15)+.38*exp(-h*.73)+.7*exp(-max(0.,h-1.)*3.));
 if(h<3.5&&sunR>.002){
  vec3 radial=normalize(dir-sun*dot(dir,sun)+vec3(1.e-8));
  vec2 fan=vec2(radial.x+.43*radial.z,radial.y-.76*radial.z);
  float plume=fb(fan*17.+.1*tm-.5*h);
  float fibers=fb(fan*110.+plume*4.-h*1.8+tm*.3);
  float r0=length(cross(dir,sun))/scale;
  float corona=exp(-max(0.,r0-1.)*(3.9-2.3*plume))*(1.-smoothstep(2.,3.5,h));
  c+=vec3(1.,.48,.17)*corona*plume*(.4+1.5*fibers)*smoothstep(.002,.018,sunR);
 }
 if(effect>.003||warp>.01){
  vec3 side=normalize(cross(travel,abs(travel.y)<.99?vec3(0,1,0):vec3(1,0,0)));
  float a=atan(dot(tangent,cross(side,travel)),dot(tangent,side)+.0000001)*.15915494;
  float roll=tm*(.3+warp*.42);
  float tang=a+.045*sin(log(r)*1.9+roll)*warp;
  float trail=0.;
  for(int i=0;i<3;i++){
   float layer=float(i)+1.;
   float lane=tang*(186.+layer*97.);
   float rand=hash(vec2(floor(lane),layer));
   float streak=fract((log(r)*.47+rand*17.-tm*(.5+rand*.9)*(.32+effect+warp)*sign(z)));
   trail+=pow(1.-abs(fract(lane)-.5)*2.,7.)*pow(1.-streak,11.-effect*6.)*step(.72,rand);
  }
  float mist=fb(vec2(tang*39.,log(r)*3.7-tm*3.));
  vec3 deep=mix(vec3(.05,.42,1.),vec3(.66,.26,1.),.4+.4*sin(a*14.+roll));
  c+=trail*vec3(.55,.83,1.)*(effect*.9+warp*3.)*smoothstep(.07,.5,r);
  c+=warp*warp*(deep*pow(mist,2.)*2.+vec3(.53,.79,1.)*.055/(r+.032)+deep*.2*r);
 }
 // A short local ray march across a stratified cloud deck. Distances are km.
 if(methane>0.){
  c=mix(c,hazeSky(dir),methane);
 }else if(storm>0.||iceJet>0.){
  c=mix(c,stormDeck(dir,c),storm>0.?1.:iceJet);
 }else if(airLevel>.0001){
  float h=dot(zenith,dir),light=max(.55*enhance,smoothstep(-.22,.36,dot(zenith,sun)));
  float optical=airLevel*(.24+1./(.055+max(0.,h)));
  vec3 haze=mix(airTint,vec3(.9,.92,1.),.7*exp(-abs(h)*7.))*(.025+.82*light);
  haze+=vec3(1.,.75,.44)*pow(max(0.,dot(dir,sun)),19.)*.62;
  c=mix(c,haze,1.-exp(-optical));
  if(cloudCover>.01){
   vec3 east=normalize(cross(zenith,abs(zenith.y)<.96?vec3(0,1,0):vec3(1,0,0)));
   vec3 north=cross(zenith,east);
   float opacity=0.,scatter=0.;
   float stepKm=cloudDepth*.46;
   float start=max(0.,(cloudBase-heightKm)/max(.04,abs(h))*sign(h)-stepKm*2.);
   for(int i=0;i<12;i++){
    float s=start+(float(i)+.35)*stepKm;
    float z=(heightKm+h*s-cloudBase)/cloudDepth;
    if(abs(z)>1.)continue;
    vec2 localXZ=vec2(dot(east,dir),dot(north,dir))*s/cloudDepth;
    vec2 xz=localXZ+zenith.xz*70.+vec2(.008*tm,.001*tm);
    float water=fb(xz*.86+vec2(z*.3,z*.65))+.2*n2(xz*6.+z);
    float a=clamp((water-.39)*2.2,0.,1.)*(1.-smoothstep(.38,1.,abs(z)))*cloudCover;
    scatter+=(1.-opacity)*a*(.72+.18*z+.18*water);
    opacity+=(1.-opacity)*a;
    if(opacity>.97)break;
   }
   c=c*(1.-opacity)+mix(airTint,vec3(1.),.62)*scatter*(.075+light);
  }
  c=mix(c,airTint*(.13+.44*light),submerged);
 }
 gl_FragColor=vec4(c,1.);
}`
export const surfaceV=`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 tex;
varying vec3 norm,view,pos;
#ifdef LOCAL_TERRAIN
uniform vec3 patchCentre,patchMetres;
uniform float radiusKm;
varying vec3 metres;
#endif
void main(){
 tex=uv;
 pos=position;
 #ifdef LOCAL_TERRAIN
 pos+=patchCentre;
 metres=position*(1000.*radiusKm)+patchMetres;
 #endif
 norm=normalize(vec3(vec4(normalMatrix*normal,0.)*viewMatrix));
 vec4 w=modelMatrix*vec4(position,1.);
 view=cameraPosition-w.xyz;
 gl_Position=projectionMatrix*viewMatrix*w;
 #include <logdepthbuf_vertex>
}`
const header=`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 tex;
varying vec3 norm,view,pos;
uniform float tm,air,kind,detail,shade,near,moon,terrain,airLevel,heightKm,cloudBase,cloudDepth,cloudCover;
uniform vec3 zenith;
uniform vec3 sun,tint,pole;
uniform sampler2D day,cloud,night,ring;
`
const circulation=`
uniform float survey;
mat2 spin(float a){
 float x=cos(a),y=sin(a);
 return mat2(x,y,-y,x);
}
// North polar cyclones from Juno's observed 1+8 pattern. Fold the plane
// into octants to evaluate the nearest neighbour with a single noise field.
vec3 jupiterPole(vec2 p,vec3 base){
 float rho=length(p);
 float theta=atan(p.y,p.x+1.e-8);
 float index=mod(floor(theta/.78539816+.5),8.);
 float seed=hash(vec2(index,7.));
 vec2 site=spin(index*.78539816+.08*(seed-.5))*vec2(.096+.009*seed,0.);
 vec2 q=rho<.049?p/.038:(p-site)/(.028+.004*seed);
 if(rho<.049)seed=.36;
 q+=.15*(vec2(n2(p*93.),n2(p*97.+3.))-.5);
 float d=length(q);
 float angle=(3.5+seed*1.4)/(.37+d)+tm*.03/(.6+d)+seed*18.;
 vec2 swirled=spin(angle)*q;
 float f=fb(swirled*3.7+n2(swirled*2.)*.62+seed*8.);
 float eddy=fb(swirled*16.+1.3*f);
 float grain=fb(p*1067.+eddy*1.8);
 float cloud=.42*f+.31*eddy+.14*grain+.13*n2(vec2(d*9.+eddy*.55,seed*7.));
 float veil=smoothstep(.31,.69,cloud+.068*(1.-smoothstep(.26,.92,d)));
 float eye=smoothstep(.04,.33,d+.12*(f-.5));
 vec3 bands=mix(vec3(.15,.21,.29),mix(vec3(.79,.85,.86),vec3(.94,.77,.57),seed),veil);
 bands*=.68+.26*eye+.19*(grain-.3);
 float mask=1.-smoothstep(.62,1.22,d+.34*(eddy-.5));
 vec3 field=mix(vec3(.10,.16,.23),vec3(.58,.64,.66),fb(p*122.+fb(p*54.))+.33*(grain-.5));
 return mix(base,mix(field,bands,mask),1.-smoothstep(.139,.204,rho));
}
// Cassini's standing six-lobed jet near 77° N. The bands flow past a
// stationary wave and a much smaller central vortex.
vec3 saturnPole(vec2 p,vec3 base){
 float rho=length(p);
 float theta=atan(p.y,p.x+1.e-8);
 float sector=mod(theta+.52359878,1.04719755)-.52359878;
 float jet=rho*mix(1.,cos(sector),.84*smoothstep(.09,.192,rho));
 vec2 q=spin(.18/(rho+.04)+.013*tm)*p;
 float f=fb(q*98.+fb(q*36.)*1.5);
 float d=jet-.209+.013*(f-.5);
 float ripple=.47+.18*sin(d*460.+f*7.)+.18*sin(d*139.+f*2.)+.45*(fb(q*410.+f*2.)-.5);
 vec3 ice=mix(vec3(.15,.32,.37),vec3(.67,.81,.74),.82*f+.32*ripple);
 vec3 edge=mix(vec3(.49,.39,.24),vec3(.98,.85,.54),.35*ripple+.78*f);
 vec3 gas=mix(ice,edge,smoothstep(-.006,.009,d));
 gas+=vec3(.32,.27,.18)*exp(-abs(d+.003)*240.);
 gas*=.36+.64*smoothstep(.01,.025,rho+.006*(f-.5));
 return mix(base,gas,1.-smoothstep(.02,.079,d));
}
`
export const surface=header+noise+titanSky+weather+circulation+`
uniform sampler2D topography;
`+worlds+`
uniform vec3 tile;
uniform float vent;
uniform float radiusKm;
uniform vec3 bow;
#ifdef LOCAL_TERRAIN
varying vec3 metres;
// Wrapped noise keeps fine detail fixed to the surface as the local
// mesh recentres. The lowest frequency repeats every 1024 metres.
float grainAt(vec2 p){
 vec2 i=mod(floor(p),256.),j=mod(i+1.,256.);
 vec2 u=fract(p);u=u*u*(3.-2.*u);
 return mix(mix(hash(i),hash(vec2(j.x,i.y)),u.x),mix(hash(vec2(i.x,j.y)),hash(j),u.x),u.y);
}
vec3 surfaceDetail(vec3 col,float sea){
 vec3 a=abs(pos);
 vec2 p=a.y>max(a.x,a.z)?metres.xz:a.x>a.z?metres.zy:metres.xy;
 vec2 drift=sea*tm*vec2(.21,-.46);
 float roll=grainAt(.25*p+drift);
 float chop=grainAt(p*vec2(.5,2.)+2.*roll+drift);
 float ridge=grainAt(p*vec2(2.,8.)+vec2(chop,roll)*2.+drift);
 float grit=grainAt(p*32.+ridge);
 float flecks=grainAt(p*64.+chop);
 float wind=.32*roll+.41*chop+.27*ridge;
 float crest=smoothstep(.51,.86,wind);
 float pattern=.58+.68*wind+.24*grit+.16*(flecks-.5);
 if(kind==2.&&a.y>.9945){
  float crust=abs(chop-.5+.22*(grit-.5));
  pattern+=.16*crest-.18*(1.-smoothstep(.01,.11,crust))+.13*(ridge-.5);
 }
 vec3 land=col*pattern;
 vec3 water=col*(.49+.73*wind)+vec3(.68,.85,1.)*crest*(.12+.36*grit)*min(1.,length(col));
 return mix(col,mix(land,water,sea),1.-smoothstep(.017,.09,length(view)));
}
#endif
// Explicit, wrapped gradients keep mip selection local at the dateline.
vec2 mapGradient(vec2 slope){
 return vec2(slope.x-floor(slope.x+.5),slope.y);
}
// Illustrative sea-ice leads and snow ridges in polar tangent kilometres.
// This stays anchored to the same patch at every height, including 90 N.
float iceCrack(vec2 p){
 vec2 cell=floor(p),local=fract(p);
 float nearest=9.,second=9.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  vec2 offset=vec2(float(i),float(j));
  vec2 id=cell+offset;
  vec2 delta=offset+.1+.8*vec2(hash(id),hash(id+83.1))-local;
  float d=dot(delta,delta);
  second=min(second,max(nearest,d));nearest=min(nearest,d);
 }
 return sqrt(second)-sqrt(nearest);
}
vec3 polarSnow(vec2 km,float north){
 vec2 p=km+vec2(7.57,13.23);
 float drift=fb(p*vec2(.046,.13));
 float dust=fb(p*vec2(.38,.14)+drift*2.);
 float height=length(view);
 vec3 snow=vec3(.83,.93,1.)*(.53+.49*drift+.31*dust);
 if(north>0.){
  vec2 bend=vec2(drift,dust)+.13*vec2(n2(p*.99),n2(p*.72));
  float band=iceCrack(p/62.+.16*bend);
  float floe=iceCrack(p/12.+.24*bend);
  float opening=smoothstep(.34,.73,fb(.012*p+drift*.34));
  float cracks=(1.-smoothstep(.004,.033,band))*(.18+.72*opening)+(1.-smoothstep(.005,.064,floe))*.61*opening;
  if(height<18.){
   float detail=iceCrack(km*6.3+fb(km*21.)*.32+vec2(1.8,3.19));
   float edge=1.-smoothstep(.005,.048,detail);
   cracks+=edge*(.17+.65*smoothstep(.38,.7,fb(km*2.1)))*(1.-smoothstep(1.,5.,height));
  }
  snow=mix(snow,vec3(.055,.22,.31),min(1.,cracks));
 }
 return snow;
}
// Body-fixed detail below the map resolution. The DEM defines the actual
// surface. The optical texture must not feed back into radar clearance.
vec3 lowAltitude(vec3 albedo,vec3 V,vec3 N,float sea,float nearGround){
 vec3 km=pos*radiusKm;
 vec2 st=km.xz+km.y*vec2(.45,.79);
 float detail=1.-smoothstep(2.,15.,length(view));
 float ridges=fb(st*vec2(2.1,5.9));
 float fine=fb(st*35.+ridges*.7);
 float gravel=n2(st*137.);
 float banks=abs(ridges-.52);
 float mottling=.57+.68*ridges+.19*fine+detail*(.52*(fine-.5)+.21*(gravel-.5));
 vec3 land=albedo*mottling*(1.-.18*smoothstep(.04,.26,banks));
 if(kind==2.&&sea>.001){
  vec2 p=st*vec2(21.,65.);
  float swell=fb(.28*p+vec2(tm*.24,-tm*.45));
  float chop=fb(p+swell*2.+vec2(-tm*.5,tm*.93));
  float glitter=n2(p*4.+vec2(tm*1.7,tm*.41));
  float crest=smoothstep(.58,.81,.53*chop+.32*swell+.15*glitter)*detail;
  float fresnel=pow(1.-clamp(dot(V,N)+.24*(chop-.5),0.,1.),4.);
  vec3 seaColor=mix(vec3(.023,.14,.22),vec3(.08,.34,.42),swell*.55+chop*.45);
  seaColor=mix(seaColor,vec3(.48,.67,.85),fresnel*.72);
  seaColor+=vec3(.53,.71,.78)*crest+vec3(.36,.46,.55)*pow(glitter,12.)*detail;
  land=mix(land,seaColor,sea);
 }
 return mix(albedo,land,nearGround);
}
void main(){
 #include <logdepthbuf_fragment>
 vec3 N=normalize(norm),V=normalize(view);
 if(kind==6.&&storm>0.&&heightKm<65.){
  gl_FragColor=vec4(stormDeck(-V,vec3(0.)),1.);return;
 }
 float mu=clamp(dot(N,V),0.,1.),nd=dot(N,sun);
 float edge=1.-mu;
 vec2 uv=tex;
 if(terrain>.5&&near>0.)uv=vec2(.5-atan(pos.z,pos.x+1.e-12)*.15915494,atan(length(pos.xz),pos.y)*.3183099);
 if(kind==5.||kind==6.){
  float latitude=normalize(pos).y;
  float flow=sin(latitude*42.)+.3*sin(latitude*79.);
  uv.x+=flow*tm*.000002;
 }
 vec2 slopeX=mapGradient(dFdx(uv)),slopeY=mapGradient(dFdy(uv));
 vec3 base=textureGrad(day,uv,slopeX,slopeY).rgb;
 float low=terrain*(1.-smoothstep(5.,32.,length(view)));
 float sea=0.;
 if(kind==7.&&radarBlend>0.&&normalize(pos).y>.81){
  base=methaneSeas(base,normalize(pos*figure),V,N,mu);
 }
 if(kind==8.){
  base=neptuneWeather(normalize(pos*figure),base);
 }
 float cloudiness=0.;
 vec3 glow=vec3(0.);
 float relief=0.;
 if(kind==1.){
  vec2 p=tex*vec2(382.,191.);
  float t=fb(p+vec2(tm*.11,0.));
  vec2 plasma=(pos.xy+pos.z*.58)*630.;
  float filaments=fb(plasma+vec2(t,.13*tm));
  float granules=fb(plasma*4.1+filaments*2.+vec2(0.,tm*.15));
  float cells=mix(t,.62*filaments+.38*granules,near);
  vec3 photo=vec3(1.52,.97,.46)*base*(.77+.49*cells)+vec3(.73,.34,.075)*cells;
  gl_FragColor=vec4(photo*(.65+.5*pow(mu,.54))+vec3(1.,.35,.02)*pow(edge,6.),1.);return;
 }
 if(kind==5.||kind==6.){
  vec3 polar=normalize(pos);
  if(polar.y>.93){
   base=kind==6.?jupiterPole(polar.xz,base):saturnPole(polar.xz,base);
  }
 }
 if(kind==2.){
  vec2 c=uv+vec2(mod(tm*.000003,1.),0.);
  float cover=textureGrad(cloud,c,slopeX,slopeY).r;
  float shadow=textureGrad(cloud,c+vec2(-.00032,.00012),slopeX,slopeY).r;
  float isWater=smoothstep(.015,.084,base.b-base.r)*smoothstep(.02,.071,base.b-base.g);
  sea=isWater;
  base=mix(base*vec3(1.03,1.08,1.06),base*vec3(.42,.83,1.12)+vec3(0.,.052,.19),isWater);
  base*=1.-shadow*.56;
  cloudiness=clamp(cover*1.28,0.,1.)*smoothstep(3.,11.,heightKm+100.*(1.-near));
  base=mix(base,vec3(.96,.985,1.)*(.88+.24*(cover-shadow)),cloudiness);
  vec3 city=textureGrad(night,uv,slopeX,slopeY).rgb;
  glow=pow(city,vec3(1.32))*vec3(1.45,1.13,.76)*(1.-cloudiness*.77)*(1.-smoothstep(-.24,.075,nd));
  float swell=near*(fb(pos.xz*16200.+vec2(tm*.08,pos.y*21000.))-.5);
  base+=isWater*swell*.068;
  float spec=pow(max(0.,dot(reflect(-sun,N),V)),110.)*(1.+swell);
  base+=spec*vec3(.83,.85,.86)*isWater*(1.-cloudiness);
  float polar=near*(1.-smoothstep(.055,.105,length(normalize(pos).xz)));
  if(polar>0.){
   base=mix(base,polarSnow(pos.xz*radiusKm,pos.y),polar);
   sea*=1.-polar;glow*=1.-polar;
  }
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
 if(near>0.){
  vec2 ground=(pos.xy+pos.z*.46)*2600.;
  if(moon>.5){
   relief*=1.-near;
   float regolith=fb(ground*7.);
   float ridges=fb(ground*.85+regolith*.12);
   base*=mix(1.,.51+.27*regolith+.48*ridges,near);
   // Sub-grid granular relief is illustrative; the silhouette comes from LOLA.
   vec3 ddx=dFdx(pos),ddy=dFdy(pos);
   vec3 fine=dFdx(ridges)*cross(ddy,N)+dFdy(ridges)*cross(N,ddx);
   relief+=clamp(dot(fine,sun)*.00014/max(length(cross(ddx,ddy)),1.e-12),-.18,.16)*near;
  }else if(air>.2&&kind!=2.&&kind!=7.){
   float cells=fb(ground*vec2(.12,.35)+vec2(tm*.028,0.));
   base*=mix(1.,.58+.82*cells,near);
  }
 }
 if(vent==1.){
  vec3 radial=normalize(pos);
  vec2 p=vec2(.5-atan(radial.z,radial.x)*.15915494,acos(clamp(radial.y,-1.,1.))*.3183099);
  vec2 km=(p-vec2(.5+104.72/360.,.5+18.71/180.))*vec2(10840.,5722.);
  if(length(km)<175.){
   float grain=fb(km*.087);
   float belt=length(km*vec2(.76,1.3))+grain*24.;
   base*=1.-.55*(1.-smoothstep(35.,69.,belt));
   float hot=abs(belt-26.+4.*sin(km.y*.29));
   glow+=vec3(1.,.29,.025)*(exp(-hot*.59)*2.+exp(-length(km)*.029)*.83)*(.91+.09*sin(tm*2.2+grain*8.));
  }
 }
 if(vent==2.&&normalize(pos).y<-.89){
  vec2 km=normalize(pos).xz*252.;
  float d=abs(mod(km.x+3.*fb(km*.12),34.)-17.);
  float stripe=exp(-d*.57)*(1.-smoothstep(50.,71.,abs(km.y)))*(1.-smoothstep(55.,68.,abs(km.x)));
  base*=1.-stripe*vec3(.65,.45,.31);
  glow+=stripe*vec3(.015,.08,.15);
 }
 float lit=pow(max(.0,nd+relief),.52);
 float dayAmount=smoothstep(-.14,.17,nd);
 if(kind==5.){
  float denom=dot(sun,pole);
  float h=-dot(N,pole)/(abs(denom)<.001?.001:denom);
  float k=(length(N+sun*h)-1.149)/1.26;
  if(h>0.&&k>0.&&k<1.)lit*=1.-.78*texture2D(ring,vec2(k,.5)).a;
 }
 if(low>0.)base=lowAltitude(base,V,N,sea,low);
 // Simulated low-light imaging preserves the terminator, eclipse shadows
 // and daylight highlights. Only the unlit fraction gets extra signal.
 float signal=lit*shade;
 float deficit=max(0.,1.-signal);
 signal+=survey*deficit*deficit*(.56+.12*mu+.16*relief);
 vec3 col=base*(vec3(.021,.03,.052)+1.13*signal)+glow;
 if(air>0.){
  float haze=pow(edge,2.45)*.58+.052+.21*pow(edge,10.);
  float sunlit=smoothstep(-.38,.37,nd);
  col+=tint*air*(haze*(.052+.96*sunlit)+.042*dayAmount);
  col+=vec3(1.,.45,.21)*air*pow(max(0.,1.-abs(nd)),18.)*(.09+.37*edge)*smoothstep(.06,.8,mu)*(1.-survey);
  col+=air*(.5*tint+.5)*pow(edge,15.)*(.06+.65*sunlit);
 }
 if(near>.0&&air>.2){
  // Integrate down-looking rays as well as sky rays. A separate shadow
  // sample on the sunward side gives shape to the cloud tops.
  if(airLevel>.0001&&cloudCover>.0&&heightKm<cloudBase+cloudDepth*7.&&methane<.98&&iceJet<.98){
   vec3 east=normalize(cross(zenith,abs(zenith.y)<.96?vec3(0,1,0):vec3(1,0,0)));
   vec3 north=cross(zenith,east);
   float down=max(.02,dot(V,zenith));
   float a=max(0.,(heightKm-cloudBase-cloudDepth)/down);
   float b=min(length(view),(heightKm-cloudBase+cloudDepth)/down);
   float stepKm=max(0.,(b-a)/14.);
   vec2 drift=vec2(.008*tm,.001*tm)+zenith.xz*70.;
   vec2 toward=vec2(dot(east,sun),dot(north,sun));
   vec2 ray=-vec2(dot(east,V),dot(north,V))/cloudDepth;
   float tau=1.,energy=0.;
   float jitter=.45+.1*hash(floor(gl_FragCoord.xy));
   for(int i=0;i<14;i++){
    if(tau<.015||stepKm<.0001)break;
    float dist=a+(float(i)+jitter)*stepKm;
    float z=(heightKm-cloudBase-down*dist)/cloudDepth;
    vec2 q=ray*dist+drift;
    vec2 p=q*2.8+vec2(z*.32,z*.11);
    float field=fb(p)+.12*n2(q*25.+z)-.32*z*z;
    float density=smoothstep(.48,.78,field)*cloudCover;
    float alpha=1.-exp(-density*min(1.35,stepKm/cloudDepth)*5.);
    float shadow=n2((p+toward*.27)*1.6);
    float scatter=(.35+.34*z+.44*(1.-shadow))*(.77+.25*field);
    energy+=scatter*tau*alpha;
    tau*=1.-alpha;
   }
   vec3 cloudColor=mix(tint,vec3(1.),kind==2.?.78:.34);
   col=col*tau+cloudColor*energy*(.055+.93*max(.62*survey,dayAmount));
  }
  // Count only the path through dense air, not the vacuum above it.
  float column=length(view);
  if(terrain>.5)column*=min(1.,(kind==2.?8.5:11.)/max(1.,heightKm));
  float path=near*air*(1.-exp(-column*(kind==2.?mix(.013,.065,airLevel):.004)));
  col=mix(col,tint*(.08+.8*max(.55*survey,dayAmount)),path*.84);
 }
 if(kind==6.&&storm>0.)col=stormDeck(-V,col);
 if(kind==8.&&iceJet>0.)col=mix(col,stormDeck(-V,col),iceJet);
 if(kind==7.&&methane>0.){
  float haze=1.-exp(-length(view)*.018);
  col=mix(col,vec3(.96,.595,.26)*(.09+.91*max(enhance,dayAmount)),methane*haze);
 }
 if(tile.z>0.){
  vec2 st=vec2(uv.x*360.+180.-tile.x,uv.y*180.-90.+tile.y)/vec2(20.,16.);
  vec2 margin=min(st,1.-st);
  float alpha=smoothstep(0.,.135,min(margin.x,margin.y));
  vec3 hill=texture2D(topography,clamp(st,.001,.999)).rgb;
  vec3 ochre=mix(vec3(.45,.23,.14),vec3(.94,.59,.36),smoothstep(-.08,.10,hill.r-hill.b));
  vec3 rock=mix(ochre,base,.28)*(.23+1.48*hill.g);
  rock*=.91+.17*fb(st*610.);
  col=mix(col,rock*max(signal,.04),alpha*(.76+.24*survey));
 }
 if(low>0.){
  #ifdef LOCAL_TERRAIN
  if(length(view)<.09)col=surfaceDetail(col,sea);
  #endif
  // Project a soft, ship-sized shadow only onto sunlit ground.
  vec3 ground=cameraPosition-view;
  vec3 miss=ground-sun*dot(ground,sun);
  vec3 projected=bow-sun*dot(bow,sun);
  float len2=dot(projected,projected);
  float along=dot(miss,projected)/max(.0001,len2);
  float blur=length(ground)*.006;
  float width=.049+blur;
  float core=length(miss-projected*clamp(along,-.094,.094));
  float shadow=(1.-smoothstep(width*.64,width*1.33,core))*smoothstep(.03,.27,nd);
  col*=1.-.64*shadow*(1.-smoothstep(1.,6.,length(ground)));
 }
 gl_FragColor=vec4(col,1.);
}`
// Animated bow shock on an elongated copy of the Blender globe, in ship
// coordinates. The wake is unlit on the lee side and fades with heat.
export const shockLayer=header+noise+`
uniform float heat;
void main(){
 #include <logdepthbuf_fragment>
 float rim=pow(1.-abs(dot(normalize(view),normalize(norm))),1.4);
 float a=atan(pos.y,pos.x);
 vec2 uv=vec2(a*5.,pos.z*3.-tm*4.);
 float bands=fb(uv+fb(uv*.73));
 float jet=smoothstep(.23,.78,bands);
 float nose=1.-smoothstep(-.77,.9,pos.z+.46*(1.-jet));
 vec3 flame=mix(vec3(1.,.16,.025),vec3(1.,.85,.46),jet*jet);
 float intensity=nose*(.09+rim*1.8)*(.31+1.14*jet)*heat;
 gl_FragColor=vec4(flame,intensity);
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
varying vec3 rp,ringEye;
uniform vec3 dims;
void main(){
 float t=length(position.xz)-1.;
 rp=vec3(normalize(position.xz)*mix(dims.x,dims.y,t),position.y*dims.z).xzy;
 ringEye=(modelViewMatrix*vec4(rp,1.)).xyz;
 gl_Position=projectionMatrix*vec4(ringEye,1.);
 #include <logdepthbuf_vertex>
}`
export const ringF=`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 rp,ringEye;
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
 float km=length(ringEye);
 float gap=smoothstep(.18,1.85,km);
 float grain=mix(.61+.58*hash(floor(gl_FragCoord.xy)),1.,smoothstep(.5,5.,km));
 gl_FragColor=vec4(col*structure*(.1+.86*shad)*grain,clamp(a*1.13*gap,0.,1.));
}`
