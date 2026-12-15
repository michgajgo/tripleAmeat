import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,fitTyres,newCar,requestPit,step} from '../drive.js'
import {grid,timingLine,pitStart,angleDelta,heading} from '../track.js'
import {tyres} from '../tyres.js'

const gas={steer:0,gas:1,brake:0},brake={steer:0,gas:0,brake:1},coast={steer:0,gas:0,brake:0}
const assists={precision:true,steerAssist:'full',autoBrake:true}
function session(options=assists){
  const car=newCar(),laps=[]
  function drive(input,seconds,until){
    for(let i=0;i<seconds/step;i++){
      advance(car,input,options,time=>laps.push(time),()=>{})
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

test('With steering assistance off the trajectory follows the driver, not the spline',()=>{
  const {car,drive}=session({...assists,steerAssist:'off'})
  const initial=heading(car.s)
  drive(gas,5)
  assert.ok(Math.abs(angleDelta(initial-heading(car.s)-car.yaw))<.00001)
  drive({...gas,steer:-1},.4)
  assert.ok(car.turnRate<-.1)
})

test('The full assist plan slows before the hairpin and remains on track over a lap',()=>{
  const {car,drive,laps}=session()
  let peak=0,maxX=0,hairpin=Infinity
  drive(gas,150,c=>{
    maxX=Math.max(maxX,Math.abs(c.x));peak=Math.max(peak,c.speed)
    if(c.s>210&&c.s<275)hairpin=Math.min(hairpin,c.speed)
    return c.lap===2
  })
  assert.ok(peak>80&&hairpin<30&&car.speed>0)
  assert.ok(maxX<6.2);assert.equal(laps.length,1);assert.ok(laps[0]>75)
})

test('A requested stop holds for selection, counts service time and limits the exit',()=>{
  const {car,drive,laps}=session()
  requestPit(car);drive(gas,150,c=>c.service)
  assert.deepEqual([car.s,car.speed,car.tyre.code,car.limiter],[pitStart,0,'M',true])
  const elapsed=car.elapsed
  fitTyres(car,tyres[4],3.5);drive(coast,2)
  assert.equal(car.tyre.code,'W');assert.equal(car.speed,0)
  assert.ok(Math.abs(car.elapsed-elapsed-5.5)<.001)
  let max=0
  drive(gas,22,c=>{if(c.limiter)max=Math.max(max,c.speed);return !c.pit})
  assert.ok(max<=100/3.6&&max>26);assert.equal(car.lap,2)
  assert.ok(laps[0]>elapsed+5.5);assert.equal(car.fitted,2)
  drive(gas,10,c=>!c.merging&&!c.joining)
  assert.ok(Math.abs(car.x)<6.2);assert.equal(car.tyre.code,'W')
})
