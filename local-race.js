import {wrap,length,grid,roadHalf,clamp,timingLine,inZone,steeringCurve,pitCentre,pitEntry,ease,heading,angleDelta} from './track.js'
import {line} from './trajectory.js'
import {waterLift,pool,surfaceGrip,rainExposure} from './wet-grip.js'
import {snowGrip} from './snow-field.js'
import {tyres} from './tyres.js'
import {freshHeat,updateHeat} from './tyre-heat.js'
import {gridGap,localGridSize} from './standings.js'
import {resolvePairs} from './race-contact.js'
import {slideStep,startSlide} from './impact-motion.js'
import {capacity,powertrain,step,newCar,pitSpeed} from './drive.js'
import {groundForces} from './ground-contact.js'
import {heatDiscs} from './brakes.js'
import {launch as liftOff,flightStep} from './flight.js'
import {startingTyre,planStop,pitDrive,serviceBox} from './race-pits.js'
import {applyDamage,updateCondition,packCondition,limping,servicePlan} from './damage.js'
import {raceControl,regulatedDistance} from './race-control.js'

const names='KAI SOL RIO LEO JIN NOA TEA REN VIC ARI YUN ZEN IAN TOM LUZ MAX SAM BEN LEE'.split(' ')
const colors=['#ff3038','#2275ff','#ffaf07','#932fff','#24da63','#ff5baf','#00bbef','#dfef16','#e05d28','#8874ff','#26cfbd','#cc194b','#84baff','#fa7431','#8fea32','#c446e7','#f0ce8e','#055f46','#ec91a9']
function separation(a,b){
  const gap=a-b
  return gap>length/2?gap-length:gap< -length/2?gap+length:gap
}
const bound=roadHalf-1.22
const noPulse=()=>{}
const order=(a,b)=>a.finish!=null||b.finish!=null?(a.finish??Infinity)-(b.finish??Infinity):b.distance-a.distance

// Positions are measured continuously across the circuit seam. The first
// timing-line crossing starts lap one, and reversing really loses distance.
export function localRace(car,{laps,level,flags=false},report,impact){
  const plan=car.limit
  const field=[],bots=[],contacts=new Map(),goal=laps*length
  let time=0,displayAt=0,finished=false,carry=0
  for(let slot=0;slot<localGridSize;slot++){
    const self=slot===10,i=bots.length,distance=grid.s-timingLine-gridGap*slot
    const r={...newCar(),slot,self,trackLength:length,id:self?'me':'cpu'+slot,name:self?'나':names[i],color:self?'#ffffff':colors[i],
      distance,s:wrap(timingLine+distance),x:slot%2?-grid.x:grid.x,v:0,yaw:0,st:0,br:false,tyre:1,damage:0,lift:0,out:0,
      startX:slot%2?-grid.x:grid.x,style:slot%4,pedals:{gas:0,brake:0},contacts:0,divided:false,
      reaction:.13+.11*((slot*7)%13)/13,lateral:0,pass:0,stops:0,risk:((slot*17+3)%23)/22,
      energy:capacity,ersPower:0,coverUntil:0,nextCover:0,coverX:0}
    r.marks=new Float64Array(Math.ceil(goal/10)+1)
    r.lastSample=distance
    field.push(r)
    if(!self){
      r.raceLaps=laps
      r.tyre=startingTyre(r,car,goal)
      r.prev={s:r.s,x:r.x,yaw:0,st:0,v:0}
      r.pose={};r.neighbours=[];r.scanAt=0;r.scanS=r.s;r.strategyAt=0
      bots.push(r)
    }
  }
  const me=field[10]
  let director=flags?raceControl():null,controlClock=0
  function setFlags(enabled){
    if(enabled===!!director)return
    director=enabled?raceControl():null;controlClock=0;car.control=car.hazards=null
    for(const r of field)r.control=r.hazards=null
  }
  const byId=new Map(field.map(r=>[r.id,r])),packets=field.map(r=>[r.id,r,0]),nearby=[]
  car.s=me.s;car.x=me.x
  let lastPaint=0
  function paint(){
    const rows=field.slice().sort(order)
    me.tyre=tyres.indexOf(car.tyre)
    // Interpolate both cars at the same 10 m timing line. An overtake
    // invalidates the previous split until the new order crosses a line.
    rows.forEach((r,i)=>{
      r.rank=i+1
      const from=r.lastSample,to=r.distance,mark=Math.floor(to/10)
      for(let k=Math.max(0,Math.floor(from/10)+1);k<=mark&&k<r.marks.length;k++){
        r.marks[k]=lastPaint+(time-lastPaint)*(10*k-from)/(to-from)
      }
      r.lastSample=to
      const ahead=rows[i-1]
      const gap=r.finish!=null?r.finish-ahead?.finish:r.marks[mark]-ahead?.marks[mark]
      r.ahead=gap>=0&&ahead&&(r.finish!=null||ahead.marks[mark]>0)?Math.round(gap*1000):null
    })
    lastPaint=time
    car.rank=me.rank
    report(rows,Math.min(laps,car.lap),time,finished)
    displayAt=time+.12
  }
  function collide(id,hit){
    const r=byId.get(id)
    if(r.self){impact(hit);return}
    r.contacts++;r.speed=r.v
    applyDamage(r,hit.normal,hit.side,hit.along)
    startSlide(r,hit,r.v,car.wet)
    if(hit.wheel&&hit.along>-.3)liftOff(r,r.v,hit.normal,hit.side,hit.along,hit.ramp?'ramp':'hook')
    r.damage=packCondition(r.condition)
    r.v=clamp(r.v+hit.dv,0,r.v+6);r.drift+=hit.dx*2.5
    r.x=clamp(r.x+hit.dx*.42,-bound,bound)
    r.pass=r.coverUntil=0;r.nextCover=time+2
    if(r.slide)r.drs=false
  }
  function drive(r,dt){
    if(r.retired||time<r.reaction)return
    if(r.control?.hoist!=null){
      r.v=r.speed=0
      if(r.control.recover){
        const box=serviceBox(r.slot)
        r.stop={tyre:r.tyre,box,reason:'repair',startX:roadHalf};r.repair=servicePlan(r.condition,Math.max(.01,r.control.budget??0))
        r.distance=Math.max(0,Math.floor(r.distance/length))*length+box-timingLine
        r.s=box;r.x=pitCentre;r.yaw=r.lateral=0;r.pit=r.service=r.divided=true;r.control=null
        Object.assign(r.prev,{s:box,x:r.x,v:0,yaw:0})
      }
      return
    }
    const i=Math.floor(r.s),v=r.v,water=car.weather?.wet??car.wet??0
    const wet=car.weather?.field?.film(r.s,r.x,water)??water
    const rule=r.control
    if(rule)r.pass=r.coverUntil=r.backUntil=0
    if(!r.launched){
      r.tyre=startingTyre(r,car,goal)
      r.heat=freshHeat(tyres[r.tyre])
      r.launched=true
    }
    planStop(r,car,goal-r.distance)
    if(pitDrive(r,field,dt,car)){
      heatDiscs(r,Math.abs(r.v),dt,Math.max(0,(v-r.v)/dt),car.weather?.airTemp)
      return
    }
    flightStep(r,dt,v,r)
    if(r.land){
      const shock=r.land;r.land=0;r.v*=1-shock*.16;r.drift=(r.drift||0)*.42
      if(shock>.4)applyDamage(r,shock*13,r.air.side,r.air.along)
      r.damage=packCondition(r.condition)
    }
    if(r.air&&!r.air.settling){
      heatDiscs(r,Math.abs(v),dt,0,car.weather?.airTemp)
      r.v=Math.max(0,r.v-.0011*r.v*r.v*dt);r.br=false;r.st=0
      const prev=r.s
      r.x=clamp(r.x+((r.drift||0)+Math.sin(r.travel)*r.v)*dt,-bound,bound)
      progress(r,r.v*dt*Math.cos(r.travel),dt)
      r.travel-=angleDelta(heading(r.s)-heading(prev));r.yaw=r.travel+(r.rotation||0)
      return
    }
    const load=clamp(steeringCurve[i]*v*v/44,-1,1)
    r.load=load;r.condition.slide=r.slide||0
    r.wet=wet;r.sun=car.sun;r.rain=car.rain;r.weather=car.weather
    const winter=snowGrip(r,car.weather,tyres[r.tyre].code),risk=1-winter
    const thermal=updateHeat(r,tyres[r.tyre],v,dt)
    updateCondition(r,Math.max(0,v),dt,false,tyres[r.tyre]);r.damage=packCondition(r.condition)
    const code=tyres[r.tyre].code
    const lift=waterLift(r,r.s,r.x,v,car.rain,wet,code,load,dt)
    const grip=surfaceGrip(code,r.s,r.x,v,wet)*thermal*winter*(1-r.condition.gripLoss)*groundForces(r,Math.abs(v),dt).grip
    slideStep(r,dt,Math.max(wet,r.powder,r.ice),clamp(-(r.omega||0)*(.34+.26*level),-1,1))
    // Same free-air pace, racing line and steering limits on every difficulty.
    const margin=.195+.09*(1-r.risk)+risk*.48
    const look=wrap(i+Math.round(v*(.21+margin))),launch=clamp((r.distance+18)/135,0,1)
    const apex=wrap(i+Math.round(Math.max(0,v)*.298))
    let target=r.startX*(1-launch)+line[apex]*launch
    if(rule?.lane!=null)target=rule.lane
    const scale=Math.sqrt(grip)
    let speedCap=plan[look]*scale
    if(car.rain>.28&&wet>.25&&v>40){
      // Avoid a deeper stream of water when a neighbouring line is clear.
      const probe=wrap(i+Math.round(v*.64))
      const water=pool(probe,target)*rainExposure(probe,target)
      if(water>.4){
        const shift=1.45*wet
        const drier=pool(probe,target-shift)<pool(probe,target+shift)?-shift:shift
        if(pool(probe,target+drier)<water-.075)target+=drier*(.45+.25*level)
        speedCap*=1-(water-.4)*wet*.185
      }
    }
    speedCap*=1-.46*lift
    let desired=speedCap
    let ahead=null,gap=120,lo=-bound,hi=bound,behind=120
    let challenger=null,backGap=44,alongside=false,duel=false,evade=false
    const horizon=1.24+.21*level+.35*wet,clearance=2.16+Math.min(1,v/15)*(.41+.23*wet-.08*r.risk)
    const curve=steeringCurve[i],rate=v/clamp(1-curve*r.x,.76,1.25)
    const lateralBrake=Math.max(5,grip*16*(1-.28*Math.abs(load)))
    const stopX=r.x+r.lateral*Math.abs(r.lateral)/(2*lateralBrake)
    // Reserve space for cars already alongside and for those closing from
    // behind. Estimate overlap at arrival, not just at the current station.
    // Broad phase only: at 2 × 102 m/s relative speed neither car can
    // traverse the extra 25 m in 80 ms. Contacts still use every 10 ms pose.
    if(time>=r.scanAt||Math.abs(separation(r.s,r.scanS))>12){
      r.scanAt=time+.07+.002*(r.slot%5);r.scanS=r.s
      const list=r.neighbours;list.length=0
      for(const o of field)if(o!==r&&!o.retired){
        const d=separation(o.s,r.s)
        if(d>=-101&&d<=161)list.push(o)
      }
    }
    for(const other of r.neighbours){
      if(other===r||other.retired||other.pit)continue
      const ds=separation(other.s,r.s),dx=other.x-r.x
      if(ds>135||ds< -75)continue
      if(ds<0&&Math.abs(dx)<2.28)behind=Math.min(behind,-ds)
      if(Math.abs(ds)<8.5)alongside=true
      if(!rule&&!other.self&&v>21&&Math.abs(ds)<12&&Math.abs(dx)<4.5&&(r.pass>time||other.pass>time))duel=true
      if(ds<0&&-ds<backGap&&Math.abs(dx)<4.6&&other.v>v+.6){
        challenger=other;backGap=-ds
      }
      // Inner and outer cars cover different amounts of centreline per
      // second. Reserve the swept width before either nose turns in.
      const closing=rate-other.v/clamp(1-curve*other.x,.76,1.25)
      const arrival=clamp((Math.abs(ds)-5.5)/Math.max(.01,Math.sign(ds)*closing),0,horizon)
      const drift=clamp(other.lateral,-5,5)*Math.min(.44,arrival)
      const extra=other.self?Math.min(.5,v*.032):0
      const width=clearance+extra+Math.min(.84,(Math.abs(other.yaw)+Math.abs(r.yaw))*1.8)
      const lateralGap=Math.sign(dx)*(other.x+drift-stopX)
      if(ds>0&&ds<gap&&Math.min(Math.abs(dx),lateralGap)<width){ahead=other;gap=ds}
      if(Math.abs(ds-closing*arrival)<9.5&&Math.abs(dx)>1.55&&!(v<2&&ds>4&&Math.abs(dx)<clearance)){
        const incursion=clamp(other.lateral*.18,-.65,.65)
        const edge=dx<0?other.x+Math.max(0,drift,incursion)+width:other.x+Math.min(0,drift,incursion)-width
        if(dx<0)lo=Math.max(lo,edge)
        else hi=Math.min(hi,edge)
        if(dx<0?stopX<edge:stopX>edge){
          evade=true
          // If a third car or the boundary closes the lane, the trailing
          // car yields instead of diving across the neighbour's front axle.
          if(ds>1&&ds<14&&Math.abs(dx)<width+.3&&(lo>hi||lateralGap<2.06)){
            desired=Math.min(desired,Math.max(0,other.v-2.5+Math.max(0,ds-6)*1.3))
          }
        }
      }
    }
    const approach=wrap(i+Math.round(22+v*.85))
    const bend=steeringCurve[approach],inside=Math.sign(bend)
    const brakingZone=plan[approach]*scale<v-3
    if(ahead){
      const closing=Math.max(0,v-ahead.v),margin=clearance+(ahead.self?.87:.59)
      const safe=7.25+v*(.145-.026*level+.11*wet+.24*risk-.022*r.risk)+(ahead.self?2:0)
      // Predict braking while the leader is still decelerating, including
      // player inputs. Start looking for a free lane before losing the tow.
      // Don't amplify a light brake tap into a full-field concertina.
      const leaderBrake=ahead.br?Math.min(6,Math.max(0,ahead.v)*.16,(ahead.brake??1)*4.8+closing*.14):0
      if((time>=r.strategyAt||gap<safe)&&(!rule||rule.pass||ahead.disabled||ahead.v<1.3)&&gap<safe+Math.max(15+level*3,closing*(1.85+.19*level))&&time>=r.pass&&(closing>.3||gap<safe||ahead.v<2)){
        // Hold the chosen corridor through the pass. Avoid a dive into a
        // narrowing turn or into a car approaching in the adjacent lane.
        r.strategyAt=time+.045+.22*risk
        let best=Infinity
        for(let side=-1;side<=1;side+=2){
          const futureX=ahead.x+clamp(ahead.lateral*clamp((gap-5)/Math.max(1,closing),0,.48),-1.25,1.25)
          const lane=clamp(futureX+side*margin,-bound,bound)
          if(lane<lo||lane>hi||Math.abs(lane-ahead.x)<clearance+.055)continue
          if(side*(lane-futureX)<clearance)continue
          // Weigh the exit and the time needed to move clear before braking.
          const shift=Math.abs(lane-r.x),eta=(gap-5.5)/Math.max(.1,closing)
          let cost=.63*Math.abs(lane-target)+.48*shift+.52*Math.abs(lane-line[approach])
          // An inside dive, switchback, early exit and a tow all value a
          // different gap. Compare where the cars will be after turn-in.
          const exit=wrap(approach+Math.round(25+v*.78))
          if(r.style===0&&inside)cost+=side===inside?-1.8:1.4
          if(r.style===1&&brakingZone)cost+=side===inside?2.2:-1.35
          if(r.style===2)cost+=.85*Math.abs(lane-line[exit])
          if(r.style===3)cost+=.5*shift-.34*side*Math.sign(ahead.lateral)
          cost+=level*.14*Math.abs(lane-line[exit])
          if(eta<shift/5+.22)cost+=5
          if(Math.abs(bend)>.002)cost+=side===inside?-.85:1.1
          if(brakingZone&&gap>safe&&side!==inside)cost+=4
          for(const o of field){
            if(o===r||o===ahead||o.pit||o.retired)continue
            const ds=separation(o.s,r.s),future=ds+(o.v-v)*horizon
            if(Math.min(ds,future)>gap+10||Math.max(ds,future)<-8)continue
            const planned=o.pass>time?o.lane:o.coverUntil>time?o.coverX:o.x
            const end=o.x+clamp(o.lateral*.38+(planned-o.x)*.4,-1.65,1.65)
            if(lane>Math.min(o.x,end)-clearance&&lane<Math.max(o.x,end)+clearance){
              if(Math.min(ds,future)<9&&Math.max(ds,future)>-7){cost=Infinity;break}
              cost+=12
            }
          }
          if(cost<best){best=cost;r.lane=lane;r.pass=time+clamp(eta+.42,1.15,2.35);r.attackSide=side}
        }
      }
      const escaping=r.pass>time&&r.lane>=lo&&r.lane<=hi&&Math.abs(r.lane-ahead.x)>clearance&&
        Math.abs(r.x-ahead.x)>1.5&&r.lateral*(r.x-ahead.x)>0
      const room=gap-(escaping?Math.max(7,safe*.63):safe)-(.26+wet*.1)*closing
      const leader=Math.max(0,ahead.v-(escaping?0:leaderBrake))
      const follow=Math.min(leader+room*1.45,Math.sqrt(leader**2+2*(24-7*wet)*Math.max(0,room)))
      desired=Math.max(0,Math.min(desired,follow))
    }
    // Commit to one early cover, never chase the attacker's second move.
    // The overlap constraint below always outranks the planned lane.
    if(!rule&&launch===1&&challenger&&time>=r.nextCover&&time>=r.pass&&!r.slide&&!alongside&&
       v>24&&gap>24&&backGap>10&&backGap<16+.3*v&&!brakingZone&&Math.abs(steeringCurve[i])<.0035){
      const closing=challenger.v-v,arrival=(backGap-6)/closing
      if(arrival>1.1+wet*.4&&arrival<4.5){
        r.nextCover=time+6.5
        const tendency=((r.slot*37+Math.floor(r.distance/180)*19+challenger.slot*11)%100)/100
        const intent=challenger.x+clamp(challenger.lateral*(.34+.08*level),-1.35,1.35)
        const cover=Math.abs(intent-r.x)>.65?intent:r.x+1.6*(Math.abs(bend)>.001?inside:Math.sign(-r.x)||1)
        const lane=clamp(cover,r.x-2.45,r.x+2.45)
        if(tendency<.29+level*.26+.1*(r.risk-.5)-.19*wet&&lane>=lo&&lane<=hi){
          r.coverX=lane;r.coverUntil=time+Math.min(3.1,arrival+.25)
        }
      }
    }
    if(time<r.pass&&(lo>hi||r.lane<lo-.45||r.lane>hi+.45)&&!alongside)r.pass=0
    const attacking=time<r.pass
    if(attacking||alongside||brakingZone||r.slide||gap<13)r.coverUntil=0
    const defending=time<r.coverUntil
    if(r.stop){
      const left=pitEntry-r.s
      target+=(bound-target)*ease((310-left)/225)
      desired=Math.min(desired,Math.sqrt(pitSpeed**2+Math.max(0,left-18)*34*grip))
    }else if(attacking)target=r.lane
    else if(defending)target=r.coverX
    // Leave a corridor for a late-braking player. Stay predictable if there
    // is no escape lane; never steer across the nose of an overtaking car.
    if(!rule&&!me.pit&&!me.service&&!defending){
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
    if(lo>hi&&ahead&&gap<15){
      desired=Math.min(desired,Math.max(0,ahead.v-3))
      evade=true
    }
    target=lo<=hi?clamp(target,lo,hi):clamp((lo+hi)/2,-bound,bound)
    // Keep a stopped player's lane clear through the entire pass. An
    // earlier pass target can otherwise steer us back into it on exit.
    const obstacle=separation(me.s,r.s)
    if(!me.pit&&!me.service&&Math.abs(me.v)<2&&obstacle> -7&&obstacle<10+v*1.6){
      const side=me.x>bound-3.1?-1:me.x<3.1-bound?1:Math.sign(r.x-me.x)||1
      const lane=me.x+side*3.05
      if(lane>=lo&&lane<=hi)target=side>0?Math.max(target,lane):Math.min(target,lane)
      if(obstacle>5&&Math.abs(r.x-me.x)<2.4)desired=Math.min(desired,Math.sqrt(64*(obstacle-5)))
    }
    const traction=grip*(1-.55*lift)
    const emergency=evade||ahead&&gap<9+Math.max(0,v-ahead.v)*.72
    if(r.slide)desired*=1-r.slide*.87
    const exit=r.energy>capacity*(r.distance>goal-1100?0:.33+.08*r.style)&&
      v>35&&v<78&&gap>23&&plan[wrap(i+150)]>v+12&&Math.abs(load)<.52
    if(rule)desired=Math.min(desired,rule.cap)
    r.boost=!rule&&!r.stop&&(attacking||defending||exit)&&!brakingZone&&!r.slide&&lift<.06&&v>14&&desired>v+1
    r.drs=!rule&&!r.stop&&!car.raining&&inZone(r.s)&&v>8&&desired>v-.2
    const pedals=r.pedals,error=v-desired
    pedals.brake=clamp((error+.15)*(emergency?.55:.21),0,1)
    pedals.gas=clamp(1-error*.68,0,1)
    r.speed=Math.max(0,r.v);r.wet=wet;r.raining=car.raining;r.grip=traction;r.slip=r.lateral
    r.condition.slide=r.slide||0;r.condition.aqua=r.aqua||0
    // Five identical drivetrain steps per decision, including shifts, hills,
    // damage, DRS lockouts, the torque budget and the 3 MJ battery.
    for(let n=0;n<5;n++)powertrain(r,pedals,i,r.speed,false,noPulse,false)
    r.v=r.speed;r.br=r.braking
    // Interrupt a committed pass as soon as the reserved corridor closes.
    if(!duel||r.stop||evade||r.chosenX<lo||r.chosenX>hi||time>=(r.reactAt||0)){
      r.chosenX=target;r.reactAt=duel?time+.065+.035*r.risk+.015*(2-level):0
    }
    const lateral=clamp((r.chosenX-(evade?stopX:r.x))*3.65-.48*(r.drift||0),-5.9,5.9)*Math.min(1,Math.max(r.v,time<r.pass||r.x<lo||r.x>hi?4:0)/9)
    const response=dt*18.55*traction*(1-.32*r.brake-.18*Math.abs(load))
    r.lateral+=clamp(lateral-r.lateral,-response,response)
    // When two cars turn in side by side, trail braking can run the inside
    // car wide: it cannot instantly move back to the reserved corridor.
    const understeer=duel?Math.max(0,Math.abs(load)+r.brake*.72-traction)*load*(2.1+1.6*r.risk):0
    let x=clamp(r.x+(r.lateral*(1-(r.slide||0))+(r.drift||0)-understeer)*dt,-bound,bound)
    if(!me.pit&&Math.abs(obstacle)<=6.1){
      const dx=r.x-me.x
      if(Math.abs(dx)>1.6&&Math.abs(x-me.x)<2.23&&Math.abs(x-me.x)<Math.abs(dx)&&!(v<2&&obstacle>4)){
        x=r.x;r.lateral=0
      }
    }
    r.travel=Math.atan2(x-r.x,Math.max(6,r.v)*dt);r.x=x
    r.yaw=r.travel+(r.rotation||0)
    r.st=clamp(steeringCurve[i]*10+r.travel,-1,1)
    // A stopped car can be trapped at an angle after contact. Back clear of
    // its nose before steering around it, only when the rear is clear.
    if(!rule&&v<.45&&gap<5.6&&behind>6.5)r.backUntil=time+1.15
    if(r.backUntil>time&&behind>6){r.v=Math.max(-3.2,v-dt*6);r.br=true}
    const ds=regulatedDistance(r,r.v*dt*Math.cos(r.travel)/clamp(1-steeringCurve[i]*x,.76,1.25),dt)
    progress(r,ds,dt)
  }
  function progress(r,ds,dt){
    r.distance+=ds;r.s=wrap(timingLine+r.distance)
    if(r.distance>=goal&&r.finish==null)r.finish=time-(r.distance-goal)*dt/Math.max(.00001,ds)
    if(r.distance>goal+180)r.retired=true
  }
  function advance(dt){
    if(finished)return
    if(me.recovery!==(car.recovery||0)){
      me.recovery=car.recovery||0
      me.distance=(car.lap-1)*length+car.s-timingLine
      me.lastSample=me.distance
      me.marks.fill(0,Math.max(0,Math.ceil(me.distance/10)))
    }else me.distance+=separation(car.s,me.s)
    Object.assign(me,{s:car.s,x:car.x,v:car.speed,br:car.braking,brake:car.brake,yaw:car.yaw+(car.condition.rotation||0),travel:car.yaw-car.slipAngle,lateral:car.slip||car.speed*Math.sin(car.yaw-car.slipAngle),pit:car.pit,service:car.service,air:car.air})
    carry+=dt
    while(carry>=.01){
      time+=.01;carry-=.01
      if(director){
        controlClock+=.01
        if(controlClock>=.02){
          me.hazards=car.hazards;me.disabled=limping(car.condition)
          for(const bot of bots)bot.disabled=limping(bot.condition)
          director.step(controlClock,field,car);controlClock=0;car.control=me.control
        }
      }
      for(const r of bots){
        const p=r.prev
        p.s=r.s;p.x=r.x;p.yaw=r.yaw;p.st=r.st;p.v=r.v
        drive(r,.01)
        car.weather?.field?.wheels(r,r.s-1.58,r.x,r.v,.01,car.weather)
      }
      const now=time*1000
      nearby.length=0
      for(const p of packets)if(!p[1].retired&&!p[1].pit){p[2]=now;nearby.push(p)}
      resolvePairs(nearby,length,now,contacts,collide)
    }
    if(car.lap>laps){finished=true;me.finish=time+carry;time=me.finish}
    if(finished||time>=displayAt)paint()
  }
  // Render between the last two 100 Hz steps, keeping the contact state
  // untouched. Compensate the extra 8 ms of distance vs the player's pose.
  function sample(r){
    const p=r.prev,o=r.pose,t=carry/.01
    o.v=p.v+(r.v-p.v)*t
    o.s=wrap(p.s+separation(r.s,p.s)*t+(.01-step)*o.v*Math.cos(r.travel||0))
    o.x=p.x+(r.x-p.x)*t
    o.yaw=p.yaw+Math.atan2(Math.sin(r.yaw-p.yaw),Math.cos(r.yaw-p.yaw))*t
    o.st=p.st+(r.st-p.st)*t
    return o
  }
  paint()
  return {laps,bots,advance,sample,setFlags,paint,get flags(){return director?.state},get finished(){return finished}}
}
