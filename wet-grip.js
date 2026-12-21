import {clamp,length} from './track.js'
import {monaco,suzuka,silverstone} from './circuit.js'

// Broad, lap-periodic low spots. The road shader uses the same field under
// its fine surface texture. Off-line water drains more slowly at the edges.
const phase=2*Math.PI/length
export function pool(s,x){
  const a=phase*s
  return clamp(.24+.29*Math.sin(41*a+.23*x)+.24*Math.sin(79*a-.41*x)+.018*Math.abs(x),0,1)
}

export function rainExposure(s,x=0){
  if(monaco)return 1-clamp(Math.min(s-1472,1908-s)/14,0,1)
  if(suzuka)return clamp((Math.abs(s-2321.5+.70*x)-11)/4,0,1)
  if(silverstone)return clamp((Math.min(Math.abs(s-1320.5),Math.abs(s-4212.5))-3)/3,0,1)
  return 1
}

// Speed and tread drainage determine water lift. Both physics clocks
// integrate the same short loss and recovery of contact, with no RNG per tick.
export function waterLift(body,s,x,v,rain,wet,code,load,dt){
  const depth=clamp((rain-.28)/.72,0,1)*wet*rainExposure(s,x)
  let target=0,direction=0
  if(depth>0&&v>38){
    const drain=code==='W'?17:code==='I'?11:0
    const threshold=68-18*depth+drain-7*Math.min(1,Math.abs(load))
    const speed=clamp((v-threshold)/19,0,1)
    if(speed){
      const left=pool(s+1.5,x-.85),right=pool(s+1.5,x+.85)
      const standing=clamp((Math.max(left,right)-.43)*3,0,1)
      target=standing*speed*Math.sqrt(depth)*(1-drain*.021)
      // The wheel which hits standing water first tugs the car sideways.
      direction=clamp((right-left)*4.8-load*.46,-1,1)
    }
  }
  const prev=body.aqua||0
  if(!target&&!prev)return 0
  body.aqua=target+(prev-target)*Math.exp(-dt/(target>prev?.055:.32))
  if(body.aqua<.001)body.aqua=0
  if(target){
    body.drift=clamp((body.drift||0)+dt*direction*target*14,-9,9)
    body.rotation??=0
    body.omega=clamp((body.omega||0)+dt*direction*target*5.3,-10,10)
  }
  return body.aqua
}

// Fresh powder and compressed tracks both cost grip. Steering on a loaded
// tyre or crossing an uneven patch at speed can tug one axle out of line.
export function snowGrip(amount,s,x){
  return 1-.53*amount*(.09+.91*rainExposure(s,x))
}
export function snowSlip(body,s,x,v,amount,load,dt){
  if(!amount&&!body.ice)return 0
  const layer=amount*rainExposure(s,x)
  const lateral=clamp(load||0,-1,1)
  const speed=clamp((v-44+24*layer)/34,0,1)
  const patch=pool(s,x)
  const target=layer*speed*(.43*Math.abs(lateral)+.34*patch)
  const prev=body.ice||0
  body.ice=target+(prev-target)*Math.exp(-dt/(target>prev?.14:.53))
  if(body.ice<.0001)body.ice=0
  if(target>.001){
    const tug=clamp(.85*Math.sin(s*2*Math.PI*71/length+.8*x)-lateral,-1,1)*target
    body.rotation??=0
    body.drift=clamp((body.drift||0)+dt*9.7*tug,-9,9)
    body.omega=clamp((body.omega||0)+dt*4.9*tug,-10,10)
  }
  return body.ice
}
