import {length,yas,silverstone} from './circuit.js'
import {at} from './track.js'

// The land beyond the streamed banks. Every point stays below the grade
// envelope of the nearby road, so distant slopes never cover the asphalt.
const road=[]
for(let i=0;i<length;i+=18)road.push(at(i))
export function ground(x,z){
  if(yas)return .85
  let floor=Infinity
  for(const v of road){
    const dx=v.x-x,dz=v.z-z
    floor=Math.min(floor,v.y+(silverstone?.045:.19)*Math.sqrt(dx*dx+dz*dz)-(silverstone?2.35:9.4))
  }
  return floor
}
