import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,changeTyres,fitTyres,newCar,step,updateSurface,toggleDRS,toggleBoost,capacity} from '../drive.js'
import {applyDamage,newCondition,servicePlan,serviceClock,serviceCue} from '../damage.js'
import {createConditions,WEATHER} from '../conditions.js'
import {tyres} from '../tyres.js'
import {localRace} from '../local-race.js'
import {pool,waterLift} from '../wet-grip.js'
import {slideStep} from '../impact-motion.js'
import {surfaceMix} from '../surface-audio.js'
import {wakeWater} from '../visor.js'
import {wrap,roadHalf,pitEntry,timingLine,length} from '../track.js'

const drive=c=>advance(c,{gas:1,brake:0,steer:0},{},()=>{},()=>{})

test('The first timing stripe locks the fitted set until the assigned box completes service',()=>{
  const c=newCar()
  changeTyres(c,tyres[0])
  assert.equal(c.tyre.code,'S')
  for(let i=0;!c.timed&&i<2000;i++)drive(c)
  assert.equal(c.timed,true)
  c.condition.rubber[1]=.66
  changeTyres(c,tyres[4]);changeTyres(c,tyres[3])
  assert.equal(c.pendingTyre.code,'I')
  changeTyres(c,tyres[0]);assert.equal(c.pendingTyre,null)
  Object.assign(c,{s:timingLine-1,gear:-1})
  changeTyres(c,tyres[4])
  fitTyres(c,tyres[4],0)
  assert.equal(c.tyre.code,'S')
  assert.equal(c.condition.rubber[1],.66)
  Object.assign(c,{s:pitEntry+24,x:17.6,gear:1,energy:1200,boost:true,drs:true})
  drive(c)
  assert.deepEqual([c.pit,c.service,c.drs,c.boost],[true,false,false,false])
  assert.equal(c.pendingTyre.code,'W')
  c.s=c.box;drive(c)
  assert.equal(c.service,true)
  assert.equal(changeTyres(c,tyres[1]),false)
  const before=c.elapsed
  fitTyres(c,c.tyre,2.6)
  assert.equal(c.elapsed,before+2.6)
  assert.deepEqual([c.pendingTyre,c.tyre.code,c.condition.rubber[1]],[null,'W',1])
  toggleDRS(c);toggleBoost(c)
  assert.deepEqual([c.drs,c.boost,c.energy],[false,false,capacity])
  assert.equal(newCar().pendingTyre,null)
})

test('Damage adds work to a fixed tyre stop. Audio, animation and displayed service time agree',()=>{
  const d=newCondition(),tyresOnly=servicePlan(d)
  assert.equal(tyresOnly.duration,2.6)
  d.rubber.fill(.2)
  assert.equal(servicePlan(d).duration,2.6)
  d.front=.6
  const minor=servicePlan(d)
  d.front=0;d.broken=16
  const wing=servicePlan(d)
  d.body=.4;d.rear=.3;d.mounts[1]=0;d.broken|=2
  const severe=servicePlan(d)
  assert.ok(minor.duration>2.6&&minor.duration<wing.duration)
  assert.ok(wing.duration>8&&wing.duration<10&&severe.duration>wing.duration+15)
  d.mounts[2]=0;d.broken|=4
  assert.ok(servicePlan(d).duration>severe.duration)
  for(const plan of [tyresOnly,minor,wing,severe]){
    const tasks=new Set()
    for(let t=0;t<plan.duration;t+=.01){
      const last=plan.phase
      serviceClock(plan,t)
      if(plan.task)tasks.add(plan.task)
      assert.ok(plan.phase>=last-1e-10)
    }
    assert.equal(tasks.size,plan.jobs.length)
    for(const cue of [.14,.205,.69,.845]){
      serviceClock(plan,serviceCue(plan.duration,cue))
      assert.ok(Math.abs(plan.phase-cue)<1e-8)
    }
    serviceClock(plan,plan.duration+.2)
    assert.equal(plan.progress,1)
    assert.ok(Math.abs(plan.phase-1)<1e-10)
  }
})

test('Moderate impact preserves a wheel and front wing while a severe hit can still break both',()=>{
  const c=newCar()
  applyDamage(c,18,1,1)
  assert.equal(c.condition.broken,0)
  assert.ok(c.condition.front>0&&c.condition.front<1)
  applyDamage(c,34,1,1)
  assert.equal(c.condition.broken&18,18)
})

test('Weather control cycles all three rains. Fog, saturation and DRS survive host sync',()=>{
  const host=createConditions(),guest=createConditions(),c=newCar()
  let fog=0,wet=0
  assert.equal(host.cycleWeather().weather,'cloudy')
  for(const [key,label] of [['light','적은 비'],['rain','중간 비'],['storm','강한 비']]){
    c.drs=true;updateSurface(c,host.cycleWeather())
    assert.ok(!c.drs&&c.raining)
    const env=host.advance(16)
    assert.equal(env.weather,key);assert.equal(env.label,label)
    assert.ok(key==='light'?env.rainFog===0:env.rainFog>fog)
    assert.ok(env.wet>wet)
    fog=env.rainFog;wet=env.wet
    const remote=guest.applySnapshot(JSON.parse(JSON.stringify(host.snapshot())))
    assert.equal(remote.rainFog,fog);assert.equal(remote.wet,wet)
  }
  assert.equal(host.cycleWeather().weather,'clear')
  const drying=host.advance(12)
  assert.ok(drying.wet>0&&drying.wet<wet&&drying.rain===0)

  host.setFixed({weather:true})
  assert.equal(host.cycleWeather().rain,0);assert.equal(host.env.wet,0)
  assert.equal(host.advance(1).rainFog,0)
})

test('A slip depends on speed, film depth, drainage and asymmetric contact at both tick rates',()=>{
  function run(rain,v,code,dt){
    const body={}
    let lift=0,yaw=0
    for(let i=0;i<5/dt;i++){
      lift=Math.max(lift,waterLift(body,1200+v*dt*i,1,v,rain,1,code,.25,dt))
      slideStep(body,dt,1)
      yaw=Math.max(yaw,Math.abs(body.rotation||0))
    }
    for(let i=0;i<8/dt;i++){
      waterLift(body,0,0,10,rain,1,code,0,dt);slideStep(body,dt,1)
    }
    assert.ok(!body.aqua&&!body.slide)
    return {lift,yaw}
  }
  for(const dt of [step,.01]){
    assert.equal(run(1,35,'M',dt).lift,0)
    assert.equal(run(WEATHER.light.rain,90,'M',dt).lift,0)
    const mid=run(WEATHER.rain.rain,83,'M',dt),heavy=run(1,83,'M',dt)
    assert.ok(mid.lift>.1&&mid.yaw>.004)
    assert.ok(heavy.lift>mid.lift&&run(1,83,'W',dt).lift<heavy.lift)
  }
  assert.ok(Math.abs(pool(0,2)-pool(length,2))<1e-10)
})

test('AI loses contact in standing water, then recovers without leaving the track',()=>{
  const c=newCar(),race=localRace(c,{laps:1,level:2},()=>{},()=>{})
  const [bot,...others]=race.bots
  for(const r of others)r.retired=true
  Object.assign(c,{rain:1,wet:1,raining:true})
  Object.assign(bot,{s:1300,distance:wrap(1300-timingLine),reaction:0,v:85})
  let peak=0,slip=0
  for(let i=0;i<700;i++){
    race.advance(.01)
    peak=Math.max(peak,bot.aqua||0)
    slip=Math.max(slip,Math.abs(bot.rotation||0))
    assert.ok(Number.isFinite(bot.v)&&Math.abs(bot.x)<roadHalf&&!bot.drs)
  }
  assert.ok(peak>.1&&slip>.001)
  assert.equal(bot.tyre,4)
  c.rain=0;race.advance(5)
  assert.ok(!bot.aqua&&!bot.slide)
})

test('Spray is concentrated behind moving cars and falls away with offset and distance',()=>{
  const close=wakeWater(9,0,65,.95)
  assert.ok(close>wakeWater(32,0,65,.95)&&close>wakeWater(9,1.5,65,.95))
  assert.equal(wakeWater(-6,0,65,1),0)
  assert.equal(wakeWater(16,0,0,1),0)
  assert.equal(wakeWater(16,0,65,0),0)
})

test('Even a brush has a stereo side. Pits, grass and gravel have distinct mixes',()=>{
  const c=Object.assign(newCar(),{s:1400,x:0})
  assert.equal(surfaceMix(c).edge,0)
  c.x=roadHalf-.94
  const brush=surfaceMix(c)
  assert.ok(brush.edge>0&&brush.edge<.5&&brush.pan>0)
  c.x=-c.x;assert.ok(surfaceMix(c).pan<0)
  c.x=10;assert.ok(surfaceMix(c).grass>.8)
  c.s=2200;assert.ok(surfaceMix(c).stones>.8&&surfaceMix(c).grass===0)
  c.pit=true;assert.equal(surfaceMix(c).stones,0)
})

test('Gravel texture rolls continuously at mobile sample rates with independent wheel noise',async()=>{
  const {rollingGravel}=await import('../surface-audio.js')
  for(const rate of [44100,48000]){
    const left=new Float32Array(rate),right=new Float32Array(rate)
    rollingGravel(left,rate,348)
    rollingGravel(right,rate,2291)
    let energy=0,peak=0,cross=0
    for(let i=0;i<rate;i++){
      energy+=left[i]**2
      peak=Math.max(peak,Math.abs(left[i]))
      cross+=left[i]*right[i]
    }
    const rms=Math.sqrt(energy/rate)
    assert.ok(rms>.07&&peak/rms<8)
    assert.ok(Math.abs(cross/energy)<.1)
    for(let i=0;i+440<rate;i+=440){
      let power=0
      for(let j=i;j<i+440;j++)power+=left[j]**2
      assert.ok(power/440>.025*rms*rms)
    }
  }
})

test('Standing water still matters while a fast medium-tyre pass remains controllable',()=>{
  for(const dt of [step,.01]){
    const car={}
    let peak=0,side=0
    for(let i=0;i<5/dt;i++){
      waterLift(car,1200+83*dt*i,1,83,1,1,'M',.25,dt)
      slideStep(car,dt,1)
      peak=Math.max(peak,Math.abs(car.rotation||0)*180/Math.PI)
      side=Math.max(side,Math.abs(car.drift||0))
    }
    assert.ok(peak>1&&peak<2.5&&side<.7,JSON.stringify({dt,peak,side}))
  }
})
test('Wet emergency stops reward rain tyres and retain the dry braking distance',()=>{
  function stop(wet,code){
    const c=Object.assign(newCar(),{s:1450,x:0,release:false,speed:65,wet,rain:wet,tyre:tyres.find(t=>t.code===code)})
    for(let tick=0;tick<3000&&c.speed>1;tick++)advance(c,{gas:0,brake:1,steer:0},{autoBrake:false},()=>{},()=>{})
    assert.ok(c.speed<=1)
    return c.progress
  }
  const dry=stop(0,'M'),wet=stop(1,'M'),intermediate=stop(1,'I'),full=stop(1,'W')
  assert.ok(Math.abs(dry-58.616)<.08)
  assert.ok(dry<full&&full<intermediate&&intermediate<wet&&wet<76)
})
