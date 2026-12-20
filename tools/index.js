import { readFileSync,writeFileSync,readdirSync } from 'node:fs'
import { gzipSync,gunzipSync } from 'node:zlib'
const root=new URL('../site/assets/',import.meta.url)
let index={},total=0
for(let name of readdirSync(root).filter(n=>n.endsWith('.json.gz'))){
 const rows=JSON.parse(gunzipSync(readFileSync(new URL(name,root))))
 index[name.split('.')[0]]=rows.map(([id,name,g])=>[id,name,g])
 total+=rows.length
}
const packed=gzipSync(JSON.stringify(index),{level:9})
writeFileSync(new URL('names.bin',root),packed)
console.log(total,'names,',packed.length,'bytes')
