import {rearSignals,updateRear} from './rear-signals.js'
import {waterLift,surfaceGrip} from './wet-grip.js'
import {snowGrip} from './snow-field.js'
import {monaco} from './circuit.js'
import {onDeck,inGallery,apronEnd,barrierX,tracksideX,wrap,clamp,length,steeringCurve,hill,runoff,inZone,timingLine,inPitBox,pitOuter,pitEntry,pitWall,pitWallEnd,grid,heading,angleDelta,WIDEN,roadHalf,trackLimit} from './track.js'
import {tyres} from './tyres.js'
import {regulatedDistance} from './race-control.js'
import {freshHeat,updateHeat} from './tyre-heat.js'
import {speedPlan,lateralGrip} from './trajectory.js'
import {applyDamage,limping,newCondition,updateCondition,limpSpeed} from './damage.js'
import pitRules from './pit-rules.json' with {type:'json'}
import {pitStart,pitWallStart,pitCentre,pitLimitKmh,targetHalf} from './track.js'
import {startSlide,slideStep} from './impact-motion.js'
import {launch,flightStep} from './flight.js'
import {freshGround,groundForces} from './ground-contact.js'
import {freshDiscs,heatDiscs} from './brakes.js'

export const step=.002
// Common short overtaking pack. No regeneration between stops.
export const capacity=3_000_000
const mass=800
export const delivery=350_000
export const speedLimit=(drs,assist=false)=>((drs?365:350)+(assist?7:0))/3.6
export const driveForce=(v,grip,drs)=>Math.min(12*grip+.081*v,2000/Math.max(25,v))+(drs?9.5*clamp((v-20)/22,0,1):0)
export const energyPercent=c=>c.energy>0?Math.max(1,Math.round(100*c.energy/capacity)):0
export const boostAvailable=c=>c.energy>0&&!c.control&&c.gear>0&&!c.pit&&!c.service&&!limping(c.condition)
export function toggleBoost(c){if(c.boost||boostAvailable(c))c.boost=!c.boost}

// Shared by the player's 2 ms powertrain and the 10 ms local race field.
export function motorAssist(c,v,grip,fraction,dt){
  const shaftSpeed=Math.max(4,v)
  c.ersPower=Math.min(c.energy/dt,fraction*Math.min(delivery,6.5*grip*mass*shaftSpeed))
  c.energy=Math.max(0,c.energy-c.ersPower*dt)
  if(c.energy<.001)c.energy=0
  return .92*c.ersPower/(mass*shaftSpeed)
}
export const pitSpeed=pitLimitKmh/3.6
const reverseSpeed=11.2
const ratios=[0,31.5,43,54,65.5,75,85,92,101]
const approach=(value,target,time)=>value+(target-value)*step/time
const plan=speedPlan(1)
export function rivalImpact(c,hit){
  if(!c||c.service||!Number.isFinite(hit?.dv)||!Number.isFinite(hit.dx)||!Number.isFinite(hit.force))return
  const force=clamp(hit.force,0,1)
  const side=Math.sign(Number(hit.side)||0),along=clamp(Number(hit.along)||0,-1,1)
  applyDamage(c,clamp(Number(hit.normal)||0,0,100),side,along)
  const severe=startSlide(c.condition,hit,c.speed,c.wet)
  if(hit.wheel&&along>-.3)launch(c,c.speed,hit.normal,side,along,hit.ramp?'ramp':'hook')
  c.condition.spinRate=clamp(c.condition.spinRate+(Number(hit.spin)||0)*(1-.92*severe),-2.3,2.3)
  if(severe>.12){c.drs=false;c.eligible=false}
  if(hit.dv>.1&&c.release)c.release=false
  const sign=c.speed<0?-1:1
  c.speed=sign*clamp(sign*(c.speed+clamp(hit.dv,-104,26)),0,c.limiter?Math.max(Math.abs(c.speed),pitSpeed):Math.abs(c.speed)+6)
  c.push=clamp(c.push+hit.dx,-.8,.8)
  c.rebound=clamp(c.rebound+c.push*.07,-.16,.16)
  c.hit=force;c.spark=force;c.wall=1;c.impact=Math.max(c.impact,.24*force)
}
export function newCar(durability=true){
  const c={rear:rearSignals(),...grid,speed:0,yaw:0,steer:0,wheelAngle:0,spin:0,frontSpin:0,turnRate:0,gear:1,rpm:3800,lap:1,elapsed:0,
    durability,ground:freshGround(),pull:0,discs:freshDiscs(),condition:newCondition(),heat:freshHeat(tyres[1]),savedParts:null,box:pitStart,push:0,grip:1,limit:plan,service:false,boxServed:false,pendingTyre:null,fitted:1,release:true,launch:true,
    shift:0,impact:0,rebound:0,braking:false,gas:0,rough:false,kerb:false,tyre:tyres[1],accel:0,brake:0,manualBrake:0,lockSmoke:0,axis:0,slip:0,
    pit:false,limiter:false,timed:false,drs:false,eligible:false,energy:capacity,boost:false,ersPower:0,load:0,skid:0,reverseHold:0,progress:0,
    springs:new Float64Array(4),rates:new Float64Array(4),contactLoad:1,slipAngle:0,wet:0,rain:0,wheelSlip:0,raining:false,gripScale:1,heave:0,heaveRate:0,pitch:0,bodyRoll:0}
  return c
}
// Lock at the weather change, before the first drops have faded in. Keep
// the lock during the outgoing rain, but don't wait for the whole track to dry.
export function updateSurface(c,env){
  c.wet=env.wet;c.rain=env.rain??0
  c.sun=(env.day??1)*(1-(env.cloud??.2))
  c.weather=env;c.snowRate=env.snowRate||0;c.snowCover=env.snowCover||0
  c.raining=env.weather==='light'||env.weather==='rain'||env.weather==='storm'||env.rain>.02||env.weather?.startsWith('snow')||c.snowRate>.01||c.snowCover>.08||env.iceRisk>.045||env.slush>.16
  if(c.raining){c.drs=false;c.eligible=false}
}
export function toggleDRS(c){if(!c.raining&&c.eligible)c.drs=!c.drs}
export function changeTyres(c,tyre){
  if(c.service||!tyres.includes(tyre))return false
  // Once timing starts, even reversing across the line cannot unlock a free swap.
  if(c.timed)c.pendingTyre=tyre===c.tyre?null:tyre
  else if(tyre!==c.tyre){c.tyre=tyre;c.fitted=c.lap;c.heat=freshHeat(tyre);c.ground.dirt=0}
  return true
}
export function fitTyres(c,tyre,seconds){
  if(!c.service||!c.pit||!inPitBox(c.s,c.x,c.box)||!tyres.includes(tyre))return
  tyre=c.pendingTyre??tyre
  c.pendingTyre=null
  c.energy=capacity;c.ersPower=0;c.boost=false;c.drs=false;c.eligible=false
  c.air=null;c.airLock=c.land=0
  c.service=false;c.boxServed=true;c.tyre=tyre;c.fitted=c.lap+1;c.savedParts=null;c.wheelSlip=0
  c.heat=freshHeat(tyre);c.ground=freshGround();c.pull=0
  Object.assign(c,{condition:newCondition(),release:true,shift:0,impact:0,rebound:0,push:0,axis:0,slip:0,slipAngle:0,turnRate:0,steer:0,wheelAngle:0,load:0,skid:0,rpm:3800,heave:0,pitch:0,bodyRoll:0,contactLoad:1,hit:0,spark:0,grip:1,gripScale:1})
  c.springs.fill(0);c.rates.fill(0)
  c.wallCooldown=c.manualBrake=c.lockSmoke=c.heaveRate=0
  if(c.timed)c.elapsed+=seconds
}

function steering(c,input,options,v,pulse){
  // Progressive digital input and fast release; the reference line is visual only.
  const direction=clamp(input.steer,-1,1)
  const sensitivity=clamp(options.sensitivity??1,.5,2)
  const baseRise=options.precision?.102+.00123*v:.067+.0006*v
  const rise=baseRise/(.62+.38*sensitivity)
  const release=.032+.00035*v
  c.axis=approach(c.axis,direction,Math.abs(direction)<.02?release:rise)
  const manual=options.precision?c.axis*(.55+.45*Math.abs(c.axis)):c.axis
  const lock=monaco?.51:.4
  const range=clamp(lock/(1+v*v*.00095),.045,lock)
  c.steer=approach(c.steer,manual,.027)
  const d=c.condition
  c.wheelAngle=c.steer*range*(1-.24*(1-d.front))+.014*d.pull*Math.min(1,v/18)
  // Downforce increases cornering grip. Braking and steering draw from the
  // same contact patch, so a locked front end will wash wide under braking.
  const combined=Math.sqrt(Math.max(.17,1-.57*c.brake*c.brake-.21*c.lockSmoke-.19*c.wheelSlip))
  const lateral=lateralGrip(v,c.grip*c.contactLoad)*(c.drs?.965:1)*(c.kerb?.965:1)*combined
  const flying=c.air&&!c.air.settling
  if(!flying)slideStep(d,step,Math.max(c.wet,c.powder||0,c.ice||0),c.steer)
  const requested=Math.tan(c.wheelAngle)*c.speed/3.58*(1-.82*(d.slide||0))
  // Progressive saturation around the limit keeps countersteer responsive.
  const ceiling=lateral/Math.max(6,v),demand=Math.abs(requested)/ceiling
  const rate=demand<.78?requested:Math.sign(requested)*ceiling*(.78+.22*Math.tanh((demand-.78)/.22))
  c.turnRate=flying?0:approach(c.turnRate,rate,.034+.02*(1-c.grip))
  c.load=approach(c.load,c.turnRate*c.speed/Math.max(1,lateral),.07)
  c.skid=approach(c.skid,clamp(Math.abs(requested)*v/lateral-.87,0,1),.065)
  // Uneven drag turns the car toward the wheels in the grass or gravel.
  c.pull=approach(c.pull,c.ground.pull*.03*Math.min(1,v/12)*Math.sign(c.speed),.05)
  const kick=clamp(c.rebound/.132,-2.6,2.6)*step
  if(!flying)c.yaw+=(c.turnRate+d.spinRate+c.pull)*step+kick
  c.rebound-=kick
  d.spinRate=approach(d.spinRate,0,.19+.12*(1-d.rear))
  const rearSlip=clamp(c.turnRate*((.055+.035*c.brake+.17*(1-d.rear))*c.skid+.12*c.wheelSlip),-.21,.21)
  if(!flying)c.slipAngle=approach(c.slipAngle,rearSlip,.028+.045*c.wet)
  c.slip=c.speed*Math.sin(c.yaw-c.slipAngle)+(d.drift||0)
  const push=c.push*step/.055
  c.push-=push;c.x+=c.slip*step+push
  const divided=pitWall(c.s)
  const left=divided&&c.pit?9.65+WIDEN:tracksideX(c.s,-barrierX)+1.35
  const right=divided&&!c.pit?7.1+WIDEN:c.s>=pitEntry||c.s<apronEnd?tracksideX(c.s,pitOuter(c.s))-1.14:tracksideX(c.s,barrierX)-1.35
  if(c.x<left||c.x>right){
    const side=c.x<left?-1:1
    if(!(c.wallCooldown>0)){
      const travelSide=c.gear<0?-side:side
      const impact=clamp(Math.abs(c.slip)/12+.12,.18,1)
      pulse(impact,Math.round(48+impact*90))
      const normal=Math.abs(c.slip),tangent=c.speed*Math.max(0,Math.cos(c.yaw))
      c.wall=divided||monaco?0:runoff(c.s)?2:1
      if(!divided)launch(c,c.speed,normal,side,1,c.wall===2?'tyre':'wall')
      applyDamage(c,normal*(c.wall===2?.71:1),side,travelSide*c.yaw>.07?(c.speed<0?-1:1):.28,true)
      c.push=-side*Math.min(.56,normal*.022)
      d.spinRate*=.25
      if(normal>8&&c.wall===2){
        startSlide(d,{wheel:true,normal,side,along:1,dx:-side*.3,spin:-travelSide},c.speed,c.wet)
      }else d.drift=-side*Math.min(4,normal*.16)
      const result=c.contacts?.resolve(normal,tangent,c.wall)??tangent
      c.speed=Math.sign(tangent)*Math.min(Math.abs(tangent),Math.abs(result))
      c.hit=impact;c.spark=c.wall===2||v<10?0:impact
      c.wallCooldown=.4;c.impact=.45;c.rebound=-travelSide*(Math.max(0,travelSide*c.yaw)+.025+.095*impact);c.turnRate=0
      if(c.air&&!c.air.settling){
        // Reflect the velocity off the wall immediately, keeping the body
        // heading continuous while it rotates independently in the air.
        d.rotation=(d.rotation||0)+c.yaw;c.yaw=c.rebound=c.slipAngle=0
        d.drift=-side*Math.min(8,normal*.18)
        d.omega=clamp((d.omega||0)-side*impact*2.2,-9,9)
      }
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
  if(stopped&&input.brake>.24&&input.gas<.05&&c.gear>0){
    c.reverseHold+=step
    if(c.reverseHold>=.45){
      Object.assign(c,{gear:-1,release:false,gas:0,brake:0,accel:0,shift:0,speed:0,reverseHold:0})
    }
  }else c.reverseHold=0
}

// Brake on a distance curve once the driver has actually chosen the lane.
// A late entry may still be above the limiter at the stripe. Keep applying
// the brakes instead of deleting the remaining kinetic energy in one tick.
function pitBrake(c,v,reverse){
  const room=c.s>=pitEntry?Math.max(0,pitWallStart-c.s-5):0
  let target=reverse?reverseSpeed:Math.sqrt(pitSpeed**2+2*pitRules.entryDeceleration*room)
  const gap=(c.box-c.s)*(reverse?-1:1)
  if(!c.boxServed&&gap>0&&gap<42&&Math.abs(c.x-pitCentre)<1.65){
    target=Math.min(target,Math.sqrt(pitRules.alignmentSpeed**2+2*pitRules.stallDeceleration*Math.max(0,gap-targetHalf-2)))
  }
  return clamp((v-target+1.2)/3.2,0,1)
}

function assistedBrake(c,i,v){
  // Anticipate a falling speed target rather than reacting after turn-in.
  const lead=Math.max(3,Math.round(v*(.25+.21*(1-c.gripScale)))),target=c.limit[wrap(i+lead)]*c.gripScale
  if(v<target-8)return 0
  const decel=clamp((c.limit[i]*c.gripScale-target)*v/lead,0,24)
  return clamp((decel*.8+(v-target+.5)*2.9)/(38*c.grip),0,.9)
}

// Integrate the sprung mass at the fixed physics step. The wheels themselves
// follow the road; kerbs excite the chassis, not the whole camera rig.
function suspension(c,v){
  const springs=c.springs,rates=c.rates
  const vertical=.018*Math.min(1,v*v/9000),travel=Math.min(1,v/13)
  const pitch=clamp(c.accel*.00048,-.014,.008),roll=clamp(c.load,-1,1)*.021
  let loss=0
  for(let i=0;i<4;i++){
    const front=i<2,side=i%2?1:-1
    const station=c.s+(front?1.54:-1.58)
    const shoulder=Math.abs(c.x+side*.84)
    let road=0
    if(c.kerb&&shoulder>roadHalf)road=.012*(1+Math.sin(station*Math.PI))
    const {paved,grass,stones}=c.ground
    road+=paved[i]*.003*Math.sin(station*1.73+side)+grass[i]*.016*Math.sin(station*1.73+side)
    // Slow wheels dig in; a fast car planes over the top of the bed.
    const sunk=stones[i]*(.022+.03*(1-Math.min(1,Math.abs(c.speed)/22)))
    if(stones[i])road+=stones[i]*.009*Math.sin(station*2.3+side)
    const d=c.condition,drop=d.broken&(1<<i)?.115:d.flat&(1<<i)?.069:(1-d.mounts[i])*.03
    const target=travel*road-sunk-drop-vertical*(c.drs&&!front?.78:1)+(front?1.56:-1.56)*pitch-side*.84*roll
    const displacement=target-springs[i]
    rates[i]+=(displacement*1440-rates[i]*48)*step
    springs[i]+=rates[i]*step
    loss+=Math.min(.035,Math.abs(displacement)*1.5)
  }
  c.contactLoad=1-loss
  c.heave=(springs[0]+springs[1]+springs[2]+springs[3])*.25
  c.heaveRate=(rates[0]+rates[1]+rates[2]+rates[3])*.25
  c.pitch=clamp((springs[0]+springs[1]-springs[2]-springs[3])/6.24,-.016,.012)
  c.bodyRoll=clamp((springs[0]+springs[2]-springs[1]-springs[3])/3.36,-.029,.029)
}

export function powertrain(c,input,i,v,off,pulse,autoBrake){
  const reverse=c.gear<0,direction=reverse?-1:1
  const throttle=reverse?input.brake:input.gas,brake=reverse?input.gas:input.brake
  // A fast rise in pedal pressure briefly locks the fronts. Assisted corner
  // braking and smoothly fed-in pedal pressure don't trigger this puff.
  const spike=clamp((brake-c.manualBrake-.24)*2,0,1)*clamp((brake-.57)/.36,0,1)
  const smoke=reverse||off||c.pit||c.raining?0:spike*clamp((v-12)/17,0,1)*Math.max(0,1-3*c.wet)
  c.manualBrake=approach(c.manualBrake,brake,brake>c.manualBrake?.017:.04)
  c.lockSmoke=Math.max(smoke,c.lockSmoke-.0085)
  const rule=!reverse&&!c.pit?c.control:null
  const auto=c.pit?pitBrake(c,v,reverse):Math.max(autoBrake&&!reverse&&!off?assistedBrake(c,i,v):0,rule?clamp((v-rule.cap+.3)/5,0,1):0)
  c.brake=approach(c.brake,Math.max(brake,auto),brake>.1?.062:.129)
  c.braking=c.brake>.045
  c.gas=approach(c.gas,throttle*(1-clamp(c.brake*5,0,1)),.076)
  const d=c.condition,limp=limping(d)
  c.eligible=!rule&&!limp&&!d.slide&&d.rear>=.48&&!c.raining&&!reverse&&!c.pit&&inZone(c.s)&&!c.braking&&!brake&&throttle>.05&&v>8&&!off
  if(!c.eligible)c.drs=false
  const engineBrake=(1-c.gas)*(reverse?3.35:Math.min(1.35,v*.044))
  const drag=(c.drs?.000875:.001025)*v*v*.995+.43+c.ground.drag+engineBrake+Math.abs(c.slip)*.073+c.skid*1.28
  const force=reverse?5.7:driveForce(v,c.grip,c.drs)
  // A wreck keeps enough drive to back off a barrier and reach its own stall.
  // Bleed off excess speed instead of snapping the car to the limp limit.
  const thrust=limp?(reverse?4.5:5.4)*c.gas:force*c.gas*(c.shift>.043?.32:1)*(.49+.51*d.body)
  const lateralUse=Math.min(1,c.load*c.load)
  const braking=(brake?29+v*.192:32+v*.09)*c.brake*c.grip*c.contactLoad*Math.sqrt(1-.36*lateralUse)*(1-.135*c.lockSmoke)
  const damageDrag=limp?Math.min(2.7,d.drag)*Math.min(1,v/24)+clamp((v-limpSpeed)*4,0,16):d.drag*Math.min(1,v/24)
  const slide=Math.max(d.slide||0,.47*(d.aqua||0))
  // The switch is latched. Only torque is interrupted by braking or a lockout.
  const deploy=c.boost&&boostAvailable(c)&&throttle>.05&&!brake&&!off&&!slide
  // Taper at the edge of the corner assist instead of repeatedly cutting torque.
  const brakeMargin=clamp(1-Math.max(auto,c.brake)/.045,0,1)
  const cap=reverse?reverseSpeed:c.limiter?pitSpeed:rule?rule.cap:speedLimit(c.drs,deploy)
  // Coast down from boost or DRS without an instantaneous speed cut.
  const maxSpeed=limp?Math.max(v,limpSpeed):reverse?cap:Math.max(v,cap)
  c.ersPower=0
  let assist=0
  if(deploy&&brakeMargin>0&&v<=cap){
    assist=motorAssist(c,v,c.grip,c.gas*brakeMargin*clamp((cap-v)/1.5,.5,1),step)
  }
  // The rear axle cannot put full motor torque down while already carrying
  // a lateral load. Pitch transfers weight back and kerb travel unloads it.
  const torque=thrust*(1-slide)+assist
  const axle=(14.8+.0038*v*v)*c.grip*c.contactLoad*(1+clamp(c.pitch*9,-.09,.065))
  const balance=c.heat.rear/(.55*c.heat.front+.45*c.heat.rear)
  const available=axle*balance*Math.sqrt(1-(.57+.18*c.wet)*lateralUse)
  const driven=reverse||limp?torque:Math.min(torque,available)
  const slip=clamp((torque-driven)/Math.max(1,torque),0,1)
  c.wheelSlip=approach(c.wheelSlip,slip,slip>c.wheelSlip?.046:.105+.08*c.wet)
  const overrun=!limp&&!reverse&&!c.limiter&&v>cap?Math.max(0,driven-drag)+Math.min(5,(v-cap)*3):0
  c.accel=approach(c.accel,direction*(driven-overrun-braking-drag-damageDrag-slide*Math.min(16,v*2))-hill[i]*9.81,.042)
  c.speed=direction*clamp(v+direction*c.accel*step,0,maxSpeed)
  if(rule)c.speed=Math.min(c.speed,Math.max(rule.cap,v-19*step))
  heatDiscs(c,v,step,braking,c.weather?.airTemp)
  if(!limp&&Math.abs(c.speed)>=cap&&direction*c.accel>0)c.accel=0
  if(!throttle&&Math.abs(c.speed)<(c.ground.loose?.01:.07)){c.speed=0;c.accel=0}
  c.shift=Math.max(0,c.shift-step)
  if(!reverse&&!c.shift){
    if(c.gear<8&&v>ratios[c.gear]*.976){c.gear++;c.shift=.081;pulse(.42,22)}
    else if(c.gear>1&&v<ratios[c.gear-1]*.865){c.gear--;c.shift=.102;pulse(.32,17)}
  }
  const kick=c.shift>.048?(c.braking?540:-860):0
  const target=3820+v/(reverse?21:ratios[c.gear])*8500+c.gas*490+kick
  c.rpm=approach(c.rpm,target,.034)
  updateRear(c.rear,step,c.pit||limp||reverse?0:v,c.gas>.86&&c.rpm>9500,
    c.gas>.55&&(throttle<.25||brake>.4||auto>.12),c.ersPower/delivery,-c.accel,c.raining)
  c.spin=(c.spin-c.speed*step/.364*(1+.55*c.wheelSlip))%(Math.PI*2)
  c.frontSpin=(c.frontSpin-c.speed*step/.364*(1-clamp(c.lockSmoke*1.65,0,1)))%(Math.PI*2)
}

function pitLane(c){
  // Track coordinates are shared with the painted lane and divider. No steering,
  // heading changes or snapping to a pit path are applied here.
  c.pit=(c.s>=pitEntry||c.s<pitWallEnd)&&c.x>=9.65+WIDEN
  c.limiter=c.pit&&pitWall(c.s)
  if(c.pit){c.boost=false;c.drs=false;c.eligible=false;c.ersPower=0;c.rear.flame=0}
  // Don't offer a second repair for nudging across the small target after release.
  if(!c.pit||Math.abs(c.s-c.box)>4)c.boxServed=false
  if(!c.pit||c.air||!inPitBox(c.s,c.x,c.box))return
  if(!c.boxServed){
    Object.assign(c,{service:true,speed:0,accel:0,gas:0,brake:0,braking:false,gear:1,reverseHold:0})
  }
}

export function advance(c,input,options,lapCompleted,pulse){
  if(c.service)return
  if(c.control?.hoist!=null){c.speed=c.gas=c.accel=0;c.drs=c.eligible=false;if(c.timed)c.elapsed+=step;return}
  if(c.wallCooldown>0)c.wallCooldown-=step
  if(!c.air)selectDirection(c,input)
  const i=Math.floor(c.s),v=Math.abs(c.speed)
  if(c.weather?.field)c.wet=c.weather.field.film(c.s,c.x,c.weather.wet)
  const apron=!pitWall(c.s)&&(c.s>=pitEntry||c.s<apronEnd)&&c.x>=roadHalf
  const off=!c.pit&&!apron&&Math.abs(c.x)>trackLimit&&!onDeck(i)
  const entering=!c.gravel&&off&&runoff(i)
  c.gravel=off&&runoff(i)
  const d=c.condition
  if(entering&&d.slide>.48&&(d.broken&15||Math.abs(d.omega)>5)){
    const cross=v*Math.sin((d.rotation||0)+c.slipAngle)-(d.drift||0)*Math.cos(c.yaw+(d.rotation||0))
    launch(c,c.speed,Math.abs(cross)*.82,Math.sign(cross),-.5,'gravel')
  }
  flightStep(c,step,v,d)
  if(c.land){
    const shock=c.land;c.land=0
    c.hit=shock;c.wall=0;c.spark=shock;c.impact=.42*shock
    c.speed*=1-.16*shock;d.drift=(d.drift||0)*.42
    for(let j=0;j<4;j++)c.rates[j]-=shock*2
    if(shock>.4){applyDamage(c,shock*13,c.air.side,c.air.along);pulse(shock,95)}
  }
  const winter=snowGrip(c,c.weather,c.tyre.code)
  const thermal=updateHeat(c,c.tyre,v,step)
  if(!c.air||c.air.settling)updateCondition(c,v,step,off)
  const lift=waterLift(c.condition,c.s,c.x,c.pit||off||c.gear<0?0:v,c.rain,c.wet,c.tyre.code,c.load,step)
  const patch=surfaceGrip(c.tyre.code,c.s,c.x,v,c.wet)*winter*thermal*(1-c.condition.gripLoss)*(1-.55*lift)
  c.gripScale=Math.sqrt(patch)
  c.grip=patch*groundForces(c,v,step).grip
  steering(c,input,options,v,pulse)
  if(c.release){heatDiscs(c,0,step,0,c.weather?.airTemp);if(c.timed)c.elapsed+=step;return}
  if(c.air&&!c.air.settling){
    heatDiscs(c,v,step,0,c.weather?.airTemp)
    c.accel=-.0011*c.speed*c.speed;c.speed=Math.max(0,c.speed+c.accel*step)
    c.brake=c.gas=c.lockSmoke=0;c.braking=false
    c.spin-=c.speed*step/.364;c.frontSpin-=c.speed*step/.364
  }else powertrain(c,input,i,Math.abs(c.speed),off,pulse,options.autoBrake!==false)
  c.impact=Math.max(0,c.impact-step)
  c.kerb=!c.pit&&!apron&&Math.abs(c.x)>roadHalf-.04&&!off&&!onDeck(i)&&!inGallery(i)&&Math.abs(steeringCurve[i])>.00165
  c.rough=off||c.kerb
  suspension(c,v)
  const prev=c.s,k=angleDelta(heading(c.s+.5)-heading(c.s-.5))
  const ds=regulatedDistance(c,c.speed*Math.max(0,Math.cos(c.yaw-c.slipAngle))*step/Math.max(.28,1-k*c.x),step)
  c.s=wrap(c.s+ds);c.progress+=ds
  if(c.launch&&c.progress>135)c.launch=false
  c.yaw=angleDelta(c.yaw-angleDelta(heading(c.s)-heading(prev)))
  pitLane(c)
  if(c.timed)c.elapsed+=step
  // Net progress guards both the track wrap and a reverse/forward recrossing.
  if(ds>0&&prev<timingLine&&c.s>=timingLine&&(!c.timed||c.progress>length-1)){
    if(c.timed){lapCompleted(c.elapsed);c.lap++}
    c.timed=true;c.elapsed=0;c.progress=c.s-timingLine
  }
}

// Recover only an immobilised wreck after the crane has lifted it clear.
// The unfinished lap is forfeited and the ordinary damage service is owed.
export function towToBox(c){
  c.repairBudget=Math.max(.01,c.control?.budget??0)
  c.s=c.box;c.x=pitCentre;c.pit=c.limiter=c.service=true;c.boxServed=false
  c.air=null;c.speed=c.yaw=c.accel=c.gas=c.steer=c.slip=c.slipAngle=c.turnRate=0
  c.drs=c.eligible=c.boost=c.timed=c.launch=false;c.control=null
  c.progress=c.elapsed=0;c.condition.rotation=0;c.recovery=(c.recovery||0)+1
}
