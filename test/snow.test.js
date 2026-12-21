import test from 'node:test'
import assert from 'node:assert/strict'
import {createConditions} from '../conditions.js'
import {newCar,updateSurface,advance,step} from '../drive.js'
import {localRace} from '../local-race.js'
import {snowSlip} from '../wet-grip.js'
import {makeVisor} from '../visor.js'
import {wrap,timingLine,roadHalf} from '../track.js'

const levels=['flurry','snow','blizzard']
const forecast=weather=>createConditions({weather}).advance(28)
function increasing(values){
  assert.ok(values.every((v,i)=>Number.isFinite(v)&&(!i||v>values[i-1])),String(values))
}

test('More snow progressively increases braking distance and wheel slip at both physics rates',()=>{
  const distance=weather=>{
    const c=newCar()
    Object.assign(c,{s:1300,x:0,speed:55,release:false})
    updateSurface(c,forecast(weather))
    let metres=0
    for(let i=0;i<3000&&c.speed>1;i++){
      advance(c,{gas:0,brake:1,steer:0},{autoBrake:false},()=>{},()=>{})
      metres+=c.speed*step
    }
    assert.ok(c.speed<=1)
    return metres
  }
  increasing(['clear',...levels].map(distance))
  for(const dt of [step,.01]){
    increasing(levels.map(weather=>{
      const c={},pack=forecast(weather).pack
      for(let i=0;i<1/dt;i++)snowSlip(c,1300+i*dt*55,1,55,pack,.63,dt)
      const peak=c.ice
      for(let i=0;i<6/dt;i++)snowSlip(c,0,0,0,0,0,dt)
      assert.equal(c.ice,0)
      return peak
    }))
  }
})

test('AI observes snow grip, slows down, keeps DRS closed and can recover',()=>{
  const tests=levels.map(weather=>{
    const c=newCar(),race=localRace(c,{laps:1,level:2},()=>{},()=>{})
    const [bot,...rest]=race.bots
    for(const other of rest)other.retired=true
    updateSurface(c,forecast(weather))
    Object.assign(bot,{s:1300,distance:wrap(1300-timingLine),reaction:0,v:82})
    let slip=0
    for(let i=0;i<350;i++){
      race.advance(.01)
      slip=Math.max(slip,bot.ice||0)
      assert.ok(Number.isFinite(bot.v)&&Math.abs(bot.x)<roadHalf&&!bot.drs)
    }
    const pace=bot.v
    updateSurface(c,forecast('clear'))
    for(let i=0;i<650;i++)race.advance(.01)
    assert.equal(bot.ice,0)
    return {pace,slip}
  })
  increasing(tests.map(t=>t.slip))
  increasing(tests.map(t=>-t.pace))
})

test('Visor snow builds in proportion to snowfall, melts under cover and clears outside cockpit',()=>{
  const counts=levels.map(weather=>{
    const glass=makeVisor(),env=forecast(weather)
    const update=cover=>glass.update(env,.05,true,cover,55,.3,false)
    for(let i=0;i<80;i++)update(0)
    let count=0
    glass.render({domElement:{width:900,height:500},copyFramebufferToTexture(){},render(layer){
      count=layer.children.find(o=>o.geometry.isInstancedBufferGeometry).geometry.instanceCount
    }})
    assert.ok(glass.active&&count>0)
    for(let i=0;i<250;i++)update(1)
    assert.equal(glass.active,false)
    update(0)
    glass.update(env,.05,false,0,50,0,false)
    assert.equal(glass.active,false)
    glass.dispose()
    return count
  })
  increasing(counts)
})
