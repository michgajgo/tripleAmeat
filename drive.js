import {wrap,clamp,steeringCurve,hill,runoff,brakingProfile,inZone,timingLine,pitStart,pitX,pitOuter,pitEntry,inboundX,grid,heading,angleDelta} from './track.js'
import {tyres} from './tyres.js'

export const step=.002
const pitSpeed=100/3.6
const ratios=[0,31.5,43,54,65.5,75,84,91,99]
export function newCar(tyre=tyres[0]){
  return {...grid,speed:0,yaw:0,steer:0,turnRate:0,gear:1,rpm:3800,lap:1,elapsed:0,
    requested:false,inbound:false,service:false,fitted:1,release:true,merging:false,
    shift:0,impact:0,rebound:0,braking:false,gas:0,rough:false,lock:false,tyre,accel:0,brake:0,axis:0,slip:0,
    pit:false,pitOffset:0,limiter:false,timed:false,drs:false,eligible:false,limit:brakingProfile(tyre.grip),grip:tyre.grip}
}
export function toggleDRS(c){if(c.eligible)c.drs=!c.drs}
export function requestPit(c){if(!c.pit)c.requested=!c.requested}
export function fitTyres(c,tyre,seconds){
  c.service=false;c.inbound=false;c.tyre=tyre;c.fitted=c.lap+1
  Object.assign(c,{release:true,shift:0,impact:0,rebound:0,axis:0,slip:0,yaw:0,turnRate:0,steer:0,rpm:3800})
  c.limit=brakingProfile(tyre.grip);c.grip=tyre.grip;c.elapsed+=seconds
}
function approach(value,target,time){return value+(target-value)*step/time}
function steering(c,input,precision,v,pulse){
  // Digital controls ramp up progressively, then unwind quickly on release.
  // Precision only changes input sensitivity. The road cannot turn the wheels.
  const direction=clamp(input.steer,-1,1)
  const rise=precision?.111+.0013*v:.069+.00064*v
  c.axis=approach(c.axis,direction,Math.abs(direction)<.02?.036:rise)
  if(!c.lock&&Math.abs(c.axis)>.957){c.lock=true;pulse(.9,75)}
  if(Math.abs(c.axis)<.8)c.lock=false
  const steeringRange=clamp(.40/(1+v*v*.00095),.045,.40)
  c.steer=precision?c.axis*(.55+.45*Math.abs(c.axis)):c.axis
  if(c.pit){
    c.slip=approach(c.slip,c.steer*Math.min(3,v*.15),.12)
    const lane=pitX(c.s),left=Math.max(-2.2,9.65-lane)
    c.pitOffset=clamp(c.pitOffset+c.slip*step,left,Math.min(1.55,pitOuter(c.s)-lane-1.25))
    c.yaw=approach(c.yaw,Math.atan2(c.slip,Math.max(1,v)),.12)
    return
  }
  const maxRate=(21+v*v*.0049)*c.grip/Math.max(6,v)
  const rate=clamp(Math.tan(c.steer*steeringRange)*v/3.58,-maxRate,maxRate)
  c.turnRate=approach(c.turnRate,rate,.042)
  const kick=clamp(c.rebound/.132,-2.6,2.6)*step
  c.yaw+=c.turnRate*step+kick;c.rebound-=kick
  c.slip=v*Math.sin(c.yaw)
  c.x+=c.slip*step
  const left=c.merging&&c.s<108?9.68:-12.15
  const right=c.merging?pitOuter(c.s)-1.14:(c.s>=6707||c.s<108)?7.1:c.s<370?pitOuter(c.s)-1.14:12.15
  if(c.x<left||c.x>right){
    const side=c.x<left?-1:1
    if(c.impact<=0){
      pulse(1,130);c.speed*=.68*Math.max(.2,Math.cos(c.yaw));c.impact=.45
      // A finite impact impulse turns us away from the barrier. Never point
      // the car along it, even while sliding against a curved wall.
      c.rebound=-side*(Math.max(0,side*c.yaw)+.13)
      c.turnRate=0
    }
    c.x=clamp(c.x,left,right)
  }
}
function assistedBrake(c,i,v){
  if(c.limiter)return 0
  const ahead=Math.floor(wrap(i+v*.48+1)),near=c.limit[i],target=c.limit[ahead]
  if(v<target-12)return 0
  const error=v-target
  const decel=(near-target)/.48
  return clamp((decel*.72+error*2.8-4)/34,0,.67)
}
export function advance(c,input,options,lapCompleted,pulse){
  if(c.service)return
  if(c.release){
    if(input.gas<=.05){if(c.timed)c.elapsed+=step;return}
    c.release=false
  }
  const i=Math.floor(c.s),v=c.speed,off=!c.pit&&!c.merging&&Math.abs(c.x)>7.23
  const gravel=off&&runoff(i)
  c.grip=c.tyre.grip*(1-Math.min(.18,Math.max(0,c.lap-c.fitted)*c.tyre.wear))*(off?(gravel?.48:.64):1)
  if(!c.inbound)steering(c,input,options.precision,v,pulse)
  if(!input.gas&&!c.timed&&!v)return
  const stopping=c.inbound?Math.min(pitSpeed,Math.sqrt(16*Math.max(0,pitStart-c.s))):Infinity
  const auto=c.inbound?clamp((v-stopping+1)*.18,0,1):options.autoBrake||c.pit||c.requested&&i>6300&&i<pitEntry?assistedBrake(c,i,v):0
  c.brake=approach(c.brake,Math.max(input.brake,auto),input.brake>.1?.067:.205)
  c.braking=c.brake>.045
  c.gas=approach(c.gas,input.gas*(1-clamp(c.brake*5,0,1)),.08)
  c.eligible=!c.pit&&inZone(c.s)&&!c.braking&&!input.brake&&input.gas>.05&&v>8&&!off
  if(!c.eligible||input.gas<.06)c.drs=false
  const surfaceDrag=off?(gravel?8:3.7)*Math.min(1,v/10)+v*.125:0
  const drag=(c.drs?.000775:.000974)*v*v*c.tyre.drag+.39+surfaceDrag+Math.abs(c.slip)*.105
  const force=Math.min(11.4*c.grip+.073*v,722/Math.max(25,v))
  const thrust=force*c.gas*(c.shift>.044?.42:1)
  const braking=(input.brake?29+v*.192:32+v*.09)*c.brake*c.grip
  c.accel=approach(c.accel,thrust-braking-drag-hill[i]*9.81,.046)
  c.speed=clamp(c.speed+c.accel*step,0,c.limiter?pitSpeed:97.2)
  c.impact=Math.max(0,c.impact-step)
  c.rough=!c.pit&&(off||Math.abs(c.x)>6.13&&Math.abs(steeringCurve[i])>.0023)
  c.shift=Math.max(0,c.shift-step)
  if(!c.shift){
    if(c.gear<8&&v>ratios[c.gear]*.976){c.gear++;c.shift=.073;pulse(.24,22)}
    else if(c.gear>1&&v<ratios[c.gear-1]*.865){c.gear--;c.shift=.095}
  }
  const target=3850+v/ratios[c.gear]*8500+c.gas*490+(c.shift>.039?-780:0)
  c.rpm=approach(c.rpm,target,.036)
  const prev=c.s
  const k=angleDelta(heading(c.s+.5)-heading(c.s-.5))
  c.s=wrap(c.s+v*Math.max(0,Math.cos(c.yaw))*step/Math.max(.28,1-k*c.x))
  if(!c.pit)c.yaw-=angleDelta(heading(c.s)-heading(prev))
  if(c.merging&&(c.x<=6.5||c.s>=370))c.merging=false
  if(c.requested&&prev<pitEntry&&c.s>=pitEntry){
    Object.assign(c,{requested:false,pit:true,inbound:true,origin:c.x,pitOffset:0,yaw:0,slip:0,turnRate:0,drs:false,eligible:false,steer:0})
  }
  if(c.inbound){
    c.limiter=c.s>=6730;c.x=inboundX(c.s,c.origin)
    if(c.limiter)c.speed=Math.min(c.speed,pitSpeed)
    if(c.s>=pitStart-.08){
      Object.assign(c,{s:pitStart,x:pitX(pitStart),service:true,speed:0,accel:0,gas:0,brake:0,braking:false,gear:1})
    }
  }else if(c.pit){
    c.x=pitX(c.s)+c.pitOffset
    if(c.s>=82&&c.s<420){c.limiter=false;c.pit=false;c.merging=true}
  }
  if(c.timed)c.elapsed+=step
  if(prev<timingLine&&c.s>=timingLine){
    if(c.timed){lapCompleted(c.elapsed);c.lap++;c.limit=brakingProfile(c.grip)}
    c.timed=true;c.elapsed=0
  }
}
