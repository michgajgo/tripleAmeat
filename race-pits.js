import {clamp,ease,length,wrap,apronEnd,pitEntry,pitWallStart,pitWallEnd,pitWall,teamBox,roadHalf,inPitBox,pitCentre} from './track.js'
import {servicePlan,serviceClock,newCondition,limping} from './damage.js'
import {capacity,pitSpeed} from './drive.js'
import {tyres} from './tyres.js'
import {freshHeat} from './tyre-heat.js'
import {updateRear} from './rear-signals.js'

const lane=12.55,bay=pitCentre
const gap=(s,from)=>wrap(s-from+length/2)-length/2
const boxes=Math.min(9,Math.floor((teamBox(0)-pitWallStart-26)/9))
export const serviceBox=slot=>teamBox(1+(slot%boxes))

// A driver's preferred stint length changes with the distance left.
// Keep the same plan between the grid preview and lights out.
function slick(r,remaining){
  const preference=(r.risk+.37*r.stops)%1
  const stint=remaining*(.78+.44*preference)
  if(stint>46000)return preference>.78?1:2
  if(stint>24000)return preference>.52?2:1
  return preference<.44?0:preference<.82?1:2
}
function rainTyre(weather){
  const snow=Math.max(weather.snowRate||0,weather.snowCover||0)
  const wet=weather.weather?.wet??weather.wet
  if(weather.rain>.78||wet>.79&&weather.rain>.5||snow>.72)return 4
  if(weather.rain>.34||wet>.46||snow>.32)return 3
  return 0
}
export function startingTyre(r,weather,goal){
  // Some drivers start on a short attacking stint even in long races.
  return rainTyre(weather)||slick(r,Math.min(goal,19500))
}

// Reconsider compounds on approach, not in response to one splash. Commit
// before the split so a late puncture doesn't cause a cut through the wall.
export function planStop(r,weather,remaining){
  const entry=pitEntry-r.s
  if(r.stop||entry<0||entry>340||remaining<length*.65||r.air)return
  const d=r.condition,wet=weather.weather?.wet??weather.wet
  const compound=rainTyre(weather)
  const mismatch=compound===4?r.tyre!==4:compound===3?r.tyre<3||r.tyre===4&&wet<.62:r.tyre>=3&&wet<.34
  const left=Math.min(...d.rubber),nextLap=tyres[r.tyre].wear*length*1.2
  const repair=d.flat||d.broken||d.body<.74||d.front<.59||d.rear<.56||Math.min(...d.mounts)<.56
  const discounted=r.control?.level>=3&&!repair&&left<.65&&remaining>length&&r.stops<Math.ceil(r.distance/(length*3))
  const worn=left<nextLap+.085+.09*r.risk+(discounted?.22:0)
  const empty=r.energy<=0
  // In a multi-lap sprint, split the first stint by compound. Never
  // schedule a second elective stop after an early weather or repair stop.
  const laps=r.raceLaps
  const window=Math.round(laps*((r.tyre===0?.35:r.tyre===1?.51:.67)+(r.risk-.5)*.14))
  const planned=!r.stops&&laps>=3&&r.tyre<3&&r.distance>=(window-.5)*length
  if(!repair&&!worn&&!mismatch&&!empty&&!planned)return
  let tyre=compound||slick(r,remaining)
  if(!compound&&tyre===r.tyre&&remaining<32000)tyre=tyre===0?1:remaining<16000?0:tyre===1?2:1
  r.stop={tyre,box:serviceBox(r.slot),reason:repair?'repair':mismatch?'weather':worn?'wear':empty?'battery':'strategy'}
  r.pass=r.coverUntil=0
}

function service(r,dt){
  const p=r.repair
  serviceClock(p,p.elapsed+dt)
  r.lift=.12*ease((p.phase-.13)/.13)*(1-ease((p.phase-.78)/.12))
  r.out=.44*ease((p.phase-.28)/.13)*(1-ease((p.phase-.58)/.13))
  if(p.elapsed<p.duration)return
  r.lastStop=p.duration;r.stops++;r.stop.done=true;r.tyre=r.stop.tyre
  r.heat=freshHeat(tyres[r.tyre])
  r.condition=newCondition();r.energy=capacity;r.damage=r.ersPower=r.lift=r.out=0
  r.gear=1;r.speed=r.accel=r.gas=r.brake=r.skid=r.wheelSlip=r.shift=0
  r.drift=r.slide=r.omega=r.rotation=r.aqua=0
  r.repair=null;r.service=false
}

// The pit lane is a continuous alternate ribbon. Use the same unwrapped
// distance as racing, including the timing stripe and the circuit seam.
export function pitDrive(r,field,dt,weather){
  if(!r.stop)return false
  if(!r.pit){
    if(r.s<pitEntry)return false
    if(r.s>=pitWallStart||r.air||r.x<roadHalf-4){r.stop=null;return false}
    r.pit=true;r.stop.startX=r.x;r.boost=r.drs=r.eligible=false;r.ersPower=0
  }
  const stop=r.stop,s=r.s,v=r.v,toBox=gap(stop.box,s)
  if(r.service){service(r,dt);updateRear(r.rear,dt,0,false,true,0,0,weather.raining);return true}
  const exit=s<apronEnd,divided=pitWall(s)
  const approach=ease((s-pitEntry)/(pitWallStart-pitEntry-3))
  let x=exit?lane:stop.startX+(lane-stop.startX)*approach
  const merge=exit&&s>=pitWallEnd
  if(merge)x+=(roadHalf-1.7-lane)*ease((s-pitWallEnd)/(apronEnd-pitWallEnd))
  x+=(bay-lane)*ease(1-Math.abs(toBox)/24)
  let room=stop.done?Infinity:Math.max(0,toBox),wait=false
  for(const other of field){
    if(other===r||other.retired)continue
    const ds=gap(other.s,s)
    if(merge&&!other.pit&&ds<6&&ds> -Math.max(9,(other.v-v)*1.25)&&other.x>roadHalf-4&&x>roadHalf+2)wait=true
    if(!other.pit||Math.abs(ds)>65)continue
    // A double stack waits behind its own box. Keep the through lane open
    // beside a stationary garage and yield to moving cars on release.
    if(!stop.done&&other.stop?.box===stop.box&&ds>0&&ds<36)room=Math.min(room,Math.max(0,ds-6.4))
    if(ds>0&&Math.abs(other.x-x)<2.28)room=Math.min(room,Math.max(0,ds-5.9))
    if(stop.done&&toBox> -8&&other.x<14&&ds<3&&ds> -6-Math.max(0,other.v-v)*.7)wait=true
  }
  const max=limping(r.condition)?60/3.6:pitSpeed
  const target=wait?0:Math.min(max,Math.sqrt(38*room))
  r.v=clamp(v+clamp(target-v,-23*dt,(limping(r.condition)?4:10)*dt),0,Math.max(max,v))
  const ds=Math.min(room,r.v*dt)
  r.br=r.v<v||wait;r.lateral=clamp((x-r.x)/dt,-8,8)
  r.x+=r.lateral*dt;r.travel=Math.atan2(r.lateral,Math.max(6,r.v));r.yaw=r.travel;r.st=clamp(r.travel,-1,1)
  r.distance+=ds;r.s=wrap(s+ds);r.divided=pitWall(r.s)
  updateRear(r.rear,dt,r.v,!r.br,r.br,0,(v-r.v)/dt,weather.raining)
  if(!stop.done&&toBox<=ds+.035&&inPitBox(r.s,r.x,stop.box)){
    r.v=r.speed=r.st=r.lateral=r.travel=r.yaw=0;r.br=r.service=true;r.repair=servicePlan(r.condition)
  }
  if(exit&&r.s>=apronEnd){r.pit=false;r.divided=false;r.stop=null}
  return true
}
