import test from 'node:test'
import assert from 'node:assert/strict'
import {newCar,capacity,pitSpeed,speedLimit} from '../drive.js'
import {localRace} from '../local-race.js'
import {timingLine,wrap,length,pitEntry,inPitBox} from '../track.js'
import {servicePlan} from '../damage.js'

test('Rivals commit before the split, stop at their own box, serve their actual work and rejoin',()=>{
  for(const reason of ['repair','wear','weather','battery']){
    const c=newCar(),race=localRace(c,{laps:20,level:2},()=>{},()=>{})
    const [r,...others]=race.bots
    for(const b of others)b.retired=true
    Object.assign(r,{s:pitEntry-355,distance:wrap(pitEntry-355-timingLine),v:66,energy:reason==='battery'?0:capacity,launched:true})
    if(reason==='repair'){r.condition.front=.35;r.condition.mounts[1]=.32;r.condition.flat=2}
    if(reason==='wear')r.condition.rubber.fill(.16)
    if(reason==='weather')Object.assign(c,{raining:true,rain:1,wet:.72})
    let held=0,last=r.distance,expected
    for(let n=0;n<7000;n++){
      race.advance(.01)
      assert.ok(r.distance>=last&&r.distance-last<1.2);last=r.distance
      if(r.divided)assert.ok(r.v<=pitSpeed+.001&&!r.drs&&!r.ersPower)
      if(r.service){
        assert.ok(r.stop.reason===reason&&inPitBox(r.s,r.x,r.stop.box)&&!r.v)
        held+=.01;expected=servicePlan(r.condition).duration
      }
      if(r.stops&&!r.pit)break
    }
    assert.equal(r.stops,1);assert.ok(!r.pit&&r.distance>length&&r.energy===capacity)
    assert.ok(Math.abs(held-expected)<.02&&r.condition.front===1&&r.damage===0)
    assert.equal(r.tyre,reason==='weather'?4:2)
  }
})

// Stage a straight-line duel away from the grid, with real race stepping.
function duel(level,index,lead,speed,x,side=0){
  const car=newCar();let contacts=0
  const race=localRace(car,{laps:1,level},()=>{},()=>contacts++)
  const bot=race.bots[index]
  for(const r of race.bots)r.retired=r!==bot
  const start=(r,s,x,v)=>Object.assign(r,{retired:false,s,x,v,reaction:0,distance:wrap(s-timingLine)})
  start(bot,1300,0,58)
  if(side)start(race.bots[1],1301,side*3.2,60)
  Object.assign(car,{s:1300+lead,speed,x})
  return {car,bot,run(ticks){
    for(let i=0;i<ticks;i++){car.s+=speed*.01;race.advance(.01)}
    assert.equal(contacts,0)
  }}
}

test('Every skill reaches the player limits and uses the same energy on a straight',()=>{
  for(const s of [1200,1700])for(const boost of [false,true]){
    const charge=[]
    for(const level of [0,1,2]){
      const race=localRace(newCar(),{level,laps:1},()=>{},()=>{})
      const [r,...rest]=race.bots
      for(const b of rest)b.retired=true
      Object.assign(r,{reaction:0,s,v:94,x:0,distance:wrap(s-timingLine),gear:8,gas:1,pass:boost?5:0,lane:0})
      race.advance(1.65)
      assert.equal(r.drs,s===1700);assert.equal(r.v,speedLimit(r.drs,boost))
      assert.equal(r.energy<capacity,boost);charge.push(r.energy)
    }
    assert.equal(new Set(charge).size,1)
  }
})

test('A failed pass between two rivals can hook a wheel, cause damage and end in a landing',()=>{
  const race=localRace(newCar(),{laps:10,level:2},()=>{},()=>assert.fail('player far away'))
  const [a,b,...rest]=race.bots
  for(const r of rest)r.retired=true
  for(const [r,s,x,v] of [[a,1300,0,86],[b,1305,1.55,43]])Object.assign(r,{s,x,v,travel:0,reaction:0,distance:wrap(s-timingLine)})
  race.advance(.01)
  assert.ok(a.air&&!b.air&&a.damage&&b.damage&&a.contacts===1&&b.contacts===1)
  race.advance(4)
  assert.ok(!a.air&&a.v<60/3.6&&!a.drs&&!a.ersPower&&a.s>1305)
})

test('Drivers vary their early defense by skill and keep a lane open once alongside',()=>{
  const covers=[0,1,2].map(level=>{
    let n=0
    for(let i=0;i<19;i++){
      const {bot,run}=duel(level,i,-27,67,2.2)
      run(70);if(bot.x>1.4)n++
    }
    return n
  })
  assert.ok(covers[0]>0&&covers[0]<covers[1]&&covers[1]<covers[2]&&covers[2]<19)
  const {bot,run}=duel(2,0,-3,67,2.5)
  run(65);assert.ok(bot.x<.3)
})

test('An overtaking driver selects the free side and clears the slower player',()=>{
  for(const side of [-1,1]){
    const {bot,car,run}=duel(2,0,22,43,0,side)
    run(220);assert.ok(bot.x*side< -2.2)
    run(60);assert.ok(bot.s>car.s+6)
  }
})

test('Unopposed drivers have identical launch, straight and corner speeds across levels',()=>{
  const speeds=level=>{
    const race=localRace(newCar(),{laps:1,level},()=>{},()=>{})
    const [leader,...rest]=race.bots
    for(const bot of rest)bot.retired=true
    return Array.from({length:400},()=>{race.advance(.1);return leader.v})
  }
  const baseline=speeds(0)
  assert.ok(Math.max(...baseline)>65)
  assert.deepEqual(speeds(1),baseline);assert.deepEqual(speeds(2),baseline)
})

test('The whole field can pass a stationary driver and finish at every level',()=>{
  function run(level){
    const c=newCar();let rows,contacts=0
    const race=localRace(c,{laps:1,level},r=>rows=r,()=>{contacts++})
    assert.equal(rows.length,20);assert.equal(rows[10].self,true)
    assert.equal(new Set(rows.map(r=>r.color)).size,20)
    for(let i=0;i<165;i++)race.advance(1)
    assert.equal(rows.at(-1).self,true)
    assert.equal(contacts,0)
    assert.ok(race.bots.every(r=>Number.isFinite(r.finish)))
    assert.ok(rows[10].finish>0)
  }
  for(const level of [0,1,2])run(level)
})

test('Lap targets count full circuits, with signed progress and no extra result after finishing',()=>{
  for(const laps of [1,3,5,10,20,25]){
    const c=newCar();let results=0,driver
    const race=localRace(c,{laps,level:1},(rows,lap,t,done)=>{
      driver=rows.find(r=>r.self);if(done){assert.equal(lap,laps);results++}
    },()=>{})
    c.s=timingLine;race.advance(.1);assert.equal(results,0)
    c.s-=10;race.advance(.2);assert.ok(Math.abs(driver.distance+10)<.001)
    for(let i=1;i<=laps*8;i++){
      c.s=wrap(timingLine+i*length/8);c.lap=1+Math.floor(i/8);race.advance(.2)
      assert.equal(results,i===laps*8?1:0)
    }
    race.advance(1);assert.equal(results,1);assert.ok(Math.abs(driver.distance-laps*length)<.001)
  }
})

test('Rival poses advance every frame at 60–240 Hz across the seam without moving contact state',()=>{
  for(const hz of [60,120,144,240]){
    const c=newCar(),race=localRace(c,{laps:3,level:1},()=>{},()=>{})
    const [bot,...rest]=race.bots
    for(const other of rest)other.retired=true
    Object.assign(bot,{s:length-4,distance:length-4-timingLine,v:65,x:0,reaction:0})
    c.s=1000
    race.advance(.03)
    let last=race.sample(bot).s
    for(let i=0;i<hz/5;i++){
      race.advance(1/hz)
      const before=bot.s,pose=race.sample(bot),speed=wrap(pose.s-last)*hz
      assert.equal(before,bot.s)
      assert.ok(Math.abs(speed-pose.v)<3.5,hz+' Hz, '+speed+' vs '+pose.v)
      last=pose.s
    }
    assert.ok(last<20)
  }
})

test('Mixed dry grid runs staggered stops and keeps the chosen tyres until service',()=>{
  const c=newCar(),race=localRace(c,{laps:3,level:2},()=>{},()=>{})
  const start=race.bots.map(b=>b.tyre)
  assert.deepEqual(new Set(start),new Set([0,1,2]))
  race.advance(.4)
  assert.deepEqual(race.bots.map(b=>b.tyre),start)
  for(const [j,r] of race.bots.entries()){
    r.s=pitEntry-325-j*7;r.distance=wrap(r.s-timingLine);r.v=54;r.x=0
  }
  race.advance(3)
  assert.ok(race.bots.some(b=>b.stop?.reason==='strategy'))
  assert.ok(race.bots.some(b=>!b.stop))
  assert.deepEqual(race.bots.map(b=>b.tyre),start)
})

test('No unnecessary pit detour on the way to the chequered flag',()=>{
  const race=localRace(newCar(),{laps:3,level:1},()=>{},()=>{})
  const [r,...rest]=race.bots
  for(const b of rest)b.retired=true
  const s=pitEntry-300
  Object.assign(r,{s,distance:2*length+wrap(s-timingLine),energy:0,v:56,reaction:0})
  race.advance(2)
  assert.ok(!r.stop&&!r.pit)
})
