import {monaco,yas,silverstone} from './circuit.js'
import {onDeck,apronEnd,pitEntry,roadHalf,runoff,steeringCurve,wrap,clamp,tracksideX} from './track.js'

// Measure the fraction of each contact patch outside the stripe, including
// brushes where the chassis centre stays on track and only one tyre touches.
export function surfaceMix(car,out={}){
  out.kerb=out.grass=out.stones=out.edge=out.pan=0
  if(car.pit||!Number.isFinite(car.s))return out
  const sin=Math.sin(car.yaw),cos=Math.cos(car.yaw)
  if(Math.abs(car.x)+Math.abs(sin)*1.6+1.01<roadHalf-.15)return out
  let sum=0
  for(let i=0;i<4;i++){
    if(car.condition.broken&(1<<i))continue
    const side=i%2?1:-1,axle=i<2?1.54:-1.58,width=i<2?.32:.42
    const x=car.x+side*(1-width*.5)*cos+axle*sin
    const s=wrap(Math.floor(car.s+axle*cos-side*.83*sin))
    if(x>0&&(s>=pitEntry||s<apronEnd))continue
    const distance=Math.abs(x)-roadHalf+width*.5
    const overlap=clamp(distance/width,0,1)
    const edge=clamp((distance+.15)/width,0,1)
    if(!edge)continue
    const pressure=clamp(1-side*(car.load||0)*.33,.6,1.4)*.25
    const bend=steeringCurve[s],turn=Math.abs(bend)>.00165
    const kerb=turn&&!onDeck(s)?overlap*clamp((1.16-distance)/width,0,1):0
    let loose=0
    if(!monaco&&!yas&&!onDeck(s)){
      const start=silverstone&&turn&&bend*x<0&&!runoff(s)?Math.abs(tracksideX(s,Math.sign(x)*10.72))-roadHalf:
        silverstone&&!turn?0:1.93
      loose=clamp((distance-start)/width,0,1)
    }
    out.edge+=(edge-loose-kerb)*pressure
    out.kerb+=kerb*pressure
    if(runoff(s))out.stones+=loose*pressure
    else out.grass+=loose*pressure
    out.pan+=side*edge*pressure
    sum+=edge*pressure
  }
  if(sum)out.pan=.66*out.pan/sum
  return out
}

// A tyre pushes a rolling wave of gravel. Shape two uncorrelated wheels'
// noise with slow load variations and overlapping grains, without pitched
// impacts. Crossfade the seam so a steady cruise has no repeating tick.
export function rollingGravel(samples,rate,seed){
  const random=()=>{seed=seed*16807%2147483647;return seed/2147483647}
  const join=Math.round(rate*.08)
  let grain=0,load=0,low=0,high=0,next=0,force=0
  const a=1-Math.exp(-2*Math.PI*2600/rate),b=1-Math.exp(-2*Math.PI*260/rate)
  const attack=1-Math.exp(-1/(.002*rate)),release=1-Math.exp(-1/(.008*rate))
  for(let i=0;i<samples.length+join;i++){
    if(i>=next){
      next=i+Math.round(rate*(.001+random()*.007))
      force=random()**2
    }
    grain+=(force-grain)*(force>grain?attack:release)
    load+=(random()-.5-load)*(.003*48000/rate)
    low+=(random()*2-1-low)*a
    high+=(low-high)*b
    const v=(low-high)*(.24+.94*grain+load*3.2)
    if(i<samples.length)samples[i]=v
    else{
      const j=i-samples.length
      samples[j]+=(v-samples[j])*(1-j/join)
    }
  }
}

export function shoulderAudio(ctx,bus,hiss){
  const pan=ctx.createStereoPanner()
  pan.connect(bus)
  const grass=hiss(470,.63,pan),blades=hiss(2700,.8,pan),grit=hiss(520,.58,pan)
  const edge=hiss(380,.91,pan),rumble=hiss(99,.86,pan)
  const buffer=ctx.createBuffer(2,Math.floor(ctx.sampleRate*3.7),ctx.sampleRate)
  for(let i=0;i<2;i++)rollingGravel(buffer.getChannelData(i),ctx.sampleRate,348+i*1943)
  const source=ctx.createBufferSource(),stones=ctx.createGain(),muffle=ctx.createBiquadFilter()
  source.buffer=buffer;source.loop=true;stones.gain.value=0
  muffle.type='lowpass';muffle.Q.value=-3
  source.connect(muffle).connect(stones).connect(pan);source.start()
  const mix={}
  const crunch=hiss(950,.77,pan)
  function update(car,speed,wet,set,inside){
    surfaceMix(car,mix)
    const roll=Math.min(1,speed/14),fast=Math.min(1,speed/72)
    const volume=roll*(.48+.52*fast)
    set(crunch.level,volume*((car.powder||0)*.23+(car.slush||0)*.13)*(inside?.64:1),.04)
    set(crunch.pitch,530+fast*710+340*(car.slush||0),.06)
    set(pan.pan,mix.pan,.023)
    set(edge.level,.19*volume*mix.edge,.009)
    set(edge.pitch,245+speed*5.4)
    set(grass.level,.41*volume*mix.grass,.033)
    set(grass.pitch,236+speed*3.3)
    set(blades.level,(.13-.06*wet)*volume*mix.grass,.025)
    const gravel=volume*mix.stones
    set(grit.level,.30*gravel,.035)
    set(grit.pitch,340+fast*405)
    set(rumble.level,volume*(.59*mix.stones+.34*mix.grass+.17*mix.kerb),.033)
    set(source.playbackRate,.56+fast*.68,.055)
    set(muffle.frequency,(1560+fast*1880)*(1-.35*wet),.06)
    set(stones.gain,gravel*.52*(1-.26*wet),.031)
    return mix.kerb
  }
  function silence(t){
    for(const param of [crunch.level,edge.level,grass.level,blades.level,grit.level,rumble.level,stones.gain]){
      param.cancelScheduledValues(t);param.setTargetAtTime(0,t,.008)
    }
  }
  return {update,silence}
}
