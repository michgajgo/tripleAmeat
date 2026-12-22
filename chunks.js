import {chunk} from './scenery.js'
import {length,chunkCount} from './track.js'

// One key per circuit section. A new worker hash replaces that section in place.
// Only generated geometry goes here. Driver data never enters this cache.
const revision=import.meta.url
const cache=new Promise(resolve=>{
  if(!import.meta.env.PROD||!self.indexedDB)return resolve(null)
  const request=indexedDB.open('triple-terrain',1)
  request.onupgradeneeded=()=>request.result.createObjectStore('sections')
  request.onerror=request.onblocked=()=>resolve(null)
  request.onsuccess=()=>{
    request.result.onversionchange=()=>request.result.close()
    resolve(request.result)
  }
}).catch(()=>null)
function lookup(db,key){
  return new Promise(resolve=>{
    const read=db.transaction('sections').objectStore('sections').get(key)
    read.onsuccess=()=>{
      const m=read.result?.revision===revision&&read.result.mesh
      const size=m?.position?.length/3
      resolve(size>0&&m.uv?.length===size*2&&m.tint?.length===size*3&&m.layer?.length===size&&
        m.index?.length>0&&m.offsets?.length&&Object.values(m).every(ArrayBuffer.isView)?m:null)
    }
    read.onerror=()=>resolve(null)
  })
}
let writable=true
self.onmessage=async({data:n})=>{
  const key=self.name+'-'+n
  let mesh,db
  try{
    db=await cache
    if(db)mesh=await lookup(db,key)
  }catch{}
  if(!mesh){
    mesh=chunk(n*200,n===chunkCount-1?length:n*200+200)
    if(db&&writable){
      try{
        const tx=db.transaction('sections','readwrite')
        tx.onabort=()=>{writable=false}
        tx.objectStore('sections').put({revision,mesh},key)
      }catch{writable=false}
    }
  }
  self.postMessage({n,attributes:mesh},Object.values(mesh).map(a=>a.buffer))
}
