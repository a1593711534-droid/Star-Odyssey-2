// Usage: node tools/mars.js /path/to/megr90n000eb.img
// https://pds-geosciences.wustl.edu/mgs/urn-nasa-pds-mgs_mola_topography_derived/meg016/megr90n000eb.xml
import fs from 'node:fs'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
const raw=fs.readFileSync(process.argv[2])
const w=2880,h=1440,stride=2*w*2
assert.equal(raw.length,stride*2*h)
const out=Buffer.alloc(w*h*2)
let min=Infinity,max=-Infinity
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 // MOLA longitude starts at 0°E. The globe's UV seam is at 180°E.
 const i=y*2*stride+4*((x+w/2)%w)
 const mean=(raw.readInt16BE(i)+raw.readInt16BE(i+2)+raw.readInt16BE(i+stride)+raw.readInt16BE(i+stride+2))/4
 // MEGR stores radius relative to 3396 km. Game uses 3389.5 km.
 const value=Math.round((mean+6500)/100)
 min=Math.min(min,value);max=Math.max(max,value)
 out.writeInt16LE(value,2*(y*w+x))
}
console.log('MOLA radial offset from mean (km)',min/10,max/10)
assert.ok(min>=-200&&min<-100&&max>240&&max<=300)
fs.writeFileSync(new URL('../site/assets/mola.bin',import.meta.url),gzipSync(out,{level:9}))
