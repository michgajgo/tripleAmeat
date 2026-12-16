import {chunk} from './scenery.js'
import {length,chunkCount} from './track.js'
self.onmessage=({data:n})=>{
  const attributes=chunk(n*200,n===chunkCount-1?length:n*200+200)
  self.postMessage({n,attributes},Object.values(attributes).map(a=>a.buffer))
}
