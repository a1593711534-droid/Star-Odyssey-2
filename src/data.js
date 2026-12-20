export const response=async url=>{
 let r=await fetch('assets/'+url)
 if(!r.ok)throw Error(url)
 return r
}
export async function packed(file){
 const arr=await (await response(file)).arrayBuffer()
 if(new Uint8Array(arr)[0]!=31)return JSON.parse(new TextDecoder().decode(arr))
 return new Response(new Blob([arr]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
}
