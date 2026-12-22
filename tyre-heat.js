import {clamp} from './track.js'

// Game calibration in °C. Tread reacts quickly to scrub, carcass retains
// heat between corners. Both survive switching damage on or off.
export function freshHeat(tyre){
  return {tread:new Float64Array(4).fill(tyre.blanket),core:new Float64Array(4).fill(tyre.blanket),
    wear:new Float64Array(4).fill(1),front:1,rear:1}
}

export function updateHeat(c,tyre,v,dt){
  const heat=c.heat,d=c.condition,wet=c.wet,airborne=c.air&&!c.air.settling
  const cold=c.cold||0
  const air=22+9*(c.sun??.8)-6*wet-30*cold
  const rolling=airborne?0:clamp(v/23,0,1)
  const cooling=.012+.00029*v+.01*cold+(airborne?0:wet*(.024+.0005*v)+(c.powder||0)*(.019+.00024*v))
  const flex=Math.max(0,v*(.055-.000301*v))*(c.gravel?.52:1)
  const lateral=Math.min(1,Math.abs(c.load)),slide=d.slide||0
  const scrub=.93*lateral*lateral+4.1*c.skid+10.5*slide
  const transfer=clamp(-c.accel*.013,-.21,.38)
  const brake=c.brake*(.65+.006*v),drive=Math.max(0,c.accel)*.041*c.gas
  let front=0,rear=0
  for(let i=0;i<4;i++){
    if(d.broken&(1<<i))continue
    const steer=i<2,side=i%2?1:-1
    const load=clamp(1-side*c.load*.44+(steer?transfer:-transfer),.36,1.77)
    const work=steer?brake*4.4+c.lockSmoke*22:brake*1.68+drive+c.wheelSlip*14
    const generated=rolling*(flex+scrub+work)*load*tyre.heating
    const t=heat.tread[i],core=heat.core[i],exchange=(t-core)*.093
    heat.core[i]=clamp(core+dt*(exchange*.38-(core-air)*(.0025+.003*cold)),air,158)
    const next=heat.tread[i]=clamp(t+dt*(generated-exchange-(t-air)*cooling),air,175)
    const below=clamp((tyre.low-next)/37,0,1),hot=clamp((next-tyre.high)/32,0,1)
    const loss=(.22*below+.31*hot)*load*.5
    heat.wear[i]=1+hot*(1.2+hot*.8)
    if(steer)front+=loss
    else rear+=loss
  }
  // Blend in at road speed so the initial clutch bite remains predictable.
  const active=clamp((v-14)/16,0,1)
  heat.front=1-front*active;heat.rear=1-rear*active
  return heat.front*.55+heat.rear*.45
}
