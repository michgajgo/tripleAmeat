import {apronEnd,clamp,ease,length,pitEntry,pitWallEnd,roadHalf,steeringCurve,timingLine,wrap} from './track.js'

// All distances are centreline metres. Only the race owner runs this clock.
// 1: local yellow, 2: double yellow, 3: VSC, 4: physical safety car.
const delta=(a,b)=>wrap(a-b+length/2)-length/2
export const standby=pitWallEnd-17
export const parked=()=>({s:standby,x:16.3,v:0,signal:'off'})
const moving=r=>!r.pit&&!r.service&&!r.retired&&!r.finish&&Math.abs(r.x)<roadHalf+1.25
const active=r=>moving(r)&&r.v>1.3&&!r.disabled
const gapTo=(a,b)=>wrap(a.s-b.s)
const rank=(a,b)=>b.distance-a.distance||a.slot-b.slot
const crossed=(a,b,s)=>wrap(s-a)<=wrap(b-a)
const beside=x=>(x>=0?-1:1)*(roadHalf-2.15)

// Retain the impact location between physics, graphics and network samples.
export function incident(c,kind,normal){
  if(c.pit||c.service||!Number.isFinite(normal)||normal<5)return
  const edge=Math.abs(c.x)>roadHalf-.9
  const level=kind==='foam'?2:kind==='wall'&&normal>=18?4:
    normal>=21?4:normal>=13?3:normal>=8?2:1
  c.alert={id:(c.alert?.id||0)+1,s:c.s,x:c.x,level,kind:kind==='wall'&&level===4?'barrier':kind==='foam'?'foam':edge?'edge':'impact'}
}

// A moving end stop on the longitudinal coordinate enforces no-passing even
// on the inside line. It does not move the car backwards, steer it or give
// it free distance when the pace car accelerates.
export function regulatedDistance(r,ds,dt){
  const rule=r.control
  if(!rule||r.pit||ds<=0||rule.room==null)return ds
  rule.room=Math.max(0,rule.room+rule.ahead*dt)
  const move=Math.min(rule.room,ds)
  rule.room-=move
  return move
}

export function raceControl(){
  const history=new Map(),jobs=[],released=new Map(),wave=new Set()
  let now=0,storm=0,flooded=false,age=0,serial=0,approach=0
  let unlapAt=0,leaderId=null,gathered=0,exitAt=0,quiet=0
  const state={level:0,phase:'clear',sc:parked(),job:null,cleared:[],green:0,wet:false}
  function deploy(){
    state.phase='wait';state.sc=parked();wave.clear();released.clear();leaderId=null
    gathered=0;approach=0;unlapAt=0;exitAt=0
  }
  function raise(n){
    if(n>state.level){state.level=n;age=0;state.green=0
      if(n===4)deploy();else state.phase=n===3?'vsc':'sector'
    }
    if(state.phase==='ending')state.phase='vsc'
    if(state.phase==='in')state.phase='train'
    if(state.phase==='return')deploy()
    quiet=0
  }
  function queue(a,car){
    const tow=a.kind==='tow'
    let job=[state.job,...jobs].find(j=>j&&Math.abs(delta(j.s,a.s))<85&&(!j.tow||j.tow===car.id))
    if(!job){
      job={id:++serial,s:a.s,x:a.x,level:a.level,kind:a.kind,work:0,elapsed:0,access:0}
      if(!state.job)state.job=job;else jobs.push(job)
    }else if(a.level>job.level||tow||job.work>=.8){
      a.level=Math.max(job.level,a.level)
      Object.assign(job,{s:a.s,x:a.x,level:a.level,kind:a.kind,work:0,elapsed:0,access:0})
    }
    if(tow)job.tow=car.id
    if(jobs.length>0)raise(Math.max(3,a.level));else raise(a.level)
  }
  function observe(r,dt){
    let rec=history.get(r.id)
    if(!rec){rec={last:0,stopped:0,moved:false,bits:0};history.set(r.id,rec)}
    const bits=(r.damage??r.condition?.broken??0)&63,broken=bits&~rec.bits
    rec.bits=bits
    const alert=r.alert
    const fresh=alert&&alert.id!==rec.last
    if(fresh)rec.last=alert.id
    if(r.pit||r.service||r.retired||r.finish){rec.stopped=0;rec.moved=false;return}
    if(Math.abs(r.v)>8)rec.moved=true
    if(fresh||broken){
      const event=fresh?{...alert}:{level:1,s:r.s,x:r.x,kind:'debris'}
      if(broken){
        const severe=!!(broken&15)||!!(broken&(broken-1))
        event.level=Math.max(event.level,severe?4:Math.abs(r.x)<roadHalf-1?3:2)
        if(event.kind!=='barrier')event.kind=severe?'wreck':'debris'
      }
      queue(event,r)
    }
    if(Math.abs(r.v)>.9||r.air?.height>.2||r.height>.2){rec.stopped=0;rec.reported=false}
    else if(rec.moved||bits){
      rec.stopped+=dt
      if(!rec.reported&&rec.stopped>3.5){
        rec.reported=true
        const danger=Math.abs(r.x)<=roadHalf+1.2
        const tow=danger&&!!(bits&15||r.disabled)
        queue({s:r.s,x:r.x,level:danger?4:3,kind:tow?'tow':'stopped'},r)
      }
    }
  }
  function clean(dt,field){
    const job=state.job
    if(!job)return
    job.elapsed+=dt
    const stranded=job.tow&&field.find(r=>r.id===job.tow&&moving(r)&&Math.abs(r.v)<1&&Math.abs(delta(r.s,job.s))<4)
    if(job.tow&&!stranded&&!job.recover){job.tow=null;job.kind='wreck'}
    // Marshals wait beyond the line until there is a gap. If traffic closes
    // in again, withdraw first and resume the same task after it passes.
    const side=Math.sign(job.x)||1
    const approaching=r=>{
      if(!moving(r)||(job.tow&&r.id===job.tow)||r.v<.6)return false
      const ds=delta(job.s,r.s)
      return ds> -10&&ds<12+r.v*1.75&&((r.x-job.x)*side> -2.7||r.v>47)
    }
    const passingSC=state.level===4&&state.phase!=='wait'&&approaching(state.sc)
    const allowed=job.work<1&&!passingSC&&!field.some(approaching)&&job.elapsed>1.4
    job.access=clamp(job.access+dt*(allowed?.72:-1.95),0,1)
    if(job.access>.98&&allowed)job.work=Math.min(1,job.work+dt/(job.tow?12:job.kind==='barrier'?16:[0,3,5,7,11][job.level]))
    if(job.tow&&job.work>.82)job.recover=true
    if(job.kind==='stopped'&&field.some(r=>moving(r)&&r.v<.9&&Math.abs(delta(r.s,job.s))<6))job.work=Math.min(job.work,.85)
    if(job.work>=1&&job.access===0){
      state.cleared.push({s:job.s,id:job.id,tow:job.tow});if(state.cleared.length>8)state.cleared.shift()
      state.job=jobs.shift()||null
    }
  }
  function end(){state.level=0;state.phase='clear';state.green=3.2;wave.clear();released.clear();age=quiet=0}
  function safety(dt,field,leader){
    const sc=state.sc,ready=!state.job&&!flooded&&quiet>2
    if(state.phase==='wait'){
      if(!leader)return
      const d=wrap(standby-leader.s)
      // Leave enough runway for the AMG to accelerate out of its bay.
      if(d>Math.max(62,leader.v*3.2+26))return
      state.phase='out';sc.signal='amber';leaderId=leader.id
    }
    if(!leader&&state.phase!=='return'){sc.v=Math.max(0,sc.v-8*dt);return}
    const old=sc.s,leaving=state.phase==='return'
    let gap=leader?gapTo(sc,leader):0
    if(!leaving&&leader.id!==leaderId){leaderId=leader.id;gathered=0;wave.clear()}
    let target=leaving?23:state.phase==='out'?36:gap>85?19:gap>38?25:34
    const curvature=Math.abs(steeringCurve[Math.floor(wrap(sc.s+35))])
    target=Math.min(target,Math.sqrt(7/Math.max(.001,curvature)),flooded?27:38)
    sc.v=clamp(sc.v+clamp(target-sc.v,-10*dt,8*dt),0,42)
    sc.s=wrap(sc.s+sc.v*dt)
    if(leaving){
      exitAt+=dt
      sc.x+=(12.7-sc.x)*Math.min(1,dt*1.4)
      if((leader&&delta(leader.s,timingLine)>=0&&delta(leader.s,timingLine)<length*.35)||exitAt>25)end()
      return
    }
    if(state.phase==='out'){
      approach+=sc.v*dt
      sc.x=16.3-3.7*ease(approach/20)-12.6*ease((approach-18)/(apronEnd-standby-18))
      if(approach>=apronEnd-standby)state.phase='train'
    }
    for(const id of wave){
      const r=field.find(row=>row.id===id)
      if(!r||!active(r)||r===leader||delta(r.s,sc.s)>7)wave.delete(id)
    }
    // Cars collected before the actual leader receive the green roof light.
    if(state.phase==='out'||state.phase==='train'&&gathered<1){
      for(const r of field)if(r!==leader&&active(r)&&gapTo(sc,r)<Math.min(gap,110)&&!released.has(r.id))wave.add(r.id)
    }
    if(state.phase==='train'||state.phase==='unlap'){
      if(gap<55&&!wave.size)gathered+=dt
      if(ready&&gathered>5&&state.phase==='train'){
        for(const r of field)if(active(r)&&leader.distance-r.distance>=length&&gapTo(sc,r)<700&&!released.has(r.id)){
          released.set(r.id,{from:r.distance,passed:false,done:false})
        }
        if(released.size){state.phase='unlap';unlapAt=now}
      }
      let pending=false
      for(const [id,run] of released){
        const r=field.find(row=>row.id===id)
        if(!r||!active(r)||now-unlapAt>length/22+25)run.done=true
        if(run.done)continue
        if(!run.passed&&delta(r.s,sc.s)>6&&delta(r.s,sc.s)<170)run.passed=true
        if(run.passed&&r.distance-run.from>length*.85&&gapTo(sc,r)<320)run.done=true
        if(!run.done)pending=true
      }
      if(!pending&&state.phase==='unlap')state.phase='train'
      if(ready&&gathered>6&&!wave.size&&!pending&&wrap(pitEntry-sc.s)<380)state.phase='in'
    }
    sc.signal=state.phase==='in'?'off':wave.size||[...released.values()].some(r=>!r.done&&!r.passed)?'green':'amber'
    if(state.phase!=='out'){
      const near=state.job&&Math.abs(delta(state.job.s,sc.s))<68
      const lane=state.phase==='in'?(roadHalf-1)*ease(1-wrap(pitEntry-sc.s)/110):near?beside(state.job.x):sc.signal==='green'?2.4:0
      sc.x+=clamp(lane-sc.x,-4*dt,4*dt)
    }
    if(state.phase==='in'&&crossed(old,sc.s,pitEntry)){
      state.phase='return';exitAt=0;sc.x=roadHalf-.8
    }
  }
  function order(r,field,leader){
    if(!state.level||r.retired||r.finish||r.pit||r.service)return null
    const j=state.job,local=state.level<3,d=j?delta(j.s,r.s):Infinity
    const enter=state.level===1?170:220
    if(local&&(d< -105||d>enter+140))return null
    const sc=state.sc,train=state.level===4,run=released.get(r.id)
    const pass=wave.has(r.id)?'wave':run&&!run.done&&!j&&!flooded?'unlap':null
    let cap=local?(state.level===1?150:90)/3.6:train?52:120/3.6
    if(train&&state.phase==='wait')cap=46
    if(pass)cap=67
    if(local&&d>enter)cap=Math.sqrt(cap*cap+2*20*(d-enter))
    if(j&&d> -15&&d<88)cap=Math.min(cap,Math.sqrt((j.level<2?37:24)**2+28*Math.max(0,d-22)))
    const rule={level:state.level,cap,pass,limit:Math.round(cap*3.6)}
    if(train)rule.lane=pass?-2.35:sc.signal==='green'?1.6:0
    if(j&&d> -14&&d<90)rule.lane=beside(j.x)
    if(j?.tow===r.id&&(j.access>.8||j.work>.42)){
      rule.cap=0;rule.hoist=j.work
      if(j.recover)rule.recover=j.id
      return rule
    }
    let closest=145
    function follow(distance,v,pacer=false){
      if(distance>=closest)return
      closest=distance
      const buffer=pacer?10:6.35
      const room=Math.max(0,distance-buffer),speed=Math.max(0,v)
      rule.room=room;rule.ahead=speed
      rule.cap=Math.min(cap,Math.max(0,Math.min(speed+1.1*(room-3-speed*.13),Math.sqrt(speed*speed+29*room))))
      if(pacer)rule.scGap=Math.round(distance);else delete rule.scGap
    }
    if(!r.air?.height){
      for(const o of field){
        if(o===r||!active(o))continue
        const oPass=wave.has(o.id)||!j&&!flooded&&released.has(o.id)&&!released.get(o.id).done
        if(!!pass!==!!oPass)continue
        const gap=gapTo(o,r)
        if(gap>.001||o.slot<r.slot)follow(gap,o.v)
      }
      if(train&&!pass&&state.phase!=='wait'&&state.phase!=='return'){
        const gap=gapTo(sc,r)
        if(r===leader||state.phase!=='out')follow(gap,sc.v,true)
      }
    }
    return rule
  }
  function step(dt,field,weather){
    now+=dt;age+=dt;quiet+=dt;state.green=Math.max(0,state.green-dt)
    if(!state.level&&state.sc.v>0){
      const sc=state.sc,left=wrap(standby-sc.s)
      sc.v=Math.min(sc.v,Math.sqrt(16*left));sc.s=wrap(sc.s+sc.v*dt)
      sc.x=12.7+3.6*ease(1-left/34)
      if(left<Math.max(.1,sc.v*dt))state.sc=parked()
    }
    for(const r of field)observe(r,dt)
    if(weather.rain>.86&&weather.wet>.74)storm+=dt;else storm=0
    if(!flooded&&storm>4){flooded=true;raise(4)}
    if(flooded&&(weather.rain<.69||weather.wet<.58))flooded=false
    state.wet=flooded
    clean(dt,field)
    const leader=state.level===4?field.filter(active).sort(rank)[0]:null
    if(state.level===4)safety(dt,field,leader)
    else if(state.level&&!state.job&&age>(state.level===3?12:6)){
      if(state.level===3&&state.phase!=='ending'){state.phase='ending';quiet=0}
      if(state.level!==3||quiet>3)end()
    }
    for(const r of field)r.control=order(r,field,leader)
    return state
  }
  return {state,step}
}
