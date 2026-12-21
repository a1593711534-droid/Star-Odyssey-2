// Extract radar classes from the full-resolution PIA17655 JPEG. Requires
// sharp for this offline step only. The game consumes a single byte per cell.
import sharp from 'sharp'
import {writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {gridWidth} from '../src/polar.js'

const {data,info:{width,height}}=await sharp(process.argv[2]).raw().toBuffer({resolveWithObject:true})
if(width!==5000||height!==4891)throw Error('Expected NASA PIA17655, 5000 x 4891')
const grid=new Uint8Array(gridWidth**2)
for(let j=0;j<gridWidth;j++)for(let i=0;i<gridWidth;i++){
 const x=2*i-gridWidth,y=2*j-gridWidth
 if(x*x+y*y>gridWidth**2)continue
 // Omit white margins and neutral latitude/longitude grid lines. Use a
 // neighbourhood vote so a dark guide line cannot become a river.
 let sea=0,land=0,echo=0
 for(let dy=-1;dy<=2;dy++)for(let dx=-1;dx<=2;dx++){
  const k=3*(2500+x+dx+(2445+y+dy)*width)
  const r=data[k],g=data[k+1],b=data[k+2]
  if(r>b+14&&r>55){land++;echo+=g}
  else if(b>r+3&&r<128)sea++
 }
 if(land+sea>2)grid[j*gridWidth+i]=sea>land?255:24+12*Math.min(7,Math.floor(echo/land/26))
}
// Interpolate only short holes surrounded by measurements, in a single pass.
const out=grid.slice()
for(let i=gridWidth*2;i<grid.length-2*gridWidth;i++){
 if(grid[i])continue
 let total=0,count=0
 for(const offset of [1,gridWidth,gridWidth+1,gridWidth-1]){
  const a=grid[i-2*offset],b=grid[i+2*offset]
  if(a&&b){total+=a+b;count+=2}
 }
 if(count>=4)out[i]=total/count>175?255:Math.min(108,Math.round(total/count))
}
writeFileSync(new URL('../site/assets/titan-north.bin',import.meta.url),gzipSync(out,{level:9}))
