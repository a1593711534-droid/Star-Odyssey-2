import { readFileSync,writeFileSync,readdirSync } from 'node:fs'
import { gzipSync,gunzipSync } from 'node:zlib'
const root=new URL('../site/assets/',import.meta.url)
let index={},bounds={},total=0
for(let name of readdirSync(root).filter(n=>n.endsWith('.json.gz'))){
 const rows=JSON.parse(gunzipSync(readFileSync(new URL(name,root))))
 // Conservative heliocentric bounds also cover the estimated surface radius.
 let lo=Infinity,hi=0
 for(const [,,,r,,a,e] of rows){
  const pad=(Math.abs(r)||1)/149597870.7
  lo=Math.min(lo,a*(1-e)-pad)
  hi=Math.max(hi,a*(1+e)+pad)
 }
 bounds[name]=[Math.floor(lo*1e6)/1e6,Math.ceil(hi*1e6)/1e6]
 index[name.split('.')[0]]=rows.map(([id,name,g])=>[id,name,g])
 total+=rows.length
}
writeFileSync(new URL('../src/bounds.json',import.meta.url),JSON.stringify(bounds,null,2)+'\n')
const packed=gzipSync(JSON.stringify(index),{level:9})
writeFileSync(new URL('names.bin',root),packed)
console.log(total,'names,',packed.length,'bytes')
