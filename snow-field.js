import {length,wrap,clamp,roadHalf} from './track.js'
import {line} from './trajectory.js'
import {rainExposure} from './wet-grip.js'

// Stations, not world XZ: the two decks of the Suzuka crossing never alias.
export const stations=2048,lanes=64
const row=s=>Math.floor(wrap(s)*stations/length)%stations
const column=x=>clamp(Math.floor(x*4+32),0,63)
const unit=x=>clamp(x,0,1)
export function snowField(){
  const pixels=new Uint8Array(stations*lanes*4),dirty=new Set(),active=new Set()
  let clock=0
  function mark(s,x){
    const i=row(s),n=column(x),p=(i*lanes+n)*4
    pixels[p]=255
    if(n>0)pixels[p-4]=Math.max(90,pixels[p-4])
    if(n<63)pixels[p+4]=Math.max(90,pixels[p+4])
    dirty.add(i);active.add(i)
  }
  function pass(s,x,v,dt){
    if(Math.abs(v)<.4||Math.abs(x)>8||!dt)return
    const count=Math.min(8,Math.ceil(Math.abs(v*dt)/2))
    for(let i=0;i<count;i++){
      const pos=s-i*v*dt/count
      mark(pos,x-.82);mark(pos,x+.82)
    }
  }
  function advance(dt,rate){
    clock+=dt
    if(clock<.5)return
    const decay=Math.ceil(clock*(5+rate*12));clock%=.5
    for(const i of active){
      let busy=0
      for(let j=i*lanes*4,end=j+lanes*4;j<end;j+=4){
        pixels[j]=Math.max(0,pixels[j]-decay);busy|=pixels[j]
      }
      if(!busy)active.delete(i)
      dirty.add(i)
    }
  }
  function clear(){for(const i of active)dirty.add(i);active.clear();pixels.fill(0);clock=0}
  return {pixels,dirty,pass,advance,clear,track(s,x){return pixels[(row(s)*lanes+column(x))*4]/255}}
}

// Multiplayer uses the common, seeded racing groove. Interpolated remote wheel
// marks are cosmetic there: packet arrival order must never determine grip.
export function snowGrip(c,e,code){
  if(!e||!(e.snowCover||e.iceRisk||e.slush||e.snowRate)){
    c.cold=c.powder=c.slush=c.ice=0;return 1
  }
  const {s,x}=c,exposure=rainExposure(s,x),i=Math.floor(wrap(s))
  const groove=unit(1-Math.abs(x-line[i])*.42)
  const margin=unit((Math.abs(x)-roadHalf+2)*.5)
  const variation=.94+.06*Math.sin(i*2*Math.PI*47/length+e.seed*.01)
  const field=e.field
  const traffic=field?(field.track(s,x-.82)+field.track(s,x+.82))*.5:0
  c.powder=unit(e.snowCover*exposure*variation*(1-.28*groove+.32*margin)*(1-.39*traffic))
  c.slush=e.slush*exposure;c.ice=e.iceRisk*exposure
  c.cold=unit((18-e.roadTemp)/24)*(.36+.64*exposure)
  const tread=code==='W'?1:code==='I'?.75:0
  return clamp((1-c.powder*(.63-.16*tread))*(1-c.ice*.42)*(1-c.slush*(.34-.12*tread))*(1-.09*c.cold),.25,1)
}
