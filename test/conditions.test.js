import test from 'node:test'
import assert from 'node:assert/strict'
import {createConditions,DAY_SECONDS,WEATHER_MIN,WEATHER_MAX,WEATHER} from '../conditions.js'

function seeded(seed=42){return()=>{seed=seed*16807%2147483647;return seed/2147483647}}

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
