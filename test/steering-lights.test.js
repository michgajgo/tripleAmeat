import test from 'node:test'
import assert from 'node:assert/strict'
import {lamps,lampState,lampHue} from '../steering-lights.js'

const cruise={rpm:8090,gear:5}
function lights(extra={},time=0,reduced=false){
  const state=lampState({...cruise,...extra},time,reduced)
  return lamps.map((_,i)=>lampHue(state,i))
}
const off=lights({rpm:0})[0]
test('The central trio remains lit across shifts. Outer pairs progress together up to the shift cue',()=>{
  const base=lights()
  assert.equal(new Set(base.slice(0,3)).size,1)
  assert.equal(base.filter(v=>v!==off).length,3)
  for(const [stage,rpm] of [9680,10000,11000,11880,12300].entries()){
    const row=lights({rpm})
    assert.equal(row.filter(x=>x!==off).length,3+stage*2)
    for(let i=3;i<11;i+=2)assert.equal(row[i],row[i+1])
  }
  assert.deepEqual(lights({rpm:12500,shift:.08}),base)
  assert.deepEqual(lights({rpm:12250,gear:-1}),base)
})
test('Flag and pit lamps flash together, override DRS/ERS and stay steady with reduced motion',()=>{
  const amber=lights({limiter:true}).at(-1)
  assert.notEqual(amber,off)
  for(const signal of [{control:{level:1}},{control:{level:4}},{limiter:true},{service:true},{lockSmoke:.5}]){
    const car={...signal,drs:true,boost:true}
    assert.deepEqual(lights(car,1.05).slice(-2),[amber,amber])
    assert.deepEqual(lights(car,1.35).slice(-2),[off,off])
    assert.deepEqual(lights(car,1.35,true).slice(-2),[amber,amber])
  }
  assert.equal(new Set([off,amber,lights({drs:true}).at(-1),lights({boost:true}).at(-1)]).size,4)
})
