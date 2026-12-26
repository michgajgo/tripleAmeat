import test from 'node:test'
import assert from 'node:assert/strict'
import {makeLapDelta} from '../steering-oled.js'

test('Wheel delta interpolates equal distance on the fastest completed lap, across frame drops',()=>{
  const clock=makeLapDelta(100),car={timed:true,progress:0,elapsed:0}
  const pass=(d,t)=>{car.progress=d;car.elapsed=t;clock.sample(car)}
  pass(0,0);pass(30.5,3.05);pass(50,5);pass(92,7.1)
  assert.equal(clock.delta,null)
  clock.finish(7.5)
  pass(20.5,2)
  assert.ok(Math.abs(clock.delta+.05)<1e-6)
  pass(75,6.75)
  assert.equal(clock.delta,.5)
  clock.finish(8)
  pass(75,6)
  assert.equal(clock.last,8)
  assert.equal(clock.delta,-.25)
  clock.finish(7)
  pass(75,6.5)
  assert.equal(clock.delta,.5)
  pass(100,7.25)
  assert.equal(clock.delta,.25)
})

test('Reverse travel preserves first passage and pit time counts once',()=>{
  const clock=makeLapDelta(100),car={timed:true}
  const pass=(progress,elapsed,pit=0)=>clock.sample(Object.assign(car,{progress,elapsed}),pit)
  pass(20,1);pass(10,2);pass(50,4);pass(50,4,2)
  assert.equal(clock.elapsed,6)
  pass(50,6);pass(80,7.5)
  clock.finish(8.5)
  pass(20,1);assert.equal(clock.delta,0)
  pass(50,2.5,2);assert.equal(clock.delta,.5)
  pass(50,4.5);assert.equal(clock.delta,.5)
  pass(60,5);assert.equal(clock.delta,-1.5)
  pass(-10,6);assert.equal(clock.delta,null)
})

test('Tow discards an unfinished trace and restarting takes a new reference',()=>{
  const clock=makeLapDelta(100),car={timed:true,progress:60,elapsed:4}
  clock.sample(car);clock.finish(6)
  clock.sample(car)
  car.timed=false;clock.sample(car)
  assert.equal(clock.last,6)
  assert.equal(clock.delta,null)
  assert.equal(clock.elapsed,0)
  car.timed=true;car.elapsed=3
  clock.sample(car)
  assert.equal(clock.delta,-1)
  clock.finish(5);clock.sample(car)
  assert.equal(clock.delta,0)
  clock.sample({...car})
  assert.equal(clock.last,null)
  assert.equal(clock.delta,null)
})
