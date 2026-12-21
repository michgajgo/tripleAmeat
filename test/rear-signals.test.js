import test from 'node:test'
import assert from 'node:assert/strict'
import {rearSignals,updateRear} from '../rear-signals.js'

test('Only a hot, fast lift gives one short afterfire',()=>{
  const r=rearSignals()
  const run=(ticks,gas,speed=80)=>{
    for(let i=0;i<ticks;i++)updateRear(r,.01,speed,gas,!gas,0,gas?0:14,false)
  }
  run(50,true);run(1,false);assert.equal(r.flame,0)
  run(400,true);assert.equal(r.flame,0)
  run(1,false);assert.ok(r.flame>0)
  run(13,false);assert.ok(r.flame>0)
  run(10,false);assert.equal(r.flame,0);assert.ok(r.glow>.7)
  run(200,false);assert.equal(r.flame,0);assert.ok(r.glow<.3)
  run(400,true);run(1,false,5);assert.equal(r.flame,0)
})

test('Rain pulses and power reduction, cut and sudden deceleration warnings are distinct',()=>{
  function flashes(power,cut=false,decel=0,rain=false){
    const r=rearSignals()
    if(cut)updateRear(r,.01,85,true,false,1,0,false)
    let n=0
    for(let i=0;i<100;i++){
      const before=r.lit
      updateRear(r,.01,85,!decel,!!decel,power,decel,rain)
      if(!before&&r.lit)n++
    }
    return n
  }
  assert.equal(flashes(1),0)
  assert.equal(flashes(0,false,3),0)
  assert.equal(flashes(.6),1)
  assert.equal(flashes(0,true),2)
  assert.equal(flashes(0,false,17),2)
  assert.equal(flashes(0,false,0,true),3)
})
