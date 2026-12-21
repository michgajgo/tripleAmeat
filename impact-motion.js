import {clamp} from './track.js'

// Body rotation is separate from the centre of mass trajectory during a slide.
export function startSlide(body,hit,speed,wet){
  const energy=clamp(((hit.normal||0)-(hit.wheel?7:11))/13,0,1)*clamp((Math.abs(speed)-7)/19,0,1)
  const severity=energy*(hit.wheel?1:clamp(Math.abs(hit.spin||0)*.66+Math.abs(hit.dx)*.5,0,1))
  const side=hit.side||Math.sign(-hit.dx)||1
  const sign=Math.sign(hit.spin)||side*(hit.along<0?1:-1)
  if(severity>.12){
    body.rotation??=0
    body.omega=clamp((body.omega||0)+sign*(1.1+severity*7.6)*(1+wet*.12),-10,10)
    body.slide=Math.max(body.slide||0,severity)
  }
  body.drift=clamp((body.drift||0)+(hit.sideSpeed||0)-side*severity*1.85,-11,11)
  return severity
}

export function slideStep(body,dt,wet,steer=0){
  if(body.drift)body.drift*=Math.exp(-dt*(3.4-1.5*wet))
  if(!body.omega&&!body.rotation)return
  const grip=1-.39*wet
  const angle=Math.atan2(Math.sin(body.rotation),Math.cos(body.rotation))
  const recovery=clamp(1-Math.abs(body.omega)/5,0,1)
  // Grip and the restoring moment build back up as the spin slows down.
  const counter=steer*body.omega<0?steer*5:0
  const restoring=clamp(angle*32,-15,15)*recovery
  body.omega+=dt*grip*(counter-restoring-body.omega*(1.05+recovery*6.3))
  body.rotation+=body.omega*dt
  body.slide=clamp(Math.max(Math.abs(body.omega)*.16,Math.abs(angle)*.78),0,1)
  // Water applies small continuing yaw impulses even at the 2 ms step.
  if(!body.aqua&&!body.ice&&Math.abs(angle)<.003&&Math.abs(body.omega)<.025)body.rotation=body.omega=body.slide=0
}
