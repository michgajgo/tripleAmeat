import test from 'node:test'
import assert from 'node:assert/strict'
import {newCar} from '../drive.js'
import {localRace} from '../local-race.js'
import {timingLine,wrap,length} from '../track.js'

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
