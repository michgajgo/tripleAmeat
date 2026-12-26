import test from 'node:test'
import assert from 'node:assert/strict'
import {lamps,lampState,lampHue} from '../steering-lights.js'

const cruise={rpm:8090,gear:5,speed:45,gas:.94}
function lights(extra={},time=0,reduced=false){
  const state=lampState({...cruise,...extra},time,reduced)
  return lamps.map((_,i)=>lampHue(state,i))
}
const off=lights({speed:0,gas:0,rpm:3800})[0]
test('Five reds then three blues build left to right, with independent green status lamps',()=>{
  const row=lights({rpm:12500})
  const green=row[0],red=row[2],blue=row[7]
  assert.equal(new Set([green,red,blue,off]).size,4)
  assert.deepEqual(row,[green,green,red,red,red,red,red,blue,blue,blue,off,off])
  for(const [n,rpm] of [9200,9750,10400,10800,11200,11600,12000,12300,12500].entries()){
    const current=lights({rpm})
    assert.deepEqual(current.slice(0,2+n),row.slice(0,2+n))
    assert.ok(current.slice(2+n).every(light=>light===off))
  }
  assert.deepEqual(lights({rpm:11000,gear:7,shift:.04}),lights({rpm:11000}))
  assert.ok(lights({speed:0,gas:0,rpm:3800}).every(light=>light===off))
  assert.ok(lights({rpm:12250,gear:-1}).every(light=>light===off))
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
