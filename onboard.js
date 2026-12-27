import {Vector3} from 'three'
import {at,clamp,heading,angleDelta} from './track.js'

// Sample the ribbon the wheels are on, not the nearest point in world space
// (two parts of Suzuka can have identical X/Z). Preserve yaw through spins.
const rear=new Vector3(),nose=new Vector3()
function slope(from,to){
  return (to.y-from.y)/Math.max(1,Math.hypot(to.x-from.x,to.z-from.z))
}
export function roadAttitude(s,x,offset,speed,out){
  const alignment=Math.cos(offset)
  at(s-1.58,x,0,rear);at(s+1.54,x,0,nose)
  const grade=slope(rear,nose)*alignment
  out.grade=grade
  out.preview=0
  if(speed<=0||alignment<=.8)return
  // Only anticipate vertical changes. A bend ahead must never turn the view.
  const reach=6+Math.min(speed,100)*.38
  const scan=clamp(speed/20,0,1)*clamp((alignment-.8)*5,0,1)
  at(s+reach,x,0,rear)
  const change=Math.atan(slope(nose,rear)*alignment)-Math.atan(grade)
  out.preview=clamp(change*.64,-.034,.034)*scan
}

// The physics state stores yaw relative to the track. Interpolate the two
// world headings so that a straight-running car never pans with a curved
// reference line. Include any real spin when taking the shortest arc.
export function viewHeading(s,yaw,previousS,previousYaw,blend){
  const now=heading(s)+yaw
  return blend?now+angleDelta(heading(previousS)+previousYaw-now)*blend:now
}

// Dampen pitch only. The camera shares the chassis azimuth on the very
// first frame, through a turn, while reversing and on recovery from a spin.
export function mountDirection(out,angle,grade,preview,mode,dt,settle){
  const lead=mode==='cockpit'?0:mode==='chase'?.36:.72
  const target=Math.atan(grade)+preview*lead
  const previous=Math.asin(clamp(out.y,-1,1))
  const time=mode==='chase'?.075:.032
  const pitch=settle?target+(previous-target)*Math.exp(-dt/time):target
  return out.set(Math.cos(angle)*Math.cos(pitch),Math.sin(pitch),Math.sin(angle)*Math.cos(pitch))
}

export function cameraBank(load,roll,mode,speed){
  const dead=.055
  const weight=Math.sign(load)*Math.max(0,Math.abs(load)-dead)/(1-dead)
  const lean=clamp(weight*.014+roll*.34,-.021,.021)
  return lean*clamp(Math.abs(speed)/13,0,1)*(mode==='cockpit'?1:.62)
}

// Project the car's sprite in CSS pixels. Fade before its border crosses
// the timing tower so a fragment of a name never shows beside the HUD.
export function labelClearance(point,scale,tangent,canvas,tower){
  if(point.z>=0)return 0
  const px=canvas.height/(-2*point.z*tangent)
  const x=canvas.left+canvas.width*.5+point.x*px,y=canvas.top+canvas.height*.5-point.y*px
  const dx=Math.max(tower.left-x,x-tower.right)-scale.x*px*.5
  const dy=Math.max(tower.top-y,y-tower.bottom)-scale.y*px*.5
  return clamp(Math.max(dx,dy)/10,0,1)
}

// Driver gaze follows a deliberate turn, never the curvature ahead.
// Work in radians and seconds so the response is independent of frame rate.
export function cornerLook(previous,car,dt,enabled){
  if(!enabled)return 0
  let target=0
  const rate=car.turnRate
  if(car.speed>4&&!car.pit&&!car.air&&!car.service&&!car.release&&
     (car.condition.slide||0)<.1&&Math.abs(car.condition.rotation||0)<.05&&car.steer*rate>0){
    const steering=clamp((Math.abs(car.steer)-.065)/.37,0,1)
    const turn=clamp((Math.abs(rate)-.038)/.59,0,1)
    target=Math.sign(rate)*(Math.PI/90)*steering*turn*clamp((car.speed-4)/10,0,1)
  }
  const entering=previous*target>=0&&Math.abs(target)>Math.abs(previous)
  const next=target+(previous-target)*Math.exp(-dt/(entering?.135:.078))
  return !target&&Math.abs(next)<.0001?0:next
}

// Inertial head travel is relative to the chassis. Both inputs are
// bounded so a collision or a spin cannot put the eye through the halo.
export function helmetTravel(state,car,dt,enabled){
  const amount=enabled&&!car.pit&&!car.air&&!car.service?clamp(car.speed/13,0,1):0
  const across=-clamp(car.load,-1,1)*.016*amount
  const forward=clamp(-car.accel/31,0,1)*.019*amount
  const mix=(a,b,time)=>enabled?b+(a-b)*Math.exp(-dt/time):0
  state.x=mix(state.x,across,.109)
  state.z=mix(state.z,forward,forward>state.z?.071:.158)
  return state
}
