import bounds from './bounds.json'
import {packed} from './data.js'
import {proximity} from './proximity.js'
const search=proximity(bounds,packed)
self.onmessage=async ({data})=>{
 try{self.postMessage(await search(data))}
 catch{self.postMessage({rows:[],partial:true})}
}
