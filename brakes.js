import {clamp} from './track.js'

// Carbon discs in degrees Celsius, front-left to rear-right. The fronts take
// 60% of the work and the hybrid motor carries part of the rear's share.
// Effective heat capacity of the friction ring, in joules per kelvin. The
// much colder hub doesn't absorb the energy of a stop instantaneously.
const mass=800,capacity=1270,share=[.3,.3,.17,.17]
export const freshDiscs=()=>new Float64Array(4).fill(190)
export function heatDiscs(c,v,dt,decel,air=22){
  const cooling=.055+.0021*v+.05*(c.wet||0)
  const work=mass*Math.min(decel,v/dt)*v
  for(let i=0;i<4;i++){
    const fraction=c.condition.broken&(1<<i)?0:share[i]
    const t=c.discs[i]+dt*(work*fraction/capacity-(c.discs[i]-air)*cooling)
    // Radiation takes over near the top of the range.
    c.discs[i]=clamp(t-dt*Math.max(0,t-900)*.9,air,1250)
  }
}
// Visible black-body glow starts at a dull red just under 500 degrees.
export function discGlow(celsius,out){
  const t=clamp((celsius-470)/630,0,1)
  return out.setRGB(.011+2.3*t**1.25,.01+.72*t**2.1,.012+.16*t**3.6)
}
