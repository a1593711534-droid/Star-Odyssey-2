import * as T from 'three'
import {V,up,clamp} from './system.js'
import {terrainHeight} from './environment.js'

// Replace the distant globe with a concentric mesh extending beyond the visible
// horizon. Radial spacing is finest underneath the observer and grows outward.
export function terrainSurface(b,body,mobile){
 const globe=body.geometry,g=new T.BufferGeometry()
 const slices=mobile?180:256,rings=mobile?96:144,N=(rings+1)*slices
 const xyz=new T.BufferAttribute(new Float32Array(3*N),3)
 const uv=new T.BufferAttribute(new Float32Array(2*N),2)
 let indices=[]
 for(let r=0;r<rings;r++)for(let j=0;j<slices;j++){
  let a=r*slices+j,c=r*slices+(j+1)%slices
  indices.push(a,a+slices,c,c,a+slices,c+slices)
 }
 g.setAttribute('position',xyz);g.setAttribute('uv',uv);g.setIndex(indices)
 const last=V(),n=V(),axis=V(),side=V(),p=V()
 // Store the mesh relative to its centre. Subtracting a planet radius
 // in a float shader would cost up to half a metre of eye-height precision.
 const centre=V(),metres=V()
 body.material.defines={...body.material.defines,LOCAL_TERRAIN:1}
 body.material.uniforms.patchCentre={value:centre}
 body.material.uniforms.patchMetres={value:metres}
 let previous=-1
 return {
  update(rel){
   const h=rel.length()-b.r
   if(!b.dem||h>650){
    body.geometry=globe;body.position.set(0,0,0)
    centre.set(0,0,0);previous=-1;last.set(0,0,0);return
   }
   body.geometry=g
   n.copy(rel).negate().normalize().applyQuaternion(b.rotation.clone().invert())
   body.position.copy(centre).applyQuaternion(b.rotation)
   if(last.distanceTo(n)*b.r<(h<32?.28:1.3)&&Math.abs(previous-h)<Math.max(1,h*.06))return
   previous=h;last.copy(n)
   centre.copy(n).multiplyScalar(1+terrainHeight(b.dem,n)/b.r)
   body.position.copy(centre).applyQuaternion(b.rotation)
   metres.copy(centre).multiplyScalar(b.r*1000)
   metres.set(metres.x%1024,metres.y%1024,metres.z%1024)
   axis.crossVectors(Math.abs(n.y)<.99?up:V(1,0,0),n).normalize()
   side.crossVectors(n,axis)
   const extent=.22+Math.acos(clamp(b.r/(b.r+Math.max(0,h)+15)))
   for(let j=0;j<slices;j++){
    let a=j*2*Math.PI/slices
    const radial=axis.clone().multiplyScalar(Math.cos(a)).addScaledVector(side,Math.sin(a))
    for(let r=0;r<=rings;r++){
     let k=r*slices+j,t=r/rings,d=extent*(h<32?.007*t+.993*t*t*t:.15*t+.85*t*t)
     p.copy(n).multiplyScalar(Math.cos(d)).addScaledVector(radial,Math.sin(d))
     uv.setXY(k,.5-Math.atan2(p.z,p.x)/(2*Math.PI),Math.acos(clamp(p.y,-1,1))/Math.PI)
     p.multiplyScalar(1+terrainHeight(b.dem,p)/b.r).sub(centre)
     xyz.setXYZ(k,p.x,p.y,p.z)
    }
   }
   xyz.needsUpdate=uv.needsUpdate=true
   g.computeVertexNormals();g.computeBoundingSphere()
   // The first ring is a single point split for the UV fan. Give the
   // coincident vertices one normal to prevent visible radial stripes.
   const normals=g.getAttribute('normal')
   side.set(0,0,0)
   for(let j=0;j<slices;j++)side.add(p.fromBufferAttribute(normals,j))
   side.normalize()
   for(let j=0;j<slices;j++)normals.setXYZ(j,side.x,side.y,side.z)
  },
  dispose(){g.dispose()}
 }
}
