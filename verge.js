import {length,yas,silverstone} from './circuit.js'
import {at} from './track.js'

// The actual sand slabs used by both the quay mesh and the planting pass.
// The real shoreline differs from our simplified basin and sunken pit exit.
export const pitExcavation=yas?[541,682,-6,26]:null
export const marinaLand=[]
if(yas){
  const [x0,x1,z0,z1]=pitExcavation
  marinaLand.push([-120,1240,-1410,z0],[-120,1240,z1,244],[-120,1240,598,960],
    [-120,x0,z0,z1],[x1,1240,z0,z1],[-120,320,244,598],[944,1240,244,598])
}
export function onLand(x,z){
  // A palm's base ring has a radius of 24 cm.
  return !yas||marinaLand.some(([l,r,a,b])=>x>=l+.25&&x<=r-.25&&z>=a+.25&&z<=b-.25)
}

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

// Distant trees must sit on the two actual triangles below them, not the
// continuous grade envelope (which may be metres away on steep slopes).
let grid
export function terrainGrid(){
  if(grid)return grid
  const xs=road.map(p=>p.x),zs=road.map(p=>p.z),step=silverstone?20:32
  const x0=Math.min(...xs)-416,z0=Math.min(...zs)-416
  const cols=Math.ceil((Math.max(...xs)+448-x0)/step),rows=Math.ceil((Math.max(...zs)+448-z0)/step)
  const elevation=Float32Array.from({length:cols*rows},(_,k)=>ground(x0+Math.floor(k/rows)*step,z0+k%rows*step))
  grid={x0,z0,step,cols,rows,elevation}
  return grid
}
export function terrainHeight(x,z){
  if(yas)return .85
  const {x0,z0,step,rows,cols,elevation:y}=terrainGrid()
  const u=(x-x0)/step,v=(z-z0)/step,i=Math.floor(u),j=Math.floor(v)
  if(i<0||i+1>=cols||j<0||j+1>=rows)return ground(x,z)
  const k=i*rows+j,dx=u-i,dz=v-j
  return y[k]*(1-Math.max(dx,dz))+y[k+rows+1]*Math.min(dx,dz)+
    (dx>dz?y[k+rows]:y[k+1])*Math.abs(dx-dz)
}
