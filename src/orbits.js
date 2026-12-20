// Elements in degrees, distances in kilometres. Pass the output vector in so
// the background scan can reuse one scratch vector for a whole catalogue.
export const AU=149597870.7,deg=Math.PI/180,tilt=23.4392911*deg
export const wrap=x=>((x%360)+360)%360
const north={x:0,y:1,z:0},right={x:1,y:0,z:0}
export function orbitInto(v,a,e,i,node,w,m){
 let M=(wrap(m+180)-180)*deg,E=e>.8?(M<0?-Math.PI:Math.PI):M
 for(let n=0;n<18;n++){
  let delta=(E-e*Math.sin(E)-M)/(1-e*Math.cos(E))
  E-=delta
  if(Math.abs(delta)<1e-13)break
 }
 v.set(a*(Math.cos(E)-e),0,-a*Math.sqrt(1-e*e)*Math.sin(E))
 return v.applyAxisAngle(north,w*deg).applyAxisAngle(right,i*deg).applyAxisAngle(north,node*deg)
}
export function minorInto(v,sb,t){
 const [,,,,epoch,a,e,i,o,w,m,n]=sb
 return orbitInto(v,a*AU,e,i,o,w,m+(t+2451545-epoch)*n).applyAxisAngle(right,tilt)
}
