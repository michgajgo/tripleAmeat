import {clamp,hill,wrap} from './track.js'

const nearest=a=>Math.atan2(Math.sin(a),Math.cos(a))
// Vertical support of the wheel corners, wings and roll hoop about the same
// 36 cm pivot used by the renderer. A pitched nose cannot pass through the road.
function support(pitch,roll){
  const p=Math.abs(Math.sin(pitch)),c=Math.cos(pitch)*Math.cos(roll),r=Math.abs(Math.cos(pitch)*Math.sin(roll))
  return Math.max(0,1.56*p+.84*r+.36*c-.36,2.38*p+.76*r+.18*c-.36,.58*p+.31*r-.69*c-.36)
}

// A launch needs a moment about the low centre of mass. A broad, square
// impact dissipates energy in the nose; a wheel or snagged edge can trip it.
export function launch(c,speed,normal,side,along,kind){
  if(c.air||c.airLock>0||c.pit||c.service||!(speed>32)||!Number.isFinite(normal))return
  const tyre=kind==='tyre',hook=kind==='hook',trip=kind==='gravel',ramp=kind==='ramp'
  const threshold=ramp?23:hook?13:trip?16:tyre?19:28
  const oblique=hook||trip||ramp?1:clamp((1-normal/speed)*2.6,0,1)
  const strength=clamp((normal-threshold)/(hook||ramp?23:trip?29:36),0,1)*clamp((speed-32)/(trip?24:35),0,1)*oblique
  if(strength<.09)return
  const sign=side||1
  const vz=Math.min(normal*.23,1.15+strength*(ramp?8.55:hook?6.85:trip?4.25:tyre?4.82:4.3))
  const roll=sign*(trip?-1:1)*strength*(ramp?.65:trip?10.5:hook?5.7:tyre?4.7:2.7)
  const pitch=ramp?.35+strength*3.67:trip?.52*strength:(along<0?-1:1)*(.22+strength*(hook?.78:.52))
  c.air={height:0,vz,roll:0,pitch:0,rollRate:roll,pitchRate:pitch,kind,
    age:0,contacts:0,settling:false,support:0}
  const body=c.travel==null?c.condition:c
  if(ramp)body.omega=(body.omega||0)*.18
  if(trip)body.omega=(body.omega||0)*.49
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
    // Continue a nearly completed tumble in its original direction; do not
    // unwind a whole revolution on recovery or snap off the roof in one frame.
    const settle=(angle,rate)=>{
      let left=nearest(angle)
      if(Math.abs(left)>2.65&&left*rate>0)left-=Math.sign(left)*2*Math.PI
      return angle-clamp(left*8,-6.8,6.8)*dt
    }
    f.roll=settle(f.roll,f.rollRate);f.pitch=settle(f.pitch,f.pitchRate)
    f.height=Math.max(support(f.pitch,f.roll),f.height*Math.exp(-dt*8))
    if(f.height<.005&&Math.abs(nearest(f.roll))+Math.abs(nearest(f.pitch))<.008){c.air=null;c.airLock=.55}
    return
  }
  const slope=hill[Math.floor(wrap(c.s))]
  const forward=v*Math.cos(c.travel??c.yaw)
  const upright=Math.max(0,Math.cos(f.pitch)*Math.cos(f.roll))
  const downforce=.00061*v*v*upright*upright/(1+3*f.height)
  f.vz+=forward*((f.slope??slope)-slope)-(9.81+downforce+.04*f.vz)*dt
  f.slope=slope
  f.height+=f.vz*dt
  f.pitchRate-=dt*(.15*f.pitchRate+.00011*v*v*Math.sin(2*f.pitch))
  f.pitch+=f.pitchRate*dt
  f.roll+=f.rollRate*dt;f.rollRate*=Math.exp(-.14*dt)
  if(body.omega){body.rotation=(body.rotation||0)+body.omega*dt;body.omega*=Math.exp(-dt*.44)}
  const ground=support(f.pitch,f.roll),rise=(ground-f.support)/dt
  f.support=ground
  if(f.height<=ground){
    f.height=ground
    if(f.vz<0){
      const loose=c.gravel||f.kind==='gravel',landing=-f.vz+clamp(rise,0,6)*.48
      f.contacts++
      c.land=Math.max(c.land||0,clamp(landing/8,.1,1))
      f.side=-Math.sign(Math.sin(f.roll)*Math.cos(f.pitch));f.along=-Math.sign(Math.sin(f.pitch))
      f.vz=landing*(loose?.11:upright>.78?.27:.18)
      f.pitchRate=f.pitchRate*.33-nearest(f.pitch)*1.65
      f.rollRate*=loose?.34:.54
      if(body.omega)body.omega*=loose?.56:.75
      if(f.contacts>=3||f.vz<.72)f.settling=true
    }
  }
  if(f.age>2.85)f.settling=true
}
