// PIA17655 north polar stereographic approximation. Measured graticule
// radii 581, 1172, 1780 px at 80, 70, 60 degrees north in the NASA JPEG.
// The zero meridian points down, east to the right. Two pixels per cell.
export const gridWidth=2048,polarScale=6644/(2*gridWidth)
export function radarAt(grid,n){
 if(!grid||n.y<.82)return 0
 const s=polarScale/(1+n.y)
 const x=Math.floor((.5-n.z*s)*gridWidth),y=Math.floor((.5+n.x*s)*gridWidth)
 if(x<0||y<0||x>=gridWidth||y>=gridWidth)return 0
 return grid[y*gridWidth+x]
}

// Load on demand. Both the globe and the map read the same north-up grid.
// A failed fetch is retried on a subsequent visit, without blocking flight.
export async function loadPolar(b){
 if(b.radar)return b.radar
 if(!b.loadingRadar)b.loadingRadar=(async()=>{
  try{
   const r=await fetch('assets/titan-north.bin')
   if(!r.ok)throw Error(r.status)
   let bytes=new Uint8Array(await r.arrayBuffer())
   if(bytes[0]===31){
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    bytes=new Uint8Array(await new Response(stream).arrayBuffer())
   }
   if(bytes.length!==gridWidth**2)throw Error('invalid grid')
   b.radar=bytes
   return bytes
  }catch{
   console.warn('Titan radar unavailable')
   return null
  }finally{b.loadingRadar=null}
 })()
 return b.loadingRadar
}
