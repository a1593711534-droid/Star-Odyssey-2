// Optional offline conversion. Requires sharp 0.34.5, not needed to build
// or play. Usage: node tools/mars-detail.js <folder with both MEGR tiles>
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {fileURLToPath} from 'node:url'

// Each crop spans 20° of longitude and 16° of latitude. One texel is
// about 462 m north-south. Combine local slope with a longer baseline for
// visibility at both survey altitude and close range. No change to physics.
const width=20*128,height=16*128,row=90*128
for(const [name,tile,west,north] of [
 ['olympus','44n180',216,26],['valles','00n270',291,-5]
]){
 const raw=fs.readFileSync(path.join(process.argv[2],'megr'+tile+'hb.img'))
 assert.equal(raw.length,2*row*44*128)
 const x0=128*(west-Number(tile.slice(3)))
 const y0=128*(Number(tile.slice(0,2))-north)
 const result=Buffer.alloc(width*height*3)
 for(let y=0;y<height;y++){
  const cos=Math.cos((north-(y+.5)/128)*Math.PI/180)
  for(let x=0;x<width;x++){
   const k=(y0+y)*row+x0+x
   const sample=(dx,dy)=>raw.readInt16BE((k+dx+dy*row)*2)
   const slope=r=>((sample(r,0)-sample(-r,0))/cos+sample(0,r)-sample(0,-r))/(2*r*462*Math.SQRT2)
   const shade=.56*slope(1)+.27*slope(4)+.17*slope(12)
   const alt=sample(0,0)
   const convex=alt-(sample(-8,0)+sample(8,0)+sample(0,-8)+sample(0,8))/4
   const light=128+86*Math.tanh(shade*6)+30*Math.tanh(convex/170)
   const warmth=16*Math.tanh((alt-(name==='olympus'?11000:-2500))/3800)
   const i=(y*width+x)*3
   result[i]=Math.min(255,Math.max(0,light+warmth))
   result[i+1]=light
   result[i+2]=Math.min(255,Math.max(0,light-warmth))
  }
 }
 await sharp(result,{raw:{width,height,channels:3}}).webp({quality:91})
  .toFile(fileURLToPath(new URL('../site/assets/'+name+'.webp',import.meta.url)))
}
