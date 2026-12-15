import {wrap,clamp,steeringCurve,hill,runoff,brakingProfile,inZone,timingLine,pitStart,pitX,pitOuter,pitEntry,inboundX,exitDistance,exitPath} from './track.js'
import {tyres} from './tyres.js'

export const step=.002
const ratios=[0,31.5,43,54,65.5,75,84,91,99]
export function newCar(tyre=tyres[0]){
  return {...exitPath(0),exit:0,speed:0,yaw:0,steer:0,gear:1,rpm:3800,lap:1,elapsed:0,
    requested:false,inbound:false,service:false,fitted:1,launch:true,
    shift:0,impact:0,braking:false,gas:0,rough:false,lock:false,tyre,accel:0,brake:0,axis:0,slip:0,
    pit:true,pitOffset:0,limiter:true,timed:false,drs:false,eligible:false,limit:brakingProfile(tyre.grip),grip:tyre.grip}
}
export function toggleDRS(c){if(c.eligible)c.drs=!c.drs}
export function requestPit(c){if(!c.pit)c.requested=!c.requested}
export function fitTyres(c,tyre,seconds){
  c.service=false;c.inbound=false;c.tyre=tyre;c.fitted=c.lap+1
  Object.assign(c,{release:true,shift:0,impact:0,axis:0,slip:0,yaw:0,steer:0,rpm:3800})
  c.limit=brakingProfile(tyre.grip);c.grip=tyre.grip;c.elapsed+=seconds
}
function approach(value,target,time){return value+(target-value)*step/time}
function steering(c,input,assist,i,v,pulse){
  const k=steeringCurve[i]
  // Separate input damping, wheel lock and tyre response. No centre-line spring.
  const direction=clamp(input.steer,-1,1)
  const rise=.076+.00065*v
  c.axis=approach(c.axis,direction,Math.abs(direction)<.02?.105:rise)
  if(!c.lock&&Math.abs(c.axis)>.957){c.lock=true;pulse(.9,75)}
  if(Math.abs(c.axis)<.8)c.lock=false
  const steeringRange=clamp(.40/(1+v*v*.00095),.045,.40)
  const trim=assist?Math.atan(k*3.58):0
  c.steer=approach(c.steer,clamp(trim*2.45+c.axis,-1,1),.06)
  if(v<.15)return
  if(c.pit){
    c.slip=approach(c.slip,c.axis*Math.min(3,v*.15),.17)
    const lane=c.launch?12:pitX(c.s)
    const left=c.limiter?Math.max(-2.2,9.65-lane):-1.15
    c.pitOffset=clamp(c.pitOffset+c.slip*step,left,Math.min(1.55,pitOuter(c.s)-lane-1.25))
    c.yaw=approach(c.yaw,Math.atan2(c.slip,v),.12)
    return
  }
  if(assist){
    // Curvature feed-forward follows the current lane. When the wheel straightens, hold the new offset.
    const lateralMax=Math.min(v*.27,7.9)*Math.sqrt(c.grip)
    const demand=c.axis*lateralMax
    c.slip=approach(c.slip,demand,.105+v*.0006)
    c.yaw=approach(c.yaw,Math.atan2(c.slip,v),.08)
  }else{
    const maxRate=(20+v*v*.0049)*c.grip/Math.max(6,v)
    const rate=clamp(Math.tan(c.axis*steeringRange)*v/3.58,-maxRate,maxRate)
    c.yaw=clamp(c.yaw+(rate-v*k)*step,-.72,.72)
    c.slip=approach(c.slip,v*Math.sin(c.yaw),.1)
  }
  c.x+=c.slip*step
  const edge=c.x>0&&(c.s>=6707||c.s<365)?7.1:12.15
  if(Math.abs(c.x)>edge){
    if(c.impact<=0){pulse(1,130);c.speed*=.72;c.impact=.45}
    const side=Math.sign(c.x);c.yaw=-side*.06;c.slip=-side*2;c.x=side*(edge-.01)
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
  const i=Math.floor(c.s),v=c.speed,off=!c.pit&&Math.abs(c.x)>7.23
  const gravel=off&&runoff(i)
  c.grip=c.tyre.grip*(1-Math.min(.18,Math.max(0,c.lap-c.fitted)*c.tyre.wear))*(off?(gravel?.48:.64):1)
  if(c.exit<exitDistance)c.steer=approach(c.steer,c.exit>6?.89:0,.12)
  else if(!c.inbound)steering(c,input,options.assist,i,v,pulse)
  if(!input.gas&&!c.timed&&!v)return
  const stopping=c.inbound?Math.min(80/3.6,Math.sqrt(16*Math.max(0,pitStart-c.s))):Infinity
  const auto=c.inbound?clamp((v-stopping+1)*.18,0,1):options.autoBrake||c.pit||c.requested&&i>6300&&i<pitEntry?assistedBrake(c,i,v):0
  c.brake=approach(c.brake,Math.max(input.brake,auto),input.brake>.1?.067:.205)
  c.braking=c.brake>.045
  c.gas=approach(c.gas,input.gas*(1-clamp(c.brake*5,0,1)),.08)
  c.eligible=!c.pit&&inZone(c.s)&&!c.braking&&!input.brake&&input.gas>.05&&v>8&&!off
  if(!c.eligible||input.gas<.06)c.drs=false
  const drag=(c.drs?.000775:.000974)*v*v*c.tyre.drag+.39+(off?(gravel?8:3.7)+v*.125:0)+Math.abs(c.slip)*.105
  const force=Math.min(11.4*c.grip+.073*v,722/Math.max(25,v))
  const thrust=force*c.gas*(c.shift>.044?.42:1)
  const braking=(input.brake?29+v*.192:32+v*.09)*c.brake*c.grip
  c.accel=approach(c.accel,thrust-braking-drag-hill[i]*9.81,.046)
  c.speed=clamp(c.speed+c.accel*step,0,c.exit<exitDistance?7:c.limiter?80/3.6:97.2)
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
  if(c.exit<exitDistance){
    c.exit+=v*step
    Object.assign(c,exitPath(c.exit))
    return
  }
  c.s=wrap(c.s+v*Math.cos(c.yaw)*step/Math.max(.64,1-steeringCurve[i]*c.x))
  if(c.requested&&prev<pitEntry&&c.s>=pitEntry){
    Object.assign(c,{requested:false,pit:true,inbound:true,origin:c.x,pitOffset:0,yaw:0,slip:0,drs:false,eligible:false,steer:0})
  }
  if(c.inbound){
    c.limiter=c.s>=6730;c.x=inboundX(c.s,c.origin)
    if(c.s>=pitStart-.08){
      Object.assign(c,{s:pitStart,x:pitX(pitStart),service:true,speed:0,accel:0,gas:0,brake:0,braking:false,gear:1})
    }
  }else if(c.pit){
    if(c.s>=pitStart+40||c.s<pitStart)c.launch=false
    c.x=(c.launch?12:pitX(c.s))+c.pitOffset
    if(c.s>=82&&c.s<420)c.limiter=false
    if(c.s>373&&c.s<420)c.pit=false
  }
  if(c.timed)c.elapsed+=step
  if(prev<timingLine&&c.s>=timingLine){
    if(c.timed){lapCompleted(c.elapsed);c.lap++;c.limit=brakingProfile(c.grip)}
    c.timed=true;c.elapsed=0
  }
}
