import test from 'node:test'
import assert from 'node:assert/strict'
import {startSignal,seatLoad,gridRev} from '../launch.js'
import {newCar} from '../drive.js'

test('Red lights allow progressive free revs but isolate the wheels, energy and timing',()=>{
  const car=newCar(),start={...car},baseline=car.heat.tread.slice()
  assert.equal(gridRev(car,0,.04),false)
  for(let i=0;i<60;i++)gridRev(car,.5,1/60)
  assert.ok(car.rpm>7000&&car.rpm<8500)
  for(let i=0;i<60;i++)assert.ok(gridRev(car,1,1/60))
  assert.ok(car.rpm>11000&&car.rpm<12000)
  for(let i=0;i<60;i++)gridRev(car,0,1/60)
  for(const key of ['speed','spin','s','x','release','gas','rpm','energy','progress','elapsed'])assert.equal(car[key],start[key])
  assert.deepEqual(car.heat.tread,baseline)
})

test('Real-time grid phases, even over a dropped frame or a scheduled shared start',()=>{
  assert.deepEqual([-5,0,999,1000,2200,3000,4999,5000,9999,10000,16000].map(startSignal),[0,1,1,2,3,4,5,6,6,0,0])
})

test('The cockpit eases back under power and returns at the same rate on slow and fast displays',()=>{
  const car={speed:28,gas:1,accel:12,braking:false}
  let last
  for(const fps of [24,60,120]){
    let load=0
    for(let i=0;i<fps;i++)load=seatLoad(load,car,1/fps)
    assert.ok(load>.85&&load<=1)
    if(last)assert.ok(Math.abs(last-load)<1e-6)
    last=load
    const brake={...car,accel:-18,braking:true,gas:0}
    assert.ok(seatLoad(load,brake,1/fps)>.7)
    for(let i=0;i<fps*2;i++)load=seatLoad(load,brake,1/fps)
    assert.ok(load<.002)
  }
})
