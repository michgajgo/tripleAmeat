import {chunk} from './scenery.js'
import {length} from './track.js'
self.onmessage=({data:n})=>{
  const attributes=chunk(n*200,n===34?length:n*200+200)
  self.postMessage({n,attributes},Object.values(attributes).map(a=>a.buffer))
}
