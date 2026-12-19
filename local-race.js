import {wrap,length,grid,roadHalf,clamp,timingLine,inZone,steeringCurve} from './track.js'
import {line} from './trajectory.js'
import {gridGap} from './standings.js'
import {resolvePairs} from './race-contact.js'
import {slideStep,startSlide} from './impact-motion.js'

const names='KAI SOL RIO LEO JIN NOA TEA REN VIC ARI YUN ZEN IAN TOM LUZ MAX SAM BEN LEE ROY ELI'.split(' ')
const colors=['#ff3038','#2275ff','#ffaf07','#932fff','#24da63','#ff5baf','#00bbef','#dfef16','#e05d28','#8874ff','#26cfbd','#cc194b','#84baff','#fa7431','#8fea32','#c446e7','#f0ce8e','#055f46','#ec91a9','#3547cc','#b3cbdb']
const separation=(a,b)=>wrap(a-b+length/2)-length/2
const bound=roadHalf-1.22
const order=(a,b)=>a.finish!=null||b.finish!=null?(a.finish??Infinity)-(b.finish??Infinity):b.distance-a.distance

// Positions are measured continuously across the circuit seam. The first
// timing-line crossing starts lap one, and reversing really loses distance.
export function localRace(car,{laps,level},report,impact){
  const field=[],bots=[],contacts=new Map(),goal=laps*length
  let time=0,displayAt=0,finished=false,carry=0
  for(let slot=0;slot<22;slot++){
    const self=slot===10,i=bots.length,distance=grid.s-timingLine-gridGap*slot
    const r={slot,self,trackLength:length,id:self?'me':'cpu'+slot,name:self?'나':names[i],color:self?'#ffffff':colors[i],
      distance,s:wrap(timingLine+distance),x:slot%2?-grid.x:grid.x,v:0,yaw:0,st:0,br:false,tyre:1,damage:0,lift:0,out:0,
      startX:slot%2?-grid.x:grid.x,pace:[.835,.91,.979][level]-.003*slot+.033*Math.sin(slot*13.7),
      reaction:.12+.035*(2-level)+.14*((slot*7)%13)/13,lateral:0,pass:0}
    field.push(r);if(!self)bots.push(r)
  }
  const me=field[10]
  car.s=me.s;car.x=me.x
  function paint(){
    const rows=field.slice().sort(order)
    rows.forEach((r,i)=>{r.rank=i+1})
    report(rows,Math.min(laps,car.lap),time,finished)
    displayAt=time+.12
  }
  function drive(r,dt){
    if(r.retired||time<r.reaction)return
    const i=Math.floor(r.s),v=r.v,wet=car.wet||0
    slideStep(r,dt,wet)
    const pace=r.pace*(1-wet*.235)*(1+.012*Math.sin(r.distance*.006+r.slot))
    const look=wrap(i+Math.round(v*.16)),launch=clamp((r.distance+18)/135,0,1)
    let target=r.startX*(1-launch)+line[look]*launch
    const speedCap=car.limit[look]*pace
    r.drs=!car.raining&&inZone(r.s)&&v>32&&speedCap>v
    let desired=Math.min(speedCap,(r.drs?102:97)*Math.sqrt(pace))
    let ahead=null,gap=120,lo=-bound,hi=bound,behind=120
    const horizon=.95+.35*wet,clearance=2.07+Math.min(1,v/15)*(.41+.18*wet)
    // Reserve space for cars already alongside and for those closing from
    // behind. Estimate overlap at arrival, not just at the current station.
    for(const other of field){
      if(other===r||other.retired||other.pit)continue
      const ds=separation(other.s,r.s),dx=other.x-r.x
      if(ds>135||ds< -75)continue
      if(ds<0&&Math.abs(dx)<2.28)behind=Math.min(behind,-ds)
      const closing=v-other.v,arrival=clamp((Math.abs(ds)-5.5)/Math.max(.01,Math.sign(ds)*closing),0,horizon)
      const drift=clamp(other.lateral,-5,5)*Math.min(.48,arrival)
      const extra=other.self?Math.min(.5,v*.032):0
      if(ds>0&&ds<gap&&Math.min(Math.abs(dx),Math.abs(dx+drift))<clearance+extra){ahead=other;gap=ds}
      if(Math.abs(ds-closing*arrival)<8.5&&Math.abs(dx)>1.55&&!(v<2&&ds>4&&Math.abs(dx)<clearance)){
        const width=clearance+extra+Math.min(.8,Math.abs(other.yaw)*2)
        if(dx<0)lo=Math.max(lo,other.x+Math.max(0,drift)+width)
        else hi=Math.min(hi,other.x+Math.min(0,drift)-width)
      }
    }
    if(ahead){
      const closing=Math.max(0,v-ahead.v),margin=clearance+(ahead.self?.85:.43)
      const safe=7.3+v*(.115+.09*wet)+(ahead.self?2:0)
      if(gap<safe+Math.max(12,closing*1.65)&&time>=r.pass&&(closing>.3||gap<safe||ahead.v<2)){
        // Hold the chosen corridor through the pass. Avoid a dive into a
        // narrowing turn or into a car approaching in the adjacent lane.
        let best=Infinity
        for(const side of [-1,1]){
          const lane=clamp(ahead.x+side*margin,-bound,bound)
          if(lane<lo||lane>hi||Math.abs(lane-ahead.x)<clearance+.055)continue
          let cost=Math.abs(lane-target)+.45*Math.abs(lane-r.x)
          for(const o of field){
            if(o===r||o===ahead||o.pit||o.retired)continue
            const ds=separation(o.s,r.s),future=ds+(o.v-v)*horizon
            if(Math.min(ds,future)>gap+10||Math.max(ds,future)<-8)continue
            if(Math.abs(o.x+clamp(o.lateral*.32,-1,1)-lane)<clearance){
              if(Math.min(ds,future)<9&&Math.max(ds,future)>-7){cost=Infinity;break}
              cost+=12
            }
          }
          if(cost<best){best=cost;r.lane=lane;r.pass=time+1.35}
        }
      }
      const room=gap-safe-.23*closing
      const leader=Math.max(0,ahead.v)
      const follow=Math.min(leader+room*1.45,Math.sqrt(leader**2+2*(24-7*wet)*Math.max(0,room)))
      desired=Math.max(0,Math.min(desired,follow))
    }
    if(time<r.pass)target=r.lane
    // Leave a corridor for a late-braking player. Stay predictable if there
    // is no escape lane; never steer across the nose of an overtaking car.
    if(!me.pit&&!me.service){
      const back=separation(r.s,me.s),closing=me.v-v
      if(back>3&&closing>2&&back<8+closing*1.45){
        const future=me.x+clamp(me.lateral*.45,-1.6,1.6)
        const relative=r.x-future
        if(Math.abs(relative)<3.45){
          const away=Math.sign(relative)||-Math.sign(future)||1
          const lane=future+away*3.12
          if(lane>=lo&&lane<=hi)target=lane
          else if(Math.abs(relative)<.48&&back>7+closing*.6&&future-away*3.12>=lo&&future-away*3.12<=hi)target=future-away*3.12
        }
      }
    }
    target=lo<=hi?clamp(target,lo,hi):clamp((lo+hi)/2,-bound,bound)
    const accel=Math.min(12+.074*v,1080/Math.max(25,v))-.43-(r.drs?.00087:.00102)*v*v
    const emergency=ahead&&gap<9+Math.max(0,v-ahead.v)*.6
    if(r.slide)desired*=1-r.slide*.87
    r.v=Math.max(0,v+clamp(desired-v,-(emergency?42:32)*dt,Math.max(.4,accel)*pace*dt))
    r.br=r.v<v-.05
    const lateral=clamp((target-r.x)*3.3,-5.6,5.6)*Math.min(1,Math.max(r.v,time<r.pass||r.x<lo||r.x>hi?4:0)/9)
    r.lateral+=clamp(lateral-r.lateral,-dt*17,dt*17)
    let x=clamp(r.x+(r.lateral*(1-(r.slide||0))+(r.drift||0))*dt,-bound,bound)
    for(const other of field){
      if(other===r||other.retired||other.pit||Math.abs(separation(other.s,r.s))>6.1)continue
      const dx=r.x-other.x
      if(Math.abs(dx)>1.6&&Math.abs(x-other.x)<2.23&&Math.abs(x-other.x)<Math.abs(dx)&&!(v<2&&separation(other.s,r.s)>4)){
        x=r.x;r.lateral=0
      }
    }
    r.travel=Math.atan2(x-r.x,Math.max(6,r.v)*dt);r.x=x
    r.yaw=r.travel+(r.rotation||0)
    r.st=clamp(steeringCurve[i]*10+r.travel,-1,1)
    // A stopped car can be trapped at an angle after contact. Back clear of
    // its nose before steering around it, only when the rear is clear.
    if(v<.45&&gap<5.6&&behind>6.5)r.backUntil=time+1.15
    if(r.backUntil>time&&behind>6){r.v=Math.max(-3.2,v-dt*6);r.br=true}
    let ds=r.v*dt*Math.cos(r.travel)/clamp(1-steeringCurve[i]*x,.76,1.25)
    if(ahead&&!ahead.self&&ds>0&&gap<6.1&&Math.abs(ahead.x-x)<2.12){
      ds=Math.min(ds,Math.max(0,gap-5.55))
      r.v=Math.min(r.v,Math.max(0,ahead.v)+.1)
    }
    r.distance+=ds;r.s=wrap(timingLine+r.distance)
    if(r.distance>=goal&&r.finish==null)r.finish=time-(r.distance-goal)*dt/Math.max(.00001,ds)
    if(r.distance>goal+180)r.retired=true
  }
  function advance(dt){
    if(finished)return
    me.distance+=separation(car.s,me.s)
    Object.assign(me,{s:car.s,x:car.x,v:car.speed,yaw:car.yaw+(car.condition.rotation||0),travel:car.yaw-car.slipAngle,lateral:car.slip,pit:car.pit,service:car.service})
    carry+=dt
    while(carry>=.01){
      time+=.01;carry-=.01
      for(const r of bots)drive(r,.01)
      if(!me.pit&&!me.service){
        const now=time*1000
        for(const r of bots)if(!r.retired&&Math.abs(separation(r.s,me.s))<9){
          resolvePairs([[me.id,me,now],[r.id,r,now]],length,now,contacts,(id,hit)=>{
            if(id===me.id)impact(hit)
            else{
              startSlide(r,hit,r.v,car.wet)
              r.v=clamp(r.v+hit.dv,0,r.v+6);r.drift+=hit.dx*2.5;r.pass=0
            }
          })
        }
      }
    }
    if(car.lap>laps){finished=true;me.finish=time+carry;time=me.finish}
    if(finished||time>=displayAt)paint()
  }
  paint()
  return {bots,advance,get finished(){return finished}}
}
