// node tools/physical.js <directory with downloaded tables> <JPL sat.html>
// See README for source URLs. No interpolation across unidentified satellites.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const read=name=>readFileSync(join(process.argv[2],name),'utf8')
const moons=JSON.parse(readFileSync('site/assets/catalog.json')).moons
const naif=new Map()
const sat=readFileSync(process.argv[3],'utf8')
for(const row of sat.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
 const cells=[...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>m[1].trim())
 if(cells.length===20)naif.set(+cells[3],cells[2])
}
assert.equal(naif.get(507),'Elara')
const names={10:'Sun'}
;['Mercury','Venus','Earth','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto'].forEach((id,i)=>names[199+100*i]=id)
const gm={},shape={},diameter={}
for(const [,code,num] of read('gm_de440.tpc').matchAll(/BODY(\d+)_GM\s*=\s*\(\s*(\S+)/gi)){
 const id=names[code]||naif.get(+code)||(+code>=2000000&&+code<3000000?'s'+(+code-2000000):/^920\d{6}$/.test(code)?'s'+(+code-920000000):null)
 const value=Number(num.replace('D','E'))
 if(id&&value>0)gm[id]=value
}
for(const block of read('pck00011.tpc').split('\\begindata').slice(1)){
 for(const [,code,list] of block.split('\\begintext')[0].matchAll(/BODY(\d+)_RADII\s*=\s*\(([^)]+)\)/gi)){
  const id=naif.get(+code),r=list.trim().split(/\s+/).map(Number)
  if(id&&r.length===3&&Math.max(...r)>Math.min(...r))shape[id]=r
 }
}
// JPL orbit table keys 519 and 558 differ from the discovery table spellings.
assert.equal(naif.get(519),'Magaclite')
assert.equal(naif.get(558),'Philophrosyn')
const aliases={Magaclite:'S/2000 J8',Philophrosyn:'S/2003 J15'}
const key=id=>id.replace(/[ _/]/g,'').toLowerCase()
for(const parent of ['Jupiter','Saturn','Uranus','Neptune']){
 const values=new Map(),conflicts=new Set()
 for(const row of read(parent.toLowerCase()+'.html').replace(/\r?\n(?=\s*\d)/g,' ').split('\n')){
  if(!row.includes('&lt;font'))continue
  const line=row.replace(/&lt;.*?&gt;/g,'').trim()
  const match=line.match(/^(.+?)\s+(?:[-+.\d]+\s+){8}([\d.]+)\s+\d{4}$/)
  if(!match)continue
  const [,label,value]=match
  const des=label.match(/S\/\d{4}\s*[JSUN]\s*\d+/)?.[0]
  const name=label.replace(des||'','').trim().split(/\s+/).at(-1)
  for(const n of [name,des]){
   if(!n||/^[IVXL?]+$/.test(n))continue
   const k=key(n)
   if(values.has(k)&&values.get(k)!==+value)conflicts.add(k)
   values.set(k,+value)
  }
 }
 for(const [id,host,r] of moons){
  if(host!==parent||r)continue
  const k=key(aliases[id]||id)
  if(values.get(k)>0&&!conflicts.has(k))diameter[id]=values.get(k)
  else console.log('No unambiguous match',id)
 }
}
console.log('diameters',Object.keys(diameter).length,'triaxial shapes',Object.keys(shape).length,'gravity',Object.keys(gm).length)
writeFileSync('src/physical.json',JSON.stringify({diameter,shape,gm},null,2)+'\n')
