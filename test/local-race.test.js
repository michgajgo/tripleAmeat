import test from 'node:test'
import assert from 'node:assert/strict'
import {newCar} from '../drive.js'
import {localRace} from '../local-race.js'
import {timingLine,wrap,length} from '../track.js'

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

test('Drivers vary their early defense by skill and keep a lane open once alongside',()=>{
  const covers=[0,1,2].map(level=>{
    let n=0
    for(let i=0;i<21;i++){
      const {bot,run}=duel(level,i,-27,67,2.2)
      run(70);if(bot.x>1.4)n++
    }
    return n
  })
  assert.ok(covers[0]>0&&covers[0]<covers[1]&&covers[1]<covers[2]&&covers[2]<21)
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

test('The field can pass a stationary driver and pro pace beats normal over a complete race',()=>{
  function run(level){
    const c=newCar();let rows,contacts=0
    const race=localRace(c,{laps:1,level},r=>rows=r,()=>{contacts++})
    assert.equal(rows.length,22);assert.equal(rows[10].self,true)
    assert.equal(new Set(rows.map(r=>r.color)).size,22)
    for(let i=0;i<165;i++)race.advance(1)
    assert.equal(rows.at(-1).self,true)
    assert.equal(contacts,0)
    assert.ok(race.bots.every(r=>Number.isFinite(r.finish)))
    return rows[10].finish
  }
  assert.ok(run(2)<run(0))
})

test('Lap targets count full circuits, with signed progress and no extra result after finishing',()=>{
  for(const laps of [1,3,5,10]){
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
