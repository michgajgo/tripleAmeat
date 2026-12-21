// Arrival time drives playback. Host timestamps only identify repeated samples,
// so devices need no common clock for interpolation.
export class MotionBuffer {
  constructor(length){
    this.length=length
    this.samples=Array.from({length:10},()=>({}))
    this.clear()
  }
  clear(){
    this.count=0;this.head=0;this.interval=45;this.jitter=0
    this.stamp=undefined;this.time=-Infinity;this.playing=false
  }
  delta(d){return d-this.length*Math.round(d/this.length)}
  push(state,now,stamp){
    if(Number.isFinite(stamp)&&stamp===this.stamp)return
    const prev=this.samples[this.head],gap=now-this.time
    if(this.count&&(gap>550||Math.abs(this.delta(state.s-prev.s))>65||prev.recovery!==(state.recovery||0)))this.clear()
    if(this.count){
      this.jitter+=(Math.abs(gap-this.interval)-this.jitter)*.18
      this.interval+=(gap-this.interval)*.16
    }
    this.stamp=stamp;this.time=now
    this.head=(this.head+1)%this.samples.length
    this.count=Math.min(this.count+1,this.samples.length)
    const h=this.samples[this.head]
    h.t=now;h.s=state.s;h.x=state.x;h.yaw=state.yaw||0
    h.travel=state.travel??h.yaw
    h.height=state.height||0;h.airPitch=state.airPitch||0;h.airRoll=state.airRoll||0
    h.v=state.v||0;h.st=state.st||0;h.br=!!state.b;h.lit=!!state.lit;h.flame=state.flame||0
    h.tyre=state.tyre??1;h.drs=!!state.drs;h.damage=state.damage||0;h.lift=state.lift||0
    h.out=state.out||0;h.recovery=state.recovery||0;h.service=!!state.service;h.pit=!!state.pit
  }
  sample(now,dt,solid=false){
    if(!this.count||now-this.time>1500)return false
    const delay=Math.min(155,Math.max(65,this.interval*1.35+this.jitter*1.7))
    const target=now-delay,n=this.samples.length
    let i=this.head,b=this.samples[i],a=b
    for(let j=1;j<this.count&&a.t>target;j++){
      b=a;i=(i+n-1)%n;a=this.samples[i]
    }
    const u=Math.max(0,Math.min(1,(target-a.t)/Math.max(1,b.t-a.t)))
    // Present physical cars at the contact clock. At 90 m/s leaving them
    // a full interpolation buffer behind would put a car length between
    // a visible contact and the actual impulse.
    const compensate=solid?Math.min(delay,120,Math.max(0,now-a.t)):0
    const ahead=Math.min(.18,(Math.max(0,target-b.t)+compensate)*.001)
    let s=a.s+this.delta(b.s-a.s)*u+Math.cos(b.travel)*b.v*ahead
    let x=a.x+(b.x-a.x)*u+Math.sin(b.travel)*b.v*ahead
    // Ease the correction after a loss without accumulating unbounded drift.
    if(this.playing){
      const predicted=this.s+this.v*Math.cos(this.travel)*dt
      const error=this.delta(s-predicted)
      if(Math.abs(error)<16){
        const keep=Math.exp(-dt/.035)
        s-=error*keep
        x+=(this.x-x)*keep
      }
    }
    this.s=(s%this.length+this.length)%this.length;this.x=x
    this.yaw=a.yaw+Math.atan2(Math.sin(b.yaw-a.yaw),Math.cos(b.yaw-a.yaw))*u
    this.travel=b.travel
    this.height=a.height+(b.height-a.height)*u
    this.airPitch=a.airPitch+Math.atan2(Math.sin(b.airPitch-a.airPitch),Math.cos(b.airPitch-a.airPitch))*u
    this.airRoll=a.airRoll+Math.atan2(Math.sin(b.airRoll-a.airRoll),Math.cos(b.airRoll-a.airRoll))*u
    this.v=a.v+(b.v-a.v)*u;this.st=a.st+(b.st-a.st)*u;this.br=b.br;this.lit=b.lit;this.flame=a.flame+(b.flame-a.flame)*u
    this.tyre=b.tyre;this.drs=b.drs;this.damage=b.damage;this.lift=b.lift
    this.out=b.out;this.service=b.service;this.pit=b.pit
    this.playing=true
    return true
  }
}
