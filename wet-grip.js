import {clamp,length,piscineBridge,roadHalf,pitCover} from './track.js'
import {monaco,suzuka,silverstone,yas} from './circuit.js'

// Broad, lap-periodic low spots. The road shader uses the same field under
// its fine surface texture. Off-line water drains more slowly at the edges.
const phase=2*Math.PI/length
export function pool(s,x){
  const a=phase*s
  return clamp(.24+.29*Math.sin(41*a+.23*x)+.24*Math.sin(79*a-.41*x)+.018*Math.abs(x),0,1)
}

export function rainExposure(s,x=0){
  if(monaco)return Math.min(1-clamp(Math.min(s-1472,1908-s)/14,0,1),clamp((Math.abs(s-piscineBridge)-1.6)/1.4,0,1))
  if(suzuka)return clamp((Math.abs(s-2321.5+.70*x)-11)/4,0,1)
  if(silverstone)return clamp((Math.min(Math.abs(s-1320.5),Math.abs(s-4212.5))-3)/3,0,1)
  if(yas)return Math.min(1-pitCover(s,x),clamp((Math.abs(s-4221)-9)/4,0,1))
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

// A thin film still affects the rubber below the aquaplaning threshold.
// Slicks have more dry contact area; grooves pay back as the film deepens.
export function surfaceGrip(code,s,x,v,wet){
  const film=wet*(.18+.82*rainExposure(s,x))
  const rolling=clamp((v-14)/22,0,1),speed=clamp((v-30)/62,0,1)
  const dry=code==='S'?.032:code==='H'?-.025:code==='W'?-.132:code==='I'?-.071:0
  const grooves=code==='W'?.182*film*film:code==='I'?.133*film:0
  const spray=film*speed*(code==='W'?.022:code==='I'?.051:.12)
  const shoulder=Math.abs(x),paint=clamp(1-Math.abs(Math.abs(shoulder-(roadHalf-.095))-.84)/.27,0,1)
  return (1-.31*film-spray+rolling*(dry*(1-film)+grooves))*(1-.095*film*paint)
}
