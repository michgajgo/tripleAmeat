import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,fitTyres,newCar,step,toggleDRS,updateSurface} from '../drive.js'
import {grid,timingLine,pitStart,angleDelta,heading,wrap,clamp,at,ease,steeringCurve,length} from '../track.js'
import {gridLine,line} from '../trajectory.js'
import {tyres} from '../tyres.js'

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

test('Contact patch follows water depth and tyre choice; chassis settles after braking',()=>{
  const response=(tyre,wet)=>{
    const {car,drive}=session();car.wet=wet;car.tyre=tyre;car.dryGrip=tyre.grip
    drive(gas,1);assert.ok(car.pitch>0)
    const v=car.speed
    drive(brake,.18);assert.ok(car.pitch<0)
    drive(coast,1.5);assert.ok(Math.abs(car.heaveRate)<.01)
    return v
  }
  assert.ok(response(tyres[1],0)>response(tyres[4],0))
  assert.ok(response(tyres[1],1)<response(tyres[4],1))
  assert.ok(response(tyres[3],.5)>response(tyres[4],.5))
})

test('Only a sharp pedal application on a dry moving car creates a front lock-up puff',()=>{
  const lock=({wet=0,speed=36,feather=false}={})=>{
    const {car,drive}=session()
    Object.assign(car,{wet,speed,release:false})
    const peaks=[]
    for(let i=0;i<150;i++){
      drive({...brake,brake:feather?Math.min(1,i/120):1},step)
      peaks.push(car.lockSmoke)
    }
    return {peak:Math.max(...peaks),end:car.lockSmoke}
  }
  assert.deepEqual(lock(),{peak:1,end:0})
  assert.equal(lock({wet:.75}).peak,0)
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
    assert.ok(maxX<6.2);assert.equal(laps.length,1);assert.ok(laps[0]>95&&laps[0]<115)
  }
})

test('Driving into the team box stops the car once, service counts time and the exit is limited',()=>{
  const {car,drive,laps}=session({precision:false})
  car.release=false;car.timed=true;car.pit=true;car.x=16.5;car.s=pitStart-2;car.speed=0
  drive(coast,.5,c=>c.service)
  assert.deepEqual([car.s,car.speed,car.tyre.code,car.limiter],[pitStart-2,0,'M',true])
  const elapsed=car.elapsed
  fitTyres(car,tyres[4],3.5);drive(coast,2)
  assert.equal(car.tyre.code,'W');assert.equal(car.speed,0)
  assert.ok(Math.abs(car.elapsed-elapsed-5.5)<.001)
  let max=0
  drive(gas,22,c=>{if(c.limiter)max=Math.max(max,c.speed);return !c.pit})
  assert.ok(max<=100/3.6&&max>26)
  assert.equal(car.fitted,2)
  assert.equal(laps.length,0)
})

test('Passing the team box without stopping does not offer tyre service',()=>{
  const {car,drive}=session({precision:false})
  car.release=false;car.timed=true;car.x=16.5;car.s=pitStart-2;car.speed=30
  drive(gas,1,c=>c.s>pitStart+6)
  assert.equal(car.service,false)
})

test('Compound temperatures and mileage evolve, and a fresh set resets both',async()=>{
  const {changeTyres}=await import('../drive.js')
  const wear=[]
  for(const tyre of tyres){
    const {car,drive}=session()
    changeTyres(car,tyre)
    const initial=car.temperature
    drive(gas,6)
    assert.ok(Number.isFinite(car.temperature)&&car.temperature!==initial)
    assert.ok(car.used>0&&car.used<1)
    wear.push(car.used/car.progress)
    changeTyres(car,tyre)
    assert.equal(car.used,0)
    assert.equal(car.temperature,initial)
  }
  assert.ok(wear[0]>wear[1]&&wear[1]>wear[2])
  assert.ok(wear[4]>wear[3]&&wear[3]>wear[0])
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
