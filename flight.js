import {clamp,angleDelta,hill,wrap} from './track.js'

// A launch needs a moment about the low centre of mass. A broad, square
// impact dissipates energy in the nose; a wheel or snagged edge can trip it.
export function launch(c,speed,normal,side,along,kind){
  if(c.air||c.airLock>0||c.pit||c.service||!(speed>32)||!Number.isFinite(normal))return
  const tyre=kind==='tyre',hook=kind==='hook',trip=kind==='gravel'
  const threshold=hook?13:trip?16:tyre?19:28
  const oblique=hook||trip?1:clamp((1-normal/speed)*2.6,0,1)
  const strength=clamp((normal-threshold)/(hook?23:36),0,1)*clamp((speed-32)/35,0,1)*oblique
  if(strength<.09)return
  const sign=side||1
  const vz=Math.min(8.4,normal*.23,1.4+strength*(hook?7.4:trip?6.2:tyre?5.5:4.3))
  const roll=sign*(trip?-1:1)*strength*(hook||trip?6.35:tyre?4.7:2.7)
  c.air={height:0,vz,roll:0,pitch:0,rollRate:roll,pitchRate:(along<0?-1:1)*(.35+strength*(hook?1.38:.73)),
    age:0,contacts:0,settling:false}
  c.drs=c.eligible=false;c.ersPower=0;c.release=false
  return true
}

// Height follows the road datum, not its slope: conserve vertical velocity
// across crests. A landing can be on a wing, the side or the floor.
export function flightStep(c,dt,v,body){
  const f=c.air
  if(!f){c.airLock=Math.max(0,(c.airLock||0)-dt);return}
  f.age+=dt
  if(f.settling){
    const decay=Math.exp(-dt*10)
    f.roll=angleDelta(f.roll)*decay;f.pitch*=decay;f.height*=decay
    if(f.height<.004&&Math.abs(f.roll)+Math.abs(f.pitch)<.008){c.air=null;c.airLock=1.1}
    return
  }
  const slope=hill[Math.floor(wrap(c.s))]
  f.vz+=(v*((f.slope??slope)-slope)-(9.81+.00048*v*v*Math.max(0,Math.cos(f.roll)))*dt)
  f.slope=slope
  f.height+=f.vz*dt
  f.pitchRate-=dt*(f.pitch*4+f.pitchRate*.45)
  f.pitch=clamp(f.pitch+f.pitchRate*dt,-1.1,1.1)
  f.roll+=f.rollRate*dt;f.rollRate*=Math.exp(-.24*dt)
  if(body.omega){body.rotation=(body.rotation||0)+body.omega*dt;body.omega*=Math.exp(-dt*.9)}
  const support=Math.max(0,Math.abs(Math.sin(f.pitch))*1.83+Math.abs(Math.sin(f.roll))*.78-.17*Math.max(0,Math.cos(f.roll))-.36*Math.min(0,Math.cos(f.roll)))
  if(f.height<support&&f.vz>=0)f.height=support
  if(f.height<=support&&f.vz<0){
    const landing=-f.vz
    f.height=support;f.contacts++
    c.land=Math.max(c.land||0,clamp(landing/7,.1,1))
    f.vz=landing*.24;f.pitchRate=-f.pitchRate*.35-f.pitch*3;f.rollRate*=.41
    if(f.contacts>=2||f.vz<.85)f.settling=true
  }
  if(f.age>2.1)f.settling=true
}
