import {Vector3} from 'three/src/math/Vector3.js'
import {AU,deg,minorInto} from './orbits.js'

// Keep ephemerides out of the render loop. The radial bounds include the body
// radius. Only a shell that can beat the current eighth candidate needs decoding.
export function proximity(bounds,load){
 const cache=new Map()
 async function chunk(file){
  if(cache.has(file))return cache.get(file)
  const rows=await load(file)
  let vmax=0
  for(const row of rows){
   const a=row[5],e=row[6],n=Math.abs(row[11])
   // Maximum two-body speed at perihelion in km/s.
   vmax=Math.max(vmax,a*AU*n*deg/86400*Math.sqrt((1+e)/(1-e)))
  }
  const data={rows,vmax,xyz:new Float64Array(3*rows.length)}
  cache.set(file,data)
  return data
 }
 return async function search({pos,tt,limit,ignore}){
  const scratch=new Vector3(),ship=new Vector3(...pos),r=ship.length(),best=[],used=new Set()
  const files=Object.entries(bounds).map(([file,[lo,hi]])=>[file,Math.max(lo*AU-r,r-hi*AU)])
  files.sort((a,b)=>a[1]-b[1])
  let partial=false
  for(const [file,lower] of files){
   if(lower>limit)break
   used.add(file)
   let data
   try{data=await chunk(file)}catch{partial=true;continue}
   const {rows,xyz,vmax}=data
   const age=Math.abs(data.tt-tt)*86400
   const refresh=!(age<30)
   if(refresh)data.tt=tt
   // Stale samples can only reject a candidate outside its possible travel.
   const drift=refresh?0:age*vmax+.01
   for(let i=0,j=0;i<rows.length;i++,j+=3){
    const sb=rows[i],radius=Math.abs(sb[3])||1
    if(refresh)minorInto(scratch,sb,tt).toArray(xyz,j)
    const d2=(xyz[j]-pos[0])**2+(xyz[j+1]-pos[1])**2+(xyz[j+2]-pos[2])**2
    if(d2>(limit+radius+drift)**2||'s'+sb[0]===ignore)continue
    const d=(refresh?Math.sqrt(d2):minorInto(scratch,sb,tt).distanceTo(ship))-radius
    if(d>limit)continue
    best.push({sb,d});best.sort((a,b)=>a.d-b.d)
    if(best.length>8)best.pop()
    if(best.length===8)limit=best[7].d
   }
  }
  for(const name of cache.keys())if(!used.has(name))cache.delete(name)
  return {rows:best.map(x=>x.sb),partial}
 }
}
