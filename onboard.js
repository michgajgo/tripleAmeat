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

// Body-mounted cameras stay level relative to the car. A driver's helmet
// turns into a hairpin, lags the steering input and settles on corner exit.
// The exact critically damped solution avoids a frame-dependent spring.
export function driverMotion(rig,c,dt,mode,enabled){
  if(!enabled||c.air||c.pit||c.service||c.release){
    rig.bank=rig.rate=rig.brake=rig.pulse=rig.phase=0
    return rig
  }
  const v=clamp(c.speed/14,0,1),cockpit=mode==='cockpit'
  const coordinated=c.steer*c.turnRate>0&&!(c.condition.slide>.1||Math.abs(c.condition.rotation)>.05)
  const bend=coordinated?clamp((Math.abs(c.turnRate)-.055)/.87,0,1):0
  const steer=clamp((Math.abs(c.steer)-.04)/.62,0,1)
  const tilt=-Math.sign(c.turnRate)*steer*bend*v*(cockpit?.228:mode==='tcam'?.016:0)
  const omega=cockpit?11:16
  const x=rig.bank-tilt,velocity=rig.rate+omega*x,e=Math.exp(-dt*omega)
  rig.bank=tilt+(x+velocity*dt)*e
  rig.rate=(rig.rate-velocity*omega*dt)*e
  const stop=clamp(-c.accel/32,0,1)*v
  rig.brake+=(stop-rig.brake)*-Math.expm1(-dt/(stop>rig.brake?.115:.224))
  // Frequency is speed dependent but band limited for 30 Hz displays.
  // Kerbs excite the mount briefly even after leaving the painted strip.
  const shock=c.kerb?1:c.rough?.6:0
  rig.pulse+=(shock-rig.pulse)*-Math.expm1(-dt/(shock?.027:.093))
  rig.phase=(rig.phase+dt*(21+.32*Math.min(100,Math.abs(c.speed))))%(Math.PI*200)
  return rig
}
// Both shifts share a short smooth impulse with no jump at either end.
export function shiftMotion(remaining){
  if(remaining<=0||remaining>=.081)return 0
  const t=Math.PI*remaining/.081
  return .00093*Math.sin(t)**2*Math.sin(2*t)
}
export function mountVibration(rig,s,speed){
  const p=rig.phase
  const road=.66*Math.sin(p)+.27*Math.sin(p*.67)+.21*Math.sin(p*.37)
  const wheel=.68*Math.sin(p*.96)+.32*Math.sin(p*1.23)
  return clamp(speed/20,0,1)*(.00046*Math.sin(s*.22)+road*(.00058+.00128*speed/96)+.006*rig.pulse*wheel)
}
