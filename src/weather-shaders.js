import {polarScale} from './polar.js'

// A visible-light sky under the orange aerosol layer. Survey illumination
// can lift the night side, so it is applied to the sky as well as the coast.
export const titanSky=`
uniform float methane,enhance;
vec3 hazeSky(vec3 d){
 float y=dot(zenith,d);
 vec3 e=normalize(cross(zenith,abs(zenith.y)<.97?vec3(0.,1.,0.):vec3(1.,0.,0.)));
 vec3 n=cross(zenith,e);
 vec2 p=vec2(dot(d,e),dot(d,n))/max(.065,y+.09);
 vec2 drift=vec2(.022*tm,0.)+zenith.xz*43.;
 float roll=fb(p*.86+drift);
 float body=fb(p*1.7+roll*1.4+drift+tm*.003);
 float wisp=fb(p*5.4+drift*2.+body*3.);
 float cloud=smoothstep(.26,.85,.63*body+.25*roll+.25*wisp);
 float path=exp(-max(y,0.)*7.);
 float forward=pow(max(0.,dot(d,sun)),17.);
 float light=max(enhance,smoothstep(-.25,.37,dot(zenith,sun)));
 vec3 ceiling=mix(vec3(1.,.76,.43),vec3(.30,.155,.094),cloud);
 ceiling+=vec3(1.,.74,.35)*forward*.52*(1.-cloud);
 return mix(ceiling,vec3(.96,.595,.26),path)*(.09+.91*light);
}
`

export const worlds=`
uniform float radarBlend;
uniform vec3 figure;
uniform vec3 stormCenter,stormEast,stormNorth;
uniform vec2 stormScale;

// Approximate polar stereographic coordinates from the graticule of
// PIA17655. Returns the radar class and mixes the survey with the haze.
vec3 methaneSeas(vec3 base,vec3 n,vec3 V,vec3 N,float mu){
 vec2 p=vec2(-n.z,n.x)*${polarScale.toFixed(9)}/(1.+n.y);
 vec2 uv=p+.5;
 float radar=texture2D(topography,clamp(uv,.001,.999)).r;
 float extent=(1.-smoothstep(.48,.5,length(p)))*smoothstep(.005,.09,radar);
 vec2 km=p*3175.;
 // Break up interpolated edges only at sub-grid scale. Coast position at
 // orbital distances comes entirely from the classification.
 float low=near*(1.-smoothstep(14.,62.,length(view)));
 if(low>.001){
  vec2 inlet=vec2(fb(km*1.7),fb(km*1.8+31.))-.5;
  float c=texture2D(topography,uv+inlet*.00043).r;
  radar=mix(radar,c,low);
 }
 float salt=fb(km*.085);
 float rough=fb(km*.62+salt*1.9);
 float grain=fb(km*3.6+rough*2.);
 float water=smoothstep(.56+.10*low,.8-.10*low,radar+(.068+.16*low)*(rough-.5)+low*.09*(grain-.5));
 float echo=clamp(2.35*radar,0.,1.);
 vec3 rock=mix(vec3(.27,.115,.065),vec3(.99,.74,.405),
  clamp(.46*echo+.45*salt+.35*rough+.26*grain-.32,0.,1.));
 if(low>.001){
  float sand=fb(km*18.+grain*4.);
  float crags=fb(km*7.6+vec2(rough*7.,grain*5.));
  float slope=fb(km*7.6+vec2(rough*7.,grain*5.)+vec2(.18,.16));
  float light=clamp(.49+2.7*(crags-slope),0.,1.);
  rock*=mix(1.,.29+.44*sand+.43*crags+.46*light,low);
  rock*=1.-.39*low*smoothstep(.38,.6,radar);
 }
 // Wind streaks at oblique incidence and diffuse reflection of the bright
 // aerosol sky on liquid. The ripple scale and glints are illustrative.
 float wave=fb(km*vec2(6.,31.)+vec2(tm*.24,-tm*.62)+salt);
 float ripple=fb(km*vec2(19.,64.)+vec2(tm*.49,tm*.38)+wave);
 float fresnel=pow(1.-mu,3.);
 float reflected=pow(max(0.,dot(reflect(-sun,N),V)),80.);
 float shimmer=near*clamp(.24*wave+.57*ripple+.4*rough,0.,1.);
 vec3 sea=mix(vec3(.022,.07,.093),vec3(.052,.225,.26),.63*salt+.33*rough);
 float shine=smoothstep(.62,.92,wave*.36+ripple*.64);
 sea+=vec3(1.,.64,.31)*((.92*fresnel+.42*reflected)*(.54+.72*shimmer)+.11*shimmer+.22*shine*low);
 vec3 coast=mix(rock,sea,water);
 coast+=vec3(.32,.22,.12)*(water*(1.-water)*2.5);
 float veil=fb(km*.011+vec2(.005*tm,0.));
 coast*=.81+.33*veil;
 return mix(base,coast,extent*radarBlend);
}

// Voyager 2 epoch. Distances project onto the local east/north basis
// before applying a differential rotation and advecting the bright clouds.
vec3 neptuneWeather(vec3 n,vec3 base){
 if(dot(n,stormCenter)<.69)return base;
 vec2 p=vec2(dot(n,stormEast),dot(n,stormNorth))*stormScale;
 float r=length(p);
 if(r>2.85)return base;
 float warp=fb(p*3.3+vec2(-tm*.012,0.))-.5;
 p.y+=warp*.125+.08*p.x;
 float d=length(p);
 // Bound shear during long play sessions so the cloud texture cannot
 // wind down to concentric one-pixel rings.
 vec2 q=spin(-1.3/(.56+d)-tm*.024-.37*sin(tm*.058+d*2.3))*p;
 vec2 streak=q*(3.5+warp*.5);
 float curl=fb(streak);
 float twist=fb(streak*4.4+curl*2.);
 float fine=fb(streak*19.+twist*3.);
 float filamentNoise=fb(p*vec2(18.,41.)+twist*2.3+vec2(tm*.069,0.));
 float swirl=twist*.31+curl*.26+fine*.17+filamentNoise*.26;
 float outer=d+.21*(swirl-.5);
 float core=1.-smoothstep(.74,1.1,outer);
 float rim=exp(-abs(outer-.94)*8.);
 vec3 dark=mix(vec3(.032,.074,.205),vec3(.17,.37,.68),smoothstep(.23,.8,swirl));
 dark*=.74+.24*d;
 vec3 field=mix(base,vec3(.12,.41,.76),.4);
 field*=.78+.49*fb(p*vec2(7.,38.)+vec2(tm*.15,0.)+curl*1.7);
 field=mix(field,dark,core)+vec3(.05,.11,.145)*rim;
 // Long, broken companion clouds to the south and east of the vortex,
 // plus finer streamers wrapping the northwest boundary.
 float y=p.y+smoothstep(-1.32,.12,p.x)*.38-.18*max(0.,p.x);
 vec2 z=vec2(p.x-tm*.021,y+.055*twist);
 float billow=fb(z*vec2(4.5,16.)+warp*1.6);
 float ice=fb(z*vec2(17.,55.)+billow*3.);
 float veil=fb(z*vec2(53.,108.)+ice*2.);
 float filament=.56*billow+.31*ice+.24*veil;
 float stream=exp(-abs(y+.66+warp*.18)*5.)*smoothstep(-1.65,-.23,p.x);
 float cap=exp(-abs(outer-1.08)*9.)*smoothstep(.15,.8,p.y-p.x*.5);
 float trail=exp(-abs(y+.16+warp*.45)*4.8)*smoothstep(.53,1.5,p.x);
 float condense=stream+cap*.72+trail*.85;
 float cloud=smoothstep(.48,.94,filament+.41*condense)*smoothstep(.06,.46,condense);
 vec3 white=mix(vec3(.56,.78,1.),vec3(1.22,1.27,1.29),ice);
 field*=1.-.18*condense;
 field=mix(field,white,cloud);
 return mix(base,field,1.-smoothstep(1.55,2.8,r));
}
`
