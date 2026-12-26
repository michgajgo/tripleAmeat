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
  // Red: compressed snow, green: displaced water, blue: rubber, alpha: skid.
  // Stamp once per contact cell crossed, not once per rendered frame or tick.
  let clock=0,wash=0,fade=0
  const drying=new Set(),stained=new Set()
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
  function deposit(i,n,water,rubber,skid){
    if(n<0||n>=lanes)return
    const p=(i*lanes+n)*4
    if(water){pixels[p+1]=Math.min(255,pixels[p+1]+water);drying.add(i)}
    if(rubber||skid){
      pixels[p+2]=Math.min(255,pixels[p+2]+rubber)
      pixels[p+3]=Math.max(skid,pixels[p+3]);stained.add(i)
    }
    dirty.add(i)
  }
  function wheels(car,s,x,v,dt,weather){
    if(Math.abs(v)<.4||Math.abs(x)>8||!dt||car.air||car.service||car.retired)return
    if(weather.snowCover>.005)pass(s,x,v,dt)
    const wet=weather.wet||0
    if(wet<.002&&weather.snowCover>.08)return
    const water=wet>.002?Math.round(69-36*(weather.rain||0)):0
    const rubber=Math.round((1-wet)*(4+10*unit(car.brake||0)+6*Math.abs(car.load||0)))
    const skid=Math.round((1-wet)*255*unit(Math.max(car.lockSmoke||0,car.condition?.slide||0,(car.skid||0)-.25)))
    const count=Math.min(16,Math.ceil(Math.abs(v*dt)*stations/length))
    for(let k=count-1;k>=0;k--){
      const i=row(s-k*v*dt/count),left=column(x-.82),right=column(x+.82),stamp=(i*lanes+left)*lanes+right
      if(car.printCell===stamp)continue
      car.printCell=stamp
      for(let side=0;side<2;side++){
        const n=side?right:left
        deposit(i,n,water,rubber,skid)
        for(let j=-1;j<=1;j+=2)deposit(i,n+j,water>>2,rubber>>2,skid>>2)
      }
    }
  }
  function weatherRows(rows,channel,loss){
    for(const i of rows){
      let busy=0
      for(let j=i*lanes*4+channel,end=(i+1)*lanes*4;j<end;j+=4){
        pixels[j]=Math.max(0,pixels[j]-loss);busy|=pixels[j]
        if(channel===2){pixels[j+1]=Math.max(0,pixels[j+1]-loss);busy|=pixels[j+1]}
      }
      if(!busy)rows.delete(i)
      dirty.add(i)
    }
  }
  function advance(dt,rate,rain=0){
    clock+=dt
    wash+=dt*(2+rain*52);fade+=dt*(.14+rain*3)
    if(clock<.5)return
    const decay=Math.ceil(clock*(5+rate*12));clock%=.5
    weatherRows(active,0,decay)
    if(wash>=1){weatherRows(drying,1,Math.floor(wash));wash%=1}
    if(fade>=1){weatherRows(stained,2,Math.floor(fade));fade%=1}
  }
  function clear(){
    for(const rows of [active,drying,stained]){
      for(const i of rows)dirty.add(i)
      rows.clear()
    }
    pixels.fill(0);clock=wash=fade=0
  }
  function film(s,x,wet){
    if(!wet||!drying.size||Math.abs(x)>7.1)return wet
    const i=row(s)*lanes
    const sum=pixels[(i+column(x-.82))*4+1]+pixels[(i+column(x+.82))*4+1]
    return wet*(1-.58*sum/510)
  }
  return {pixels,dirty,pass,wheels,film,advance,clear,track(s,x){return pixels[(row(s)*lanes+column(x))*4]/255}}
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
