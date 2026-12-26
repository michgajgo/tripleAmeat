import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,capacity,changeTyres,fitTyres,newCar,step,toggleDRS,toggleBoost,updateSurface,rivalImpact} from '../drive.js'
import {applyDamage,updateCondition,limping,limpSpeed} from '../damage.js'
import {teamBox,pitCentre,targetHalf,inPitBox} from '../track.js'
import {grid,timingLine,pitStart,pitWallStart,pitWallEnd,angleDelta,heading,wrap,clamp,at,ease,steeringCurve,length} from '../track.js'
import {gridLine,line} from '../trajectory.js'
import {tyres} from '../tyres.js'
import {updateHeat} from '../tyre-heat.js'

test('Outside load and front braking heat individual treads; rain and stopping cool the rubber',()=>{
  const car=newCar()
  Object.assign(car,{load:.78,brake:.71,accel:-21})
  for(let i=0;i<4000;i++)updateHeat(car,car.tyre,48,step)
  const [fl,fr,rl,rr]=car.heat.tread
  assert.ok(fl>fr&&rl>rr&&fl>rl&&fl>car.heat.core[0])
  car.load=car.brake=car.accel=0;car.wet=1
  for(let i=0;i<4000;i++)updateHeat(car,car.tyre,60,step)
  assert.ok(car.heat.tread[0]<fl-8)
  const warm=car.heat.tread[0]
  for(let i=0;i<8000;i++)updateHeat(car,car.tyre,0,step)
  assert.ok(car.heat.tread[0]<warm)
})

test('Heat changes real grip and wear, and only a completed pit stop fits a warm new set',()=>{
  function run(t){
    const c=Object.assign(newCar(),{s:1500,x:0,speed:57,timed:true,release:false})
    c.heat.tread.fill(t);c.heat.core.fill(t)
    for(let i=0;i<250;i++)advance(c,{gas:0,steer:0,brake:.54},{autoBrake:false},()=>{},()=>{})
    return c
  }
  const cold=run(40),ideal=run(90),hot=run(138)
  assert.ok(cold.speed>ideal.speed+1&&hot.speed>ideal.speed+1)
  assert.ok(hot.condition.rubber[0]<ideal.condition.rubber[0])
  changeTyres(hot,tyres[4]);assert.ok(hot.heat.tread[0]>120)
  Object.assign(hot,{pit:true,service:true,s:hot.box,x:17,speed:0})
  fitTyres(hot,hot.tyre,3)
  assert.equal(hot.tyre.code,'W')
  assert.ok(hot.heat.tread.every(t=>t===tyres[4].blanket))
  assert.deepEqual(hot.heat.tread,hot.heat.core)
})

const gas={steer:0,gas:1,brake:0},brake={steer:0,gas:0,brake:1},coast={steer:0,gas:0,brake:0}
// Pedal and steering inputs like a driver who only holds the throttle and steers
// toward the visible line. Braking into corners comes from the car itself.
function driver(c){
  const v=c.speed,i=Math.floor(c.s)
  let steer=0
  if(!c.pit&&v>2){
    const target=Math.round(wrap(c.s+clamp(6.4+.304*v,7,37)))%length
    const from=at(c.s,c.x),dest=at(target,c.launch?gridLine(target,true):line[target])
    const dx=dest.x-from.x,dz=dest.z-from.z,yaw=heading(c.s)+c.yaw
    const bend=Math.min(1,Math.abs(steeringCurve[target])*265+Math.abs(steeringCurve[i])*147)
    const range=clamp(.4/(1+v*v*.00095),.045,.4)
    steer=clamp(Math.atan(7.16*(dz*Math.cos(yaw)-dx*Math.sin(yaw))/Math.max(18,dx*dx+dz*dz))/range,-1,1)*(.60+.35*bend)*ease((v-2)/7)
  }
  return {gas:1,steer,brake:0}
}
function session(options={precision:true}){
  const car=newCar(),laps=[]
  function drive(input,seconds,until){
    for(let i=0;i<seconds/step;i++){
      advance(car,typeof input==='function'?input(car):input,options,time=>laps.push(time),()=>{})
      if(until?.(car))return
    }
    if(until)assert.fail(`Condition not reached after ${seconds}s, position ${car.s}`)
  }
  return {car,laps,drive}
}

test('Boost stays selected through braking, coasting and reverse without recharging',()=>{
  const normal=session(),hybrid=session(),c=hybrid.car
  toggleBoost(c);hybrid.drive(coast,.5)
  assert.equal(c.energy,capacity)
  hybrid.drive(gas,2);normal.drive(gas,2)
  assert.ok(c.speed>normal.car.speed+5);assert.ok(c.energy<capacity)
  const stored=c.energy
  hybrid.drive(coast,.4);hybrid.drive(brake,.18)
  assert.deepEqual([c.energy,c.boost,c.ersPower],[stored,true,0])
  hybrid.drive(gas,.7);assert.ok(c.energy<stored&&c.ersPower>0)
  hybrid.drive(brake,2,c=>c.speed===0)
  const stopped=c.energy
  hybrid.drive(brake,1);assert.equal(c.energy,stopped);assert.equal(c.gear,-1)
  assert.equal(c.boost,true);toggleBoost(c);toggleBoost(c);assert.equal(c.boost,false)
})

test('Only completed pit service replaces an empty pack and resets the boost switch',()=>{
  const {car:c,drive}=session()
  c.energy=50;toggleBoost(c);drive(gas,.5);drive(brake,.15)
  changeTyres(c,tyres[2]);fitTyres(c,c.tyre,2)
  assert.deepEqual([c.energy,c.ersPower,c.boost],[0,0,true])
  Object.assign(c,{s:c.box,x:17,pit:true,release:false})
  drive(gas,.1);assert.ok(c.service);assert.equal(c.energy,0)
  fitTyres(c,c.tyre,2);drive(gas,.25)
  assert.deepEqual([c.energy,c.ersPower,c.boost],[capacity,0,false])
  Object.assign(c,{s:1300,x:0,speed:60,pit:false,limiter:false})
  drive(gas,.25);assert.equal(c.energy,capacity)
  toggleBoost(c);drive(gas,.25);assert.ok(c.ersPower>0&&c.energy<capacity)
})

test('Continuous boost empties the short pack before a Spa lap ends',()=>{
  const {car,laps,drive}=session()
  toggleBoost(car);drive(driver,125,()=>laps.length===1)
  assert.ok(car.boost&&car.energy===0&&car.ersPower===0,`Charge at finish: ${car.energy/capacity}`)
})

test('Boost wins a rolling sprint and stops spending after manual switch-off',()=>{
  const a=session(),b=session()
  for(const {car} of [a,b])Object.assign(car,{s:1300,x:0,speed:60,release:false,gas:1,gear:5})
  toggleBoost(a.car);a.drive(gas,1.5);b.drive(gas,1.5)
  assert.ok(a.car.s>b.car.s+3&&a.car.speed>b.car.speed+4)
  toggleBoost(a.car);const left=a.car.energy;a.drive(gas,.5);assert.equal(a.car.energy,left)
})

test('Low speed launch is predictable with any fresh tyre and the chassis settles after braking',()=>{
  const response=(tyre,wet)=>{
    const {car,drive}=session();car.wet=wet;changeTyres(car,tyre)
    drive(gas,1);assert.ok(car.pitch>0)
    const v=car.speed
    drive(brake,.18);assert.ok(car.pitch<0)
    drive(coast,1.5);assert.ok(Math.abs(car.heaveRate)<.01)
    return v
  }
  const dry=response(tyres[1],0),wet=response(tyres[1],1)
  assert.ok(dry>wet)
  for(const tyre of tyres){
    assert.equal(response(tyre,0),dry)
    assert.equal(response(tyre,1),wet)
  }
})

test('Dry slicks and grooved tyres trade places as the braking zone fills with water',()=>{
  function stop(tyre,wet){
    const car=Object.assign(newCar(),{s:1450,x:0,release:false,tyre,wet,speed:65})
    for(let i=0;i<3000&&car.speed>1;i++)advance(car,brake,{autoBrake:false},()=>{},()=>{})
    assert.ok(car.speed<=1&&car.progress>0)
    return car.progress
  }
  const [soft,medium,hard,inter,full]=tyres
  assert.ok(stop(soft,0)<stop(medium,0)&&stop(medium,0)<stop(hard,0))
  assert.ok(stop(inter,.5)<stop(full,.5)&&stop(inter,.5)<stop(medium,.5))
  assert.ok(stop(full,1)<stop(inter,1)&&stop(inter,1)<stop(soft,1))
})

test('Power on a loaded wet axle produces wheel slip and consumes rear rubber',()=>{
  function exit(steer){
    const car=Object.assign(newCar(),{s:1450,x:0,speed:24,wet:1,release:false})
    const tick=input=>advance(car,input,{autoBrake:false},()=>{},()=>{})
    for(let i=0;i<145;i++)tick({...gas,steer})
    const slip=car.wheelSlip,speed=car.speed,wear=2-car.condition.rubber[2]-car.condition.rubber[3]
    for(let i=0;i<500;i++)tick(coast)
    assert.ok(car.wheelSlip<.003)
    return {slip,speed,wear}
  }
  const straight=exit(0),corner=exit(1)
  assert.ok(corner.slip>straight.slip+.1&&corner.speed<straight.speed&&corner.wear>straight.wear)
})

test('Only a sharp pedal application on a dry moving car creates a front lock-up puff',()=>{
  const lock=({wet=0,speed=36,feather=false,raining=false}={})=>{
    const {car,drive}=session()
    Object.assign(car,{wet,speed,release:false,raining})
    const peaks=[]
    for(let i=0;i<150;i++){
      drive({...brake,brake:feather?Math.min(1,i/120):1},step)
      if(i===0&&speed>0){
        assert.notEqual(car.spin,0)
        if(car.lockSmoke===1)assert.equal(car.frontSpin,0)
        else assert.equal(car.frontSpin,car.spin)
      }
      peaks.push(car.lockSmoke)
    }
    return {peak:Math.max(...peaks),end:car.lockSmoke}
  }
  assert.deepEqual(lock(),{peak:1,end:0})
  assert.equal(lock({wet:.75}).peak,0)
  assert.equal(lock({raining:true}).peak,0)
  assert.equal(lock({speed:0}).peak,0)
  assert.equal(lock({feather:true}).peak,0)
})

test('Rain immediately closes an open wing; clearing rain never reopens it automatically',()=>{
  const {car,drive}=session()
  drive(gas,1.2);assert.ok(car.eligible);toggleDRS(car);assert.ok(car.drs)
  for(const [weather,rain] of [['rain',0],['storm',1],['cloudy',.35]]){
    updateSurface(car,{weather,rain,wet:.6})
    assert.ok(!car.drs&&!car.eligible)
    drive(gas,.12);toggleDRS(car);assert.ok(!car.drs&&!car.eligible)
  }
  updateSurface(car,{weather:'clear',rain:0,wet:.38})
  drive(gas,.06);assert.ok(car.eligible&&!car.drs)
  toggleDRS(car);assert.ok(car.drs)
})

test('The grid holds on medium tyres and does not enter the pit lane on its own',()=>{
  const {car,drive}=session()
  fitTyres(car,tyres[0],3)
  drive({...coast,steer:1},1)
  assert.ok(car.steer>.95)
  assert.deepEqual([car.s,car.x,car.speed,car.elapsed,car.tyre.code],[grid.s,grid.x,0,0,'M'])
  drive(gas,3,c=>c.s>timingLine-5)
  assert.equal(car.pit,false)
})

test('Brake detent, reverse and a forward recross do not create a short lap',()=>{
  const {car,laps,drive}=session()
  drive(gas,1.8);assert.ok(car.timed)
  drive(brake,2,c=>c.speed===0)
  drive(brake,.3);assert.equal(car.speed,0);assert.notEqual(car.gear,-1)
  drive(brake,5,c=>c.s<timingLine-2)
  assert.equal(car.gear,-1);assert.ok(car.speed<0)
  const time=car.elapsed
  drive(gas,3,c=>c.s>timingLine+2)
  assert.ok(car.speed>0&&car.gear>0);assert.ok(car.elapsed>time)
  assert.equal(car.lap,1);assert.equal(laps.length,0)
})

test('Steering is never automatic: a released wheel holds the heading',()=>{
  const {car,drive}=session()
  const initial=heading(car.s)
  drive(gas,9,c=>c.s>195&&c.s<230)
  assert.ok(Math.abs(angleDelta(initial-heading(car.s)-car.yaw))<.00001)
  assert.equal(car.steer,0)
  drive({...gas,steer:-1},.4)
  assert.ok(car.turnRate<-.1)
})

test('The car brakes itself before a corner and keeps the driver steering',()=>{
  const {car,drive}=session({precision:false})
  let hairpin=Infinity,maxX=0
  drive(gas,80,c=>{
    maxX=Math.max(maxX,Math.abs(c.x))
    if(c.s>210&&c.s<275)hairpin=Math.min(hairpin,c.speed*3.6)
    return c.s>280&&c.s<300
  })
  assert.ok(hairpin<110,`Hairpin entry ${hairpin} km/h`)
  assert.ok(car.speed>0)
})

test('Corner assist can be switched during the lap independently of the line and manual braking',()=>{
  const options={autoBrake:false,line:true}
  const {car,drive}=session(options)
  Object.assign(car,{s:205,x:0,speed:62,gear:4,gas:1,release:false})
  drive(gas,.05)
  assert.equal(car.brake,0)
  assert.ok(car.speed>62)
  options.autoBrake=true
  options.line=false
  drive(gas,.05)
  assert.ok(car.braking)
  const assisted=car.brake
  options.autoBrake=false
  drive(gas,.05)
  assert.ok(car.brake<assisted)
  drive(brake,.08)
  assert.ok(car.brake>assisted)
})

test('Manual controls reach 270 on approach and about 350 on a long straight, with more speed under DRS',()=>{
  for(const drs of [false,true]){
    const {drive,laps}=session({precision:false})
    let peak=0,approach=0,maxX=0,hairpin=Infinity
    drive(driver,150,c=>{
      if(drs&&c.eligible&&!c.drs)toggleDRS(c)
      maxX=Math.max(maxX,Math.abs(c.x));peak=Math.max(peak,c.speed*3.6)
      if(c.s>750&&c.s<860)approach=Math.max(approach,c.speed*3.6)
      if(c.s>210&&c.s<275)hairpin=Math.min(hairpin,c.speed*3.6)
      return c.lap===2
    })
    assert.ok(approach>=270&&hairpin<110)
    assert.ok(drs?peak>=362&&peak<=374:peak>=348&&peak<=360,`Peak: ${peak} km/h (DRS: ${drs})`)
    assert.ok(maxX<6.2);assert.equal(laps.length,1);assert.ok(laps[0]>88&&laps[0]<105)
  }
})

test('Driving into the team box stops the car once, service counts time and the exit is limited',()=>{
  const {car,drive,laps}=session({precision:false})
  car.release=false;car.timed=true;car.pit=true;car.x=pitCentre;car.s=pitStart;car.speed=0
  drive(coast,.5,c=>c.service)
  assert.deepEqual([car.s,car.speed,car.tyre.code,car.limiter],[pitStart,0,'M',true])
  const elapsed=car.elapsed
  fitTyres(car,tyres[4],3.5);drive(brake,.25);drive(coast,1.75)
  assert.equal(car.s,pitStart);assert.equal(car.gear,1)
  assert.equal(car.tyre.code,'W');assert.equal(car.speed,0)
  assert.ok(Math.abs(car.elapsed-elapsed-5.5)<.001)
  let max=0
  drive(gas,22,c=>{if(c.limiter)max=Math.max(max,c.speed);return !c.pit})
  assert.ok(max<=100/3.6&&max>26)
  assert.equal(car.fitted,2)
  assert.equal(laps.length,0)
})

test('Wear follows loaded wheels, compound and braking, and cannot be reset from the HUD',()=>{
  function run(index){
    const c=newCar();changeTyres(c,tyres[index]);c.brake=.7;c.load=.8
    for(let i=0;i<3000;i++)updateCondition(c,50,.04,false)
    return c
  }
  const soft=run(0),hard=run(2),d=soft.condition
  assert.ok(d.rubber[0]<d.rubber[1]&&d.rubber[0]<d.rubber[2]);assert.ok(d.gripLoss>hard.condition.gripLoss)
  const before=[...d.rubber];changeTyres(soft,tyres[2]);assert.deepEqual(d.rubber,before)
  d.rubber[0]=.000001;updateCondition(soft,40,step,false)
  assert.equal(d.flat,1);assert.ok(d.pull<0);assert.equal(limping(d),false)
})

test('A wreck slows down without teleporting and can reverse and drive back under its own power',()=>{
  const {car:c,drive,laps}=session()
  Object.assign(c,{s:1800,box:teamBox(9),speed:42,timed:true,release:false,elapsed:62,drs:true})
  const hit={side:-1,along:-1,normal:32,dx:.3,force:1,spin:.5,dv:-6}
  rivalImpact(c,hit);rivalImpact(c,hit)
  assert.equal(c.drs,false);assert.equal(c.condition.broken,4|32)
  assert.deepEqual(c.condition.fragments.map(f=>f.index).sort(),[2,5]);assert.ok(limping(c.condition))
  drive(gas,3);assert.ok(c.speed>0&&c.speed<=limpSpeed);assert.ok(c.s>1800&&c.s<1900)
  c.condition.body=0
  drive(brake,6,c=>c.speed<-.5);assert.equal(c.gear,-1)
  drive(gas,4,c=>c.speed>1);assert.ok(c.timed&&c.elapsed>65&&!c.service);assert.equal(laps.length,0)
  assert.equal(c.condition.body,0)
})

test('Only the assigned stall services a running car and restores all worn and damaged parts',()=>{
  const {car:c,drive}=session()
  Object.assign(c,{box:teamBox(5),s:teamBox(6),x:17,pit:true,timed:true,release:false})
  applyDamage(c,14,1,1);drive(coast,.04);assert.ok(!c.service&&c.condition.front<1)
  c.s=c.box;drive(coast,.04);assert.equal(c.service,true)
  fitTyres(c,tyres[2],1.75);drive(coast,.2);assert.equal(c.service,false)
  assert.deepEqual(c.condition.rubber,[1,1,1,1]);assert.equal(c.condition.front,1);assert.equal(c.condition.body,1)
})

test('An overshot box can be reached in reverse, with the same position and lap after service',()=>{
  const {car:c,drive}=session()
  Object.assign(c,{s:c.box+5,x:17,pit:true,timed:true,release:false,elapsed:31})
  applyDamage(c,34,1,1)
  drive(brake,3,c=>c.service);assert.ok(c.service)
  const {s,x,yaw,elapsed}=c
  assert.ok(inPitBox(s,x,c.box));assert.equal(c.speed,0)
  fitTyres(c,c.tyre,2);assert.deepEqual([c.s,c.x,c.yaw,c.elapsed],[s,x,yaw,elapsed+2])
  assert.ok(c.timed&&!limping(c.condition));drive(gas,2,c=>c.speed>2)
})

test('The pit limiter applies on entry and the brake can select reverse while merging',()=>{
  const {car,drive}=session()
  Object.assign(car,{s:pitWallStart-.01,x:12,speed:55,pit:true,release:false})
  drive(gas,step)
  assert.ok(car.limiter&&car.speed>54.9&&car.speed<=55.1)
  drive(gas,2,c=>c.speed<=100/3.6)
  assert.ok(car.limiter&&car.speed<=100/3.6&&car.speed>27)
  Object.assign(car,{s:pitWallEnd+1,speed:0,pit:false,limiter:false,accel:0})
  drive(brake,1)
  assert.equal(car.gear,-1)
  assert.ok(car.speed<0)
})

test('Passing the team box on the track does not offer tyre service',()=>{
  const {car,drive}=session({precision:false})
  car.release=false;car.timed=true;car.x=3;car.s=pitStart-2;car.speed=30
  drive(gas,1,c=>c.s>pitStart+6)
  assert.equal(car.service,false)
})

test('The outer paint never triggers service. Holding throttle through the central square does',()=>{
  const {car,drive}=session()
  Object.assign(car,{release:false,pit:true,x:17,s:pitStart-4,speed:100/3.6})
  drive(gas,.04)
  assert.ok(!car.service&&car.speed>0&&car.s<pitStart-targetHalf)
  drive(gas,.25,c=>c.service)
  assert.ok(car.service&&car.speed===0&&inPitBox(car.s,car.x,car.box))
  fitTyres(car,car.tyre,2);drive(gas,.5);assert.ok(car.speed>0&&!car.service)
})

test('Independent spring loads respond to a kerb and settle on straight asphalt',()=>{
  const {car,drive}=session()
  Object.assign(car,{release:false,launch:false,speed:45,s:563,x:7})
  drive(coast,.024)
  assert.ok(car.kerb)
  assert.ok(Math.abs(car.springs[0]-car.springs[1])>.0001)
  assert.ok(car.contactLoad<1)
  Object.assign(car,{s:1700,x:0,yaw:0,kerb:false,rough:false})
  drive(coast,.5)
  assert.ok(car.contactLoad>.98)
})

test('Normal, DRS and overtake limits are sustainable and dropping assist coasts back down',()=>{
  for(const [drs,boost,limit] of [[false,false,350],[true,false,365],[false,true,357],[true,true,372]]){
    const {car:c,drive}=session({autoBrake:false})
    Object.assign(c,{s:1650,x:0,release:false,gear:8,speed:94,gas:1,boost,drs})
    drive(gas,1.25)
    assert.equal(Math.round(c.speed*3.6),limit)
    const stored=c.energy
    drive(gas,.2)
    assert.equal(c.energy<stored,boost)
    c.boost=c.drs=false
    drive(gas,step)
    assert.ok(c.speed*3.6>=limit-.2)
    drive(gas,2)
    assert.equal(Math.round(c.speed*3.6),350)
  }
})

test('Service outside the assigned stall cannot replace a battery',()=>{
  const c=newCar()
  Object.assign(c,{service:true,pit:true,energy:0,s:c.box-9,x:17})
  fitTyres(c,c.tyre,2)
  assert.equal(c.energy,0)
})

test('Only the central square is live. An edge pass or adjacent box cannot spend service or restore energy',()=>{
  for(let slot=0;slot<10;slot++){
    const box=teamBox(slot)
    for(const [ds,dx] of [[-2,0],[2,0],[0,-.76],[0,.76],[-9,0],[0,1.68]]){
      const {car,drive}=session()
      Object.assign(car,{s:box+ds,x:pitCentre+dx,box,pit:true,release:false,energy:0})
      drive(coast,.02)
      assert.ok(!car.service)
      fitTyres(car,tyres[4],2.6)
      assert.equal(car.energy,0)
      assert.equal(car.tyre.code,'M')
    }
    assert.ok(inPitBox(box+targetHalf,pitCentre-targetHalf,box))
  }
})

test('The entry approach slows a car smoothly before the pit speed stripe',()=>{
  const {car,drive}=session()
  Object.assign(car,{s:pitWallStart-35,x:12.6,pit:true,speed:42,release:false})
  let previous=car.speed
  drive(gas,2,c=>{
    assert.ok(Math.abs(c.speed-previous)<.105)
    previous=c.speed
    return c.limiter
  })
  assert.ok(car.limiter&&car.speed<=100/3.6)
})
