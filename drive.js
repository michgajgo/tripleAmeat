import {wrap,clamp,length,steeringCurve,hill,runoff,inZone,timingLine,pitStart,pitX,pitOuter,pitEntry,inboundX,grid,heading,angleDelta} from './track.js'
import {tyres} from './tyres.js'
import {steeringGuide,speedPlan,lateralGrip} from './trajectory.js'

export const step=.002
const pitSpeed=100/3.6,reverseSpeed=11.2
const ratios=[0,31.5,43,54,65.5,75,84,91,99]
const approach=(value,target,time)=>value+(target-value)*step/time
function refreshTyres(c){
  const wear=Math.min(.18,Math.max(0,c.lap-c.fitted)*c.tyre.wear)
  c.grip=c.dryGrip=c.tyre.grip*(1-wear)
  c.limit=speedPlan(c.dryGrip)
}
export function newCar(){
  const c={...grid,speed:0,yaw:0,steer:0,wheelAngle:0,spin:0,turnRate:0,gear:1,rpm:3800,lap:1,elapsed:0,
    requested:false,inbound:false,service:false,fitted:1,release:true,merging:false,joining:false,launch:true,
    shift:0,impact:0,rebound:0,braking:false,gas:0,rough:false,kerb:false,tyre:tyres[1],accel:0,brake:0,axis:0,slip:0,
    pit:false,pitOffset:0,limiter:false,timed:false,drs:false,eligible:false,load:0,skid:0,reverseHold:0,progress:0}
  refreshTyres(c);return c
}
export function toggleDRS(c){if(c.eligible)c.drs=!c.drs}
export function requestPit(c){if(!c.pit)c.requested=!c.requested}
export function fitTyres(c,tyre,seconds){
  if(!c.service||!tyres.includes(tyre))return
  c.service=false;c.inbound=false;c.tyre=tyre;c.fitted=c.lap+1
  Object.assign(c,{release:true,shift:0,impact:0,rebound:0,axis:0,slip:0,yaw:0,turnRate:0,steer:0,wheelAngle:0,load:0,skid:0,rpm:3800})
  refreshTyres(c);c.elapsed+=seconds
}

function steering(c,input,options,v,pulse){
  // Progressive digital input, fast release. Corrections are steering torque,
  // never a direct change to position or heading. A held input overrides them.
  const direction=clamp(input.steer,-1,1)
  const rise=options.precision?.102+.00123*v:.067+.0006*v
  c.axis=approach(c.axis,direction,Math.abs(direction)<.02?.042:rise)
  const manual=options.precision?c.axis*(.55+.45*Math.abs(c.axis)):c.axis
  const range=clamp(.4/(1+v*v*.00095),.045,.4)
  const strength=options.steerAssist==='full'?1:options.steerAssist==='light'?.54:0
  const assist=strength&&!c.pit&&c.speed>2?clamp(steeringGuide(c,v,range),-strength,strength)*(1-Math.abs(manual)):0
  c.steer=approach(c.steer,clamp(manual+assist,-1,1),.027)
  c.wheelAngle=c.steer*range
  if(c.pit){
    c.slip=approach(c.slip,c.steer*Math.min(3,v*.15),.12)
    const lane=pitX(c.s),left=Math.max(-2.2,9.65-lane)
    c.pitOffset=clamp(c.pitOffset+c.slip*step,left,Math.min(1.55,pitOuter(c.s)-lane-1.25))
    c.yaw=approach(c.yaw,Math.atan2(c.slip,Math.max(1,v)),.12)
    return
  }
  // Downforce increases cornering grip. Braking and steering draw from the
  // same contact patch, so a locked front end will wash wide under braking.
  const lateral=lateralGrip(v,c.grip)*Math.sqrt(1-.57*c.brake*c.brake)
  const requested=Math.tan(c.wheelAngle)*c.speed/3.58
  const rate=clamp(requested,-lateral/Math.max(6,v),lateral/Math.max(6,v))
  c.turnRate=approach(c.turnRate,rate,.034+.02*(1-c.grip))
  c.load=approach(c.load,c.turnRate*c.speed/Math.max(1,lateral),.07)
  c.skid=approach(c.skid,clamp(Math.abs(requested)*v/lateral-.87,0,1),.065)
  const kick=clamp(c.rebound/.132,-2.6,2.6)*step
  c.yaw+=c.turnRate*step+kick;c.rebound-=kick
  const slipAngle=clamp(c.turnRate*.055,-.09,.09)*c.skid
  c.slip=c.speed*Math.sin(c.yaw-slipAngle)
  c.x+=c.slip*step
  const left=c.merging&&c.s<108?9.68:-12.15
  const right=c.merging?pitOuter(c.s)-1.14:(c.s>=6730||c.s<108)?7.1:c.s<370?pitOuter(c.s)-1.14:12.15
  if(c.x<left||c.x>right){
    const side=c.x<left?-1:1
    if(c.impact<=0){
      const travelSide=c.gear<0?-side:side
      const impact=clamp(Math.abs(c.slip)/12+.12,.18,1)
      pulse(impact,Math.round(48+impact*90))
      c.speed*=(1-.32*impact)*Math.max(.22,Math.cos(c.yaw))
      c.impact=.45;c.rebound=-travelSide*(Math.max(0,travelSide*c.yaw)+.14);c.turnRate=0
    }
    c.x=clamp(c.x,left,right)
  }
}

// The pedal has a stop detent. Keeping it down for another 450 ms selects R.
// Forward throttle first brakes a reversing car to rest, then selects first.
function selectDirection(c,input){
  const stopped=Math.abs(c.speed)<.045
  if(stopped&&input.gas>.05){
    if(c.gear<0){c.gear=1;c.gas=0;c.brake=0;c.accel=0;c.speed=0}
    c.release=false
  }
  if(stopped&&input.brake>.24&&input.gas<.05&&c.gear>0&&!c.pit&&!c.merging){
    c.reverseHold+=step
    if(c.reverseHold>=.45){
      Object.assign(c,{gear:-1,release:false,gas:0,brake:0,accel:0,shift:0,speed:0,reverseHold:0})
    }
  }else c.reverseHold=0
}

function assistedBrake(c,i,v){
  const lead=Math.max(3,Math.round(v*.21)),target=c.limit[wrap(i+lead)]
  if(v<target-6)return 0
  const decel=clamp((c.limit[i]-target)*v/lead,0,24)
  return clamp((decel*.76+(v-target-1.1)*3.3)/(32*c.dryGrip),0,.96)
}

function powertrain(c,input,options,i,v,off,pulse){
  const reverse=c.gear<0,direction=reverse?-1:1
  const throttle=reverse?input.brake:input.gas,brake=reverse?input.gas:input.brake
  let auto=0
  if(c.inbound){
    const stopping=Math.min(pitSpeed,Math.sqrt(16*Math.max(0,pitStart-c.s)))
    auto=clamp((v-stopping+1)*.18,0,1)
  }else if(!reverse&&!c.pit&&!c.merging&&(options.autoBrake||c.requested&&i>6300&&i<pitEntry))auto=assistedBrake(c,i,v)
  c.brake=approach(c.brake,Math.max(brake,auto),brake>.1?.062:.129)
  c.braking=c.brake>.045
  c.gas=approach(c.gas,throttle*(1-clamp(c.brake*5,0,1)),.076)
  c.eligible=!reverse&&!c.pit&&inZone(c.s)&&!c.braking&&!brake&&throttle>.05&&v>8&&!off
  if(!c.eligible)c.drs=false
  const surfaceDrag=off?(runoff(i)?8:3.7)*Math.min(1,v/10)+v*.125:0
  const engineBrake=(1-c.gas)*(reverse?3.35:Math.min(1.35,v*.044))
  const drag=(c.drs?.000765:.00096)*v*v*c.tyre.drag+.43+surfaceDrag+engineBrake+Math.abs(c.slip)*.073+c.skid*1.28
  const force=reverse?5.7:Math.min(11.75*c.grip+.072*v,735/Math.max(25,v))
  const thrust=force*c.gas*(c.shift>.043?.32:1)
  const braking=(brake?29+v*.192:32+v*.09)*c.brake*c.grip*Math.sqrt(1-.29*Math.min(1,c.load*c.load))
  c.accel=approach(c.accel,direction*(thrust-braking-drag)-hill[i]*9.81,.042)
  const cap=reverse?reverseSpeed:c.limiter?pitSpeed:97.2
  c.speed=direction*clamp(Math.abs(c.speed)+direction*c.accel*step,0,cap)
  if(!throttle&&Math.abs(c.speed)<.07){c.speed=0;c.accel=0}
  c.shift=Math.max(0,c.shift-step)
  if(!reverse&&!c.shift){
    if(c.gear<8&&v>ratios[c.gear]*.976){c.gear++;c.shift=.081;pulse(.42,22)}
    else if(c.gear>1&&v<ratios[c.gear-1]*.865){c.gear--;c.shift=.102;pulse(.32,17)}
  }
  const kick=c.shift>.048?(c.braking?540:-860):0
  const target=3820+v/(reverse?21:ratios[c.gear])*8500+c.gas*490+kick
  c.rpm=approach(c.rpm,target,.034)
  c.spin=(c.spin-c.speed*step/.364)%(Math.PI*2)
}

function pitLane(c,prev){
  if(c.requested&&prev<pitEntry&&c.s>=pitEntry&&c.speed>0){
    c.entrySlope=clamp(Math.tan(c.yaw)*(1-steeringCurve[pitEntry]*c.x),-.29,.54)
    Object.assign(c,{requested:false,pit:true,inbound:true,origin:c.x,pitOffset:0,yaw:0,slip:0,turnRate:0,drs:false,eligible:false,skid:0,load:0})
  }
  if(c.inbound){
    c.limiter=c.s>=6730;c.x=inboundX(c.s,c.origin,c.entrySlope)
    const next=inboundX(c.s+2,c.origin,c.entrySlope),last=inboundX(c.s-2,c.origin,c.entrySlope)
    const curvature=steeringCurve[Math.floor(c.s)]+(next-2*c.x+last)/4
    c.wheelAngle=approach(c.wheelAngle,Math.atan(curvature*3.58),.075)
    c.steer=clamp(c.wheelAngle/.29,-1,1)
    if(c.limiter)c.speed=Math.min(c.speed,pitSpeed)
    if(c.s>=pitStart-.08){
      Object.assign(c,{s:pitStart,x:pitX(pitStart),service:true,speed:0,accel:0,gas:0,brake:0,braking:false,gear:1})
    }
  }else if(c.pit){
    c.x=pitX(c.s)+c.pitOffset
    if(c.s>=82&&c.s<420){c.limiter=false;c.pit=false;c.merging=true;c.joining=true}
  }
}

export function advance(c,input,options,lapCompleted,pulse){
  if(c.service)return
  selectDirection(c,input)
  const i=Math.floor(c.s),v=Math.abs(c.speed),off=!c.pit&&!c.merging&&Math.abs(c.x)>7.23
  c.grip=c.dryGrip*(off?(runoff(i)?.48:.64):1)
  if(!c.inbound)steering(c,input,options,v,pulse)
  if(c.release){if(c.timed)c.elapsed+=step;return}
  powertrain(c,input,options,i,v,off,pulse)
  c.impact=Math.max(0,c.impact-step)
  c.kerb=!c.pit&&!c.merging&&Math.abs(c.x)>6.13&&!off&&Math.abs(steeringCurve[i])>.00165
  c.rough=off||c.kerb
  const prev=c.s,k=angleDelta(heading(c.s+.5)-heading(c.s-.5))
  const lateral=c.inbound?(inboundX(c.s+1,c.origin,c.entrySlope)-inboundX(c.s-1,c.origin,c.entrySlope))*.5:0
  const ds=c.speed*Math.max(0,Math.cos(c.yaw))*step/Math.max(.28,Math.hypot(1-k*c.x,lateral))
  c.s=wrap(c.s+ds);c.progress+=ds
  if(c.launch&&c.progress>135)c.launch=false
  if(!c.pit)c.yaw=angleDelta(c.yaw-angleDelta(heading(c.s)-heading(prev)))
  if(c.merging&&(c.x<=6.5||c.s>=370))c.merging=false
  if(c.joining&&c.s>=186)c.joining=false
  if(c.requested||c.pit)pitLane(c,prev)
  if(c.timed)c.elapsed+=step
  // Net progress guards both the track wrap and a reverse/forward recrossing.
  if(ds>0&&prev<timingLine&&c.s>=timingLine&&(!c.timed||c.progress>length-1)){
    if(c.timed){lapCompleted(c.elapsed);c.lap++;refreshTyres(c)}
    c.timed=true;c.elapsed=0;c.progress=c.s-timingLine
  }
}
