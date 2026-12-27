import test from 'node:test'
import assert from 'node:assert/strict'
import {createConditions,DAY_SECONDS,WEATHER_MIN,WEATHER_MAX,WEATHER,FIXED_TIME} from '../conditions.js'

function seeded(seed=42){return()=>{seed=seed*16807%2147483647;return seed/2147483647}}

test('automatic sunsets alternate on consecutive days and sync the selected palette',()=>{
  const sky=createConditions({time:.74,fixedWeather:true})
  const orange=sky.env.fogColor
  assert.equal(sky.advance(DAY_SECONDS,true).rose,1)
  assert.notDeepEqual(sky.env.fogColor,orange)
  assert.equal(sky.advance(DAY_SECONDS,true).rose,0)
  const peer=createConditions()
  sky.setMoment('rose');peer.applySnapshot(sky.snapshot())
  assert.equal(peer.env.rose,1)
  assert.ok(Math.abs(peer.env.time-sky.env.time)<1e-12)
  for(let i=0;i<3;i++)assert.ok(Math.abs(peer.env.fogColor[i]-sky.env.fogColor[i])<1e-12)
})

test('manually selected rain starts faster without turning the road into a puddle',()=>{
  const host=createConditions(),peer=createConditions(),automatic=createConditions()
  host.changeWeather('storm');automatic.changeWeather('storm',false)
  assert.ok(host.advance(.2).rain>automatic.advance(.2).rain)
  peer.applySnapshot(host.snapshot())
  const next=host.advance(.53),copy=peer.advance(.53,true)
  assert.equal(next.rain,1)
  assert.equal(next.rain,copy.rain)
  assert.equal(next.wet,copy.wet)
  assert.ok(next.wet<.32)
})

test('A passing shower dries more slowly at night; the last daylight is diffuse',()=>{
  function afterRain(time){
    const sky=createConditions({weather:'storm',time})
    sky.advance(20);sky.cycleWeather()
    const after=sky.advance(20)
    assert.equal(after.weather,'clear');assert.equal(after.rain,0)
    return after.wet
  }
  assert.ok(afterRain(.48)<afterRain(.96))
  const sunset=createConditions({time:.76}).env
  assert.ok(sunset.day>0&&sunset.sunIntensity===0&&sunset.lightsOn)
})

test('One day lasts 20 minutes and time wraps',()=>{
  const c=createConditions({random:seeded(),time:8/24})
  assert.equal(DAY_SECONDS,1200)
  let env=c.advance(600)
  assert.ok(Math.abs(env.time-20/24)<1e-9)
  env=c.advance(600)
  assert.ok(Math.abs(env.time-8/24)<1e-9)
})

test('Weather changes only after 3 to 5 minutes and never repeats the same type',()=>{
  const c=createConditions({random:seeded(7)})
  let env=c.advance(0),elapsed=0,changes=0,last=env.weather
  for(let i=0;i<3600*2;i++){
    env=c.advance(.5);elapsed+=.5
    if(env.weather!==last){
      assert.ok(elapsed>=WEATHER_MIN-.001&&elapsed<=WEATHER_MAX+.001,`changed at ${elapsed}s`)
      assert.notEqual(env.weather,last)
      last=env.weather;elapsed=0;changes++
    }
  }
  assert.ok(changes>=10)
})

test('Tapping time or weather picks a new random state and time keeps flowing',()=>{
  const c=createConditions({random:seeded(11),time:8/24,weather:'clear'})
  const before=c.advance(0).time
  c.randomizeTime()
  const after=c.advance(0).time
  const gap=Math.min(Math.abs(after-before),1-Math.abs(after-before))
  assert.ok(gap>=.08,`time only moved ${gap}`)
  const later=c.advance(15)
  assert.ok(Math.abs(later.time-((after+15/DAY_SECONDS)%1))<1e-9)
  const previous=c.env.weather
  const next=c.randomizeWeather()
  assert.notEqual(next.weather,previous)
  assert.equal(next.label,WEATHER[next.weather].label)
  const afterTick=c.advance(1)
  assert.ok(Math.abs(afterTick.time-((next.time+1/DAY_SECONDS)%1))<1e-9)
})

test('Rear lights switch on in the dark or in rain and stay off in clear daytime',()=>{
  const day=createConditions({time:12/24,weather:'clear'}).advance(0)
  assert.equal(day.lightsOn,false)
  const night=createConditions({time:23/24,weather:'clear'}).advance(0)
  assert.equal(night.lightsOn,true)
  const rain=createConditions({time:12/24,weather:'rain'}).advance(0)
  assert.equal(rain.lightsOn,true)
  const storm=createConditions({time:12/24,weather:'storm'}).advance(0)
  assert.equal(storm.lightsOn,true)
  assert.ok(day.lightLevel>night.lightLevel*4)
})

test('Fixing weather and time gives sunny noon; unlocking resumes the normal flow',()=>{
  const c=createConditions({random:seeded(5),time:23/24,weather:'storm'})
  const fixed=c.setFixed({time:true,weather:true})
  assert.equal(fixed.time,FIXED_TIME)
  assert.equal(fixed.weather,'clear')
  assert.equal(fixed.rain,0)
  assert.equal(fixed.fixedTime,true)
  assert.equal(fixed.fixedWeather,true)
  const held=c.advance(180)
  assert.equal(held.time,FIXED_TIME)
  assert.equal(held.weather,'clear')
  assert.ok(held.sunElevation>.5&&held.lightLevel>.8)
  const snap=c.snapshot()
  const copy=createConditions()
  const restored=copy.applySnapshot(JSON.parse(JSON.stringify(snap)))
  assert.equal(restored.time,FIXED_TIME)
  assert.equal(copy.fixedTime,true)
  assert.equal(copy.fixedWeather,true)
  const unlocked=c.setFixed({time:false,weather:false})
  assert.equal(unlocked.fixedTime,false)
  assert.equal(unlocked.fixedWeather,false)
  assert.equal(unlocked.time,FIXED_TIME)
  const later=c.advance(120)
  assert.ok(Math.abs(later.time-(FIXED_TIME+120/DAY_SECONDS))<1e-9)
  let changed=false
  for(let t=0;t<WEATHER_MAX+1;t+=1){if(c.advance(1).weather!=='clear'){changed=true;break}}
  assert.ok(changed,'weather should start changing again after unlock')
})
