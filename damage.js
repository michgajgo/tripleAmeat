import {clamp} from './track.js'

// Wheel order throughout physics, telemetry and the wire format: FL, FR, RL, RR.
export function newCondition(){
  return {rubber:[1,1,1,1],stress:[0,0,0,0],mounts:[1,1,1,1],front:1,rear:1,body:1,
    dents:[0,0],broken:0,flat:0,fragments:[],pull:0,gripLoss:0,drag:0,shake:0,spinRate:0}
}

// Switching off suspends wear and its consequences until re-enabled or
// serviced. Momentum belongs to the running car, not the stored parts.
export function setDurability(c,enabled){
  if(c.durability===enabled)return
  const current=c.condition,next=enabled&&c.savedParts?c.savedParts:newCondition()
  current.fragments.length=0;current.shake=0
  for(const key of ['spinRate','omega','rotation','slide','drift','aqua'])next[key]=current[key]??0
  c.durability=enabled;c.savedParts=enabled?null:current;c.condition=next
  if(limping(next)||next.rear<.48){c.drs=false;c.eligible=false}
}

export function applyDamage(c,normal,side,along,glancing=false){
  if(c.durability===false||c.service||!Number.isFinite(normal)||normal<2)return
  const d=c.condition,energy=Math.min(2.4,((normal-2)/16)**1.38)
  const front=along>=0,axle=front?0:2,corner=axle+(side>0?1:0)
  const part=front?'front':'rear'
  const close=Math.abs(along)>.48
  const loss=energy*.78*(glancing?.76:1)
  const breakPart=(bit,index)=>{
    if(d.broken&bit)return
    d.broken|=bit
    d.fragments.push({index,side,normal,speed:c.speed,s:c.s,x:c.x,yaw:c.yaw+(d.rotation||0),
      travel:c.travel??c.yaw-c.slipAngle,omega:c.omega??d.omega,drift:c.drift??d.drift,air:c.air?{...c.air}:null})
  }
  d.body=Math.max(0,d.body-loss*(close?.29:.43))
  for(let i=0;i<2;i++){
    const direct=side===(i?1:-1)
    d.dents[i]=Math.min(1,d.dents[i]+loss*(close?.45:.92)*(direct?1:side?.08:.48))
  }
  d[part]=Math.max(0,d[part]-loss*(close?1.15:.32))
  if(!d[part])breakPart(front?16:32,front?4:5)
  if(d.rear<.48){c.drs=false;c.eligible=false}
  for(let i=0;i<4;i++){
    const sameSide=side===0||i%2===corner%2
    const factor=(i===corner||i===(corner^1)?1:close?.12:.54)*(sameSide?1:.14)
    const hit=loss*factor*(side===0?.52:1)
    d.mounts[i]=Math.max(0,d.mounts[i]-hit*.82)
    d.rubber[i]=Math.max(0,d.rubber[i]-hit*1.05)
    if(!d.rubber[i])d.flat|=1<<i
    if(!d.mounts[i])breakPart(1<<i,i)
    c.rates[i]+=Math.min(2.2,hit*2.1)
  }
  d.shake=Math.max(d.shake,Math.min(1,normal/20))
  c.strikeSide=side;c.strikeAlong=along
}

export function updateCondition(c,v,dt,off,compound=c.tyre){
  if(c.durability===false)return
  const d=c.condition
  const travel=v*dt
  const wear=.88*compound.wear*travel*(1+c.skid*3+(d.slide||0)*9+(off?2.8:0)+Math.abs(c.load)*.45)
  const downforce=Math.min(1,v*v/4900)
  let loss=0,resistance=0,bias=0
  for(let i=0;i<4;i++){
    const side=i%2?1:-1,front=i<2
    const load=clamp(1-side*c.load*.33+(front?1:-1)*clamp(-c.accel*.013,-.19,.37),.36,1.8)
    const scrub=front?c.lockSmoke*12+c.brake*.72:c.gas*.26+(c.wheelSlip||0)*3.4
    const edge=c.kerb&&side*c.x>0?1.9:1
    const abrasion=wear*(load+scrub)*edge*(off&&c.gravel?1.18:1)*(c.heat?.wear[i]??1)
    d.rubber[i]=Math.max(0,d.rubber[i]-abrasion)
    // Accumulated casing fatigue instead of a frame-dependent random roll.
    const thin=Math.max(0,1-d.rubber[i]/.12)
    d.stress[i]+=abrasion*thin**2*(c.skid*42+c.lockSmoke*70+Math.max(0,load-1)*65+(c.gravel?36:0))
    // High-speed broadside gravel cuts a loaded shoulder even with tread left.
    // Integrate by distance so frame rate cannot change the chance of a flat.
    if(off&&c.gravel&&v>43&&!(d.flat&(1<<i))){
      const lateral=Math.max(c.skid,Math.abs(Math.sin(d.rotation||0)),Math.min(1,Math.abs(c.slip||0)/24))
      const shock=clamp((v-43)/37,0,1.4)**2*(.08+lateral+scrub*.15)
      const depth=clamp((Math.abs(c.x+side*.85)-6)*.35,0,1)
      const cut=travel*shock*depth*load**2*(1.55-d.rubber[i]*.62)*(.75+.25*Math.sin(c.s*.34+i*5.07))
      d.stress[i]+=cut/47
    }
    if(d.stress[i]>=1)d.rubber[i]=0
    if(!d.rubber[i])d.flat|=1<<i
    const gone=d.broken&(1<<i),flat=d.flat&(1<<i)
    // A fresh set has a short plateau before mechanical grip falls off.
    const grip=gone?1:flat?.85:.36*Math.max(0,.96-d.rubber[i])**2+.18*Math.max(0,1-d.rubber[i]/.23)**2+.23*(1-d.mounts[i])
    loss+=grip*(front?.275:.225)
    bias+=side*grip*(front?1:.42)
    resistance+=gone?5.2:flat?2.8:(1-d.mounts[i])*.7
  }
  d.pull=clamp(bias,-1,1)
  d.drag=resistance+(1-d.body)*1.65+downforce*((1-d.front)*1.15+(1-d.rear)*1.6)
  d.gripLoss=Math.min(.72,loss+downforce*((1-d.front)*.17+(1-d.rear)*.21))
  d.shake=Math.max(0,d.shake-dt*2.45)
}

export const limpSpeed=60/3.6
export const limping=d=>!d.body||!!(d.broken&15)
// Median stationary time of the 28 timed 2025 British GP stops (OpenF1 9947).
// Damage costs are game estimates. Corner crews work in parallel, then
// structural repairs and final checks extend the time on the jacks.
const tyreSeconds=2.6
// From the car stopping on track to release from its box.
export const towSeconds=12
export function servicePlan(d,budget=0){
  const jobs=[]
  function add(label,seconds){
    const duration=Math.round(seconds*100)/100
    if(duration>0)jobs.push({label,duration})
  }
  const wheelLoss=1-Math.min(...d.mounts)
  const count=bits=>[1,2,4,8].filter(bit=>bits&bit).length
  const missing=count(d.broken),punctures=count(d.flat&~d.broken)
  const alignment=d.mounts.reduce((sum,m)=>sum+1-m,0)-wheelLoss
  add('휠·서스펜션 수리',wheelLoss**1.5*7+alignment*1.25+(missing?8+2.4*(missing-1):0)+punctures*.6)
  add('앞날개 수리',(1-d.front)**1.4*4.6+(d.broken&16?1.5:0))
  add('뒷날개 수리',(1-d.rear)**1.4*8.4+(d.broken&32?3:0))
  add('차체 수리',(1-d.body)**1.35*12+Math.max(...d.dents)*1.4)
  let extra=jobs.reduce((t,j)=>t+j.duration,0)
  // A towed car's repair shares the fixed recovery budget with the crane.
  if(budget&&extra>0&&tyreSeconds+extra>budget){
    const k=Math.max(0,budget-tyreSeconds)/extra
    for(const j of jobs)j.duration=Math.round(j.duration*k*100)/100
    extra=jobs.reduce((t,j)=>t+j.duration,0)
  }
  const duration=Math.round((tyreSeconds+extra)*100)/100
  return {duration,jobs,progress:0,elapsed:0,phase:0,task:''}
}

// Keep the approach, wheel exchange and release at normal speed. Pause
// between removal and refit for real repair work, even across a game pause.
export function serviceClock(plan,elapsed){
  plan.elapsed=Math.min(elapsed,plan.duration)
  plan.progress=plan.elapsed/plan.duration
  const start=tyreSeconds*.42,extra=plan.duration-tyreSeconds
  const work=clamp(plan.elapsed-start,0,extra)
  plan.phase=(plan.elapsed-work)/tyreSeconds
  plan.task=''
  if(work>0&&work<extra){
    let t=work
    for(const job of plan.jobs){
      if(t<job.duration){plan.task=job.label;break}
      t-=job.duration
    }
    plan.phase+=.15*work/extra
  }else if(extra>0&&work===extra){
    plan.phase=.57+(plan.phase-.42)*.43/.58
  }
}
export function serviceCue(duration,phase){
  if(phase<=.42||duration===tyreSeconds)return phase*tyreSeconds
  return duration-(1-phase)*tyreSeconds*.58/.43
}

export function packCondition(d){
  return d.broken|(d.flat<<6)|(Math.round((1-d.front)*15)<<10)|(Math.round((1-d.rear)*15)<<14)|
    (Math.round(d.dents[0]*15)<<18)|(Math.round(d.dents[1]*15)<<22)
}
