import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,fitTyres,newCar,requestPit,step,toggleDRS} from '../drive.js'
import {grid,timingLine,pitStart,angleDelta,heading,wrap,clamp,at,ease,steeringCurve,length} from '../track.js'
import {gridLine,exitLine,line} from '../trajectory.js'
import {tyres} from '../tyres.js'

const gas={steer:0,gas:1,brake:0},brake={steer:0,gas:0,brake:1},coast={steer:0,gas:0,brake:0}
// Supply pedal and steering inputs like a driver. This logic is not run by the game.
function driver(c){
  const v=c.speed,i=Math.floor(c.s),lead=Math.max(3,Math.round(v*.23)),target=c.limit[wrap(i+lead)]
  const decel=clamp((c.limit[i]-target)*v/lead,0,27)
  let steer=0
  if(!c.pit&&v>2){
    const target=Math.round(wrap(c.s+clamp(6.4+.304*v,7,37)))%length
    const from=at(c.s,c.x),dest=at(target,c.launch?gridLine(target,true):c.joining?exitLine(target):line[target])
    const dx=dest.x-from.x,dz=dest.z-from.z,yaw=heading(c.s)+c.yaw
    const bend=Math.min(1,Math.abs(steeringCurve[target])*265+Math.abs(steeringCurve[i])*147)
    const range=clamp(.4/(1+v*v*.00095),.045,.4)
    steer=clamp(Math.atan(7.16*(dz*Math.cos(yaw)-dx*Math.sin(yaw))/Math.max(18,dx*dx+dz*dz))/range,-1,1)*(.60+.35*bend)*ease((v-2)/7)
  }
  return {
    gas:1,
    steer,
    brake:c.pit||v<target-6?0:clamp((decel*.86+(v-target-.5)*3.8)/(34*c.dryGrip),0,1)
  }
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

test('The grid holds on medium tyres and refuses an out-of-box change',()=>{
  const {car,drive}=session()
  fitTyres(car,tyres[0],3)
  drive({...coast,steer:1},1)
  assert.ok(car.steer>.95)
  assert.deepEqual([car.s,car.x,car.speed,car.elapsed,car.tyre.code],[grid.s,grid.x,0,0,'M'])
  requestPit(car);requestPit(car);assert.equal(car.requested,false)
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

test('Visible guidance and stale assist preferences never steer or brake the car',()=>{
  const {car,drive}=session({line:true,precision:true,steerAssist:'full',autoBrake:true})
  const initial=heading(car.s)
  drive(gas,9,c=>c.s>195&&c.s<230)
  assert.ok(Math.abs(angleDelta(initial-heading(car.s)-car.yaw))<.00001)
  assert.equal(car.steer,0);assert.equal(car.brake,0)
  drive({...gas,steer:-1},.4)
  assert.ok(car.turnRate<-.1)
})

test('Manual controls reach 270 on approach and about 340 on a long straight, with more speed under DRS',()=>{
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
    assert.ok(approach>=270&&hairpin<108)
    assert.ok(drs?peak>=345&&peak<=355:peak>=335&&peak<=345,`Peak: ${peak} km/h (DRS: ${drs})`)
    assert.ok(maxX<6.2);assert.equal(laps.length,1);assert.ok(laps[0]>100&&laps[0]<120)
  }
})

test('A requested stop holds for selection, counts service time and limits the exit',()=>{
  const {car,drive,laps}=session({precision:false})
  requestPit(car);drive(driver,150,c=>c.service)
  assert.deepEqual([car.s,car.speed,car.tyre.code,car.limiter],[pitStart,0,'M',true])
  const elapsed=car.elapsed
  fitTyres(car,tyres[4],3.5);drive(coast,2)
  assert.equal(car.tyre.code,'W');assert.equal(car.speed,0)
  assert.ok(Math.abs(car.elapsed-elapsed-5.5)<.001)
  let max=0
  drive(gas,22,c=>{if(c.limiter)max=Math.max(max,c.speed);return !c.pit})
  assert.ok(max<=100/3.6&&max>26);assert.equal(car.lap,2)
  assert.ok(laps[0]>elapsed+5.5);assert.equal(car.fitted,2)
  drive(driver,10,c=>!c.merging&&!c.joining)
  assert.ok(Math.abs(car.x)<6.2);assert.equal(car.tyre.code,'W')
})
