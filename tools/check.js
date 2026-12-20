import fs from 'node:fs'
import assert from 'node:assert/strict'
import {V,system,AU,LY,C,minus} from '../src/system.js'
import {flight,throttle} from '../src/flight.js'
let get=n=>fs.readFileSync(new URL('../site/assets/'+n,import.meta.url))
let sys=system(JSON.parse(get('catalog.json')),JSON.parse(get('orbits.json')),new Uint8Array(get('orbits.bin')).buffer)
sys.update(Date.UTC(2026,11,21))
let f=flight(sys),b=sys.lookup
assert.ok(Math.abs(LY/C-31557600)<1e-6)
assert.ok(Math.abs(LY/throttle(1)/31557600-2158505.6976)<1)
assert.equal(throttle(9),C)
assert.equal(throttle(13),5*C)
assert.equal(sys.bodies.filter(a=>a.sat).length,460)
assert.ok(sys.bodies.every(a=>Number.isFinite(a.p.length())))
assert.ok(Math.abs(b.Earth.p.length()/AU-1)<.02)
assert.ok(Math.abs(b.Moon.p.distanceTo(b.Earth.p)-384400)<30000)
for(let id of ['Moon','Mars','Saturn','cassini','Titan','Jupiter','Sun','s1P','s101955','oort','year','Earth']){
 f.select(b[id]); f.start('warp')
 for(let i=0;i<150&&f.mode!='manual';i++)f.tick(.1)
 console.log(id, f.mode, f.pos.distanceTo(b[id].p),f.hull)
 assert.equal(f.mode,'manual')
 assert.ok(f.pos.distanceTo(b[id].p)<=Math.max(.1,b[id].r*5))
 assert.equal(f.hull,100)
}
f.select(b.Moon); f.start('auto')
for(let i=0;i<350&&f.mode!='manual';i++)f.tick(.1)
assert.equal(f.mode,'manual')
assert.equal(f.ref,b.Moon)
f.aim();f.set(13)
for(let i=0;i<35;i++)f.tick(.1)
assert.ok(f.hull<100)
assert.ok(f.pos.distanceTo(b.Moon.p)>b.Moon.r)
console.log('Navigation and collision checks passed')
