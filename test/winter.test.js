import test from 'node:test'
import assert from 'node:assert/strict'
import {createConditions,WEATHER} from '../conditions.js'
import {newCar,advance,step,updateSurface,toggleDRS} from '../drive.js'
import {localRace} from '../local-race.js'
import {snowField,snowGrip} from '../snow-field.js'
import {visorSnow} from '../visor.js'
import {length} from '../track.js'
import {updateHeat} from '../tyre-heat.js'
import {planStop} from '../race-pits.js'
import {pitEntry} from '../track.js'
const noop=()=>{},names=['clear','snowLight','snowMedium','snowHeavy']
const settled=weather=>{
  const sky=createConditions({weather,time:.5})
  for(let i=0;i<400;i++)sky.advance(.1)
  return sky
}
test('Automatic snow requires explicit opt-in, survives a host change and ends on a manual non-winter choice',()=>{
  const random=()=>.9999,sky=createConditions({random}),guest=createConditions({random})
  assert.equal(sky.advance(301).weather,'storm')
  sky.changeWeather('snowLight');assert.equal(sky.advance(301).weather,'snowHeavy')
  guest.applySnapshot(sky.snapshot());assert.equal(guest.randomizeWeather().weather,'snowMedium')
  guest.changeWeather('cloudy');assert.equal(guest.randomizeWeather().weather,'storm')
  guest.changeWeather('snowMedium');guest.setFixed({weather:true});guest.setFixed({weather:false})
  assert.equal(guest.randomizeWeather().weather,'storm')
})
test('All eight presets transition, including snow with no liquid rain or light-snow frost',()=>{
  const sky=createConditions()
  for(const name of [...Object.keys(WEATHER).slice(1),'clear']){
    const before=sky.env.snowRate
    assert.equal(sky.cycleWeather(true).snowRate,before)
    assert.equal(sky.advance(3).weather,name)
    const e=sky.advance(3)
    assert.ok(Math.abs(e.snowRate-WEATHER[name].snow)<1e-8)
    if(e.snowRate)assert.equal(e.rain,0)
    assert.equal(visorSnow(e.snowRate)>0,['snowMedium','snowHeavy'].includes(name))
  }
})
test('Snowpack and ice survive the outgoing flakes, melt, release DRS without opening it',()=>{
  const sky=settled('snowHeavy'),c=newCar()
  c.eligible=true;toggleDRS(c);assert.ok(c.drs)
  updateSurface(c,sky.env);assert.equal(c.drs,false)
  const packed=sky.env.snowCover
  sky.changeWeather('clear')
  for(let i=0;i<65;i++)sky.advance(.1)
  updateSurface(c,sky.env)
  assert.ok(sky.env.snowRate===0&&sky.env.snowCover>0&&c.raining)
  for(let i=0;i<900;i++)sky.advance(.1)
  updateSurface(c,sky.env)
  assert.ok(!c.raining&&!c.drs&&sky.env.snowCover<packed*.05)
  sky.changeWeather('snowMedium');sky.advance(12)
  const dry=sky.setFixed({weather:true})
  assert.equal(dry.snowCover+dry.slush+dry.iceRisk+dry.snowRate+dry.wet,0)
})
test('Host snapshot retains transition and surface; a legacy state clears winter fields',()=>{
  const host=settled('snowMedium'),guest=createConditions()
  host.changeWeather('snowHeavy');host.advance(2.3)
  guest.applySnapshot(JSON.parse(JSON.stringify(host.snapshot())))
  for(let n=0;n<100;n++){
    const a=host.advance(.02),b=guest.advance(.02,true)
    for(const key of ['snowRate','snowCover','slush','iceRisk','roadTemp','visibility','fogExtinction','wet'])assert.ok(Math.abs(a[key]-b[key])<1e-8,key)
  }
  const restored=guest.applySnapshot({current:'rain',wet:.82,blend:1,from:{rain:.61},to:{rain:.61}})
  assert.equal(restored.snowCover+restored.snowRate+restored.iceRisk+restored.slush,0)
  assert.equal(restored.wet,.82)
  const bad=guest.applySnapshot({current:'snowHeavy',snowCover:4,roadTemp:NaN,iceRisk:-1})
  assert.equal(bad.snowCover,1);assert.equal(bad.iceRisk,0);assert.ok(Number.isFinite(bad.roadTemp))
})
test('Pairs of compressed tracks respect lane and lap seam, then fill in',()=>{
  const e=settled('snowHeavy').env,field=e.field=snowField(),c=newCar()
  c.s=.2;c.x=0
  const virgin=snowGrip(c,e,'M')
  assert.ok(snowGrip(c,e,'W')>virgin&&snowGrip(c,e,'W')<1)
  field.pass(c.s,0,88,.05)
  assert.ok(field.track(length-1,.82)>0);assert.equal(field.track(length-1,3),0)
  assert.ok(snowGrip(c,e,'M')>virgin)
  for(let i=0;i<40;i++)field.advance(.5,.95)
  assert.equal(snowGrip(c,e,'M'),virgin)
})
test('Real 2ms braking, corner envelope and tread/core cooling change progressively',()=>{
  let before
  for(const name of names){
    const e=settled(name).env,c=newCar();updateSurface(c,e)
    Object.assign(c,{release:false,speed:42,gear:4})
    let distance=0
    for(let i=0;i<5000&&c.speed>.05;i++){
      advance(c,{gas:0,steer:0,brake:1},{precision:true},noop,noop)
      distance+=c.speed*step
    }
    assert.ok(c.speed<.06&&c.grip>.2&&!c.condition.aqua)
    for(let i=0;i<2000;i++)updateHeat(c,c.tyre,0,step)
    const data={name,distance,scale:c.gripScale,temperature:c.heat.tread[0],core:c.heat.core[0],cover:e.snowCover,visibility:e.visibility}
    if(before){
      assert.ok(distance>before.distance&&data.cover>before.cover)
      for(const key of ['scale','temperature','core','visibility'])assert.ok(data[key]<before[key],key)
    }
    console.log(JSON.stringify(data));before=data
  }
})
test('Winter slows the AI, locks wings and changes the pit strategy',()=>{
  function run(key){
    const c=newCar(),race=localRace(c,{level:1,laps:5},noop,noop)
    updateSurface(c,settled(key).env)
    for(let i=0;i<400;i++)race.advance(.01)
    if(key==='snowHeavy'){
      assert.ok(race.bots.every(r=>!r.drs&&r.tyre===4&&r.grip<.9))
      const r=race.bots[0];r.tyre=1;r.s=pitEntry-110
      planStop(r,c,length*3);assert.equal(r.stop.tyre,4)
    }
    return race.bots.reduce((n,r)=>n+r.v,0)
  }
  assert.ok(run('snowHeavy')<run('clear')*.95)
})
