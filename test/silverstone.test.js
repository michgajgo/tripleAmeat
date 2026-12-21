import test from 'node:test'
import assert from 'node:assert/strict'
import {gridGap} from '../standings.js'

globalThis.localStorage={getItem:key=>key==='triple-track'?'silverstone':null}
const {circuit,courseName}=await import('../circuit.js')
const {grid,at,trackside,wrap,length,hill,heading,roadHalf,inZone,pitEntry,teamBox,pitWall,pitWallEnd,
  pitWallStart,chunkCount,drsZones,barrierX,angleDelta,timingLine}=await import('../track.js')
const {chunk,markerPlan}=await import('../scenery.js')
const {newCar,advance,fitTyres}=await import('../drive.js')
const {localRace}=await import('../local-race.js')
const {validLap}=await import('../leaderboard.js')
delete globalThis.localStorage

test('Silverstone uses Hamilton Straight, 22 staggered slots, two zones and a dedicated ranking',()=>{
  assert.equal(circuit,'silverstone')
  assert.equal(courseName,'실버스톤')
  assert.equal(length,5891)
  assert.ok(validLap(circuit,85000)&&!validLap(circuit,48000))
  assert.ok(at(0).equals(at(length)))
  assert.equal(timingLine%2,0)
  for(let i=0;i<22;i++){
    const s=grid.s-i*gridGap
    assert.ok(s<timingLine&&s>pitWallStart)
    assert.ok(Math.abs(angleDelta(heading(s)-heading(grid.s)))<.04)
    assert.ok(!inZone(s))
  }
  assert.equal(drsZones.length,2)
  assert.equal(markerPlan.filter(b=>b.label==='DRS').length,2)
  assert.ok(inZone(1200)&&inZone(4300)&&!inZone(3150))
  let min=Infinity,max=-Infinity
  for(let i=0;i<length;i++){
    const y=at(i).y
    min=Math.min(min,y);max=Math.max(max,y)
    assert.ok(Math.abs(hill[i])<.04)
  }
  assert.ok(max-min>10&&max-min<13)
})

test('Silverstone road, kerbs and variable escape roads have no reversed strips or invalid meshes',()=>{
  for(let s=0;s<length;s+=2){
    const t=Math.min(length,s+2),forward=at(t).sub(at(s))
    for(const x of [roadHalf,8.7,barrierX,25,50])for(const side of [-1,1]){
      const edge=trackside(t,x*side).sub(trackside(s,x*side))
      assert.ok(forward.dot(edge)>0,`Fold at ${s} m, ${x*side} m lateral`)
    }
  }
  for(let n=-1;n<chunkCount;n++){
    const data=n<0?chunk(0,length,true):chunk(n*200,n===chunkCount-1?length:n*200+200)
    assert.ok(data.position.length&&data.position.every(Number.isFinite))
    assert.ok(data.uv.every(Number.isFinite)&&data.index.every(k=>k<data.position.length/3))
    assert.equal(data.offsets.at(-1),data.index.length)
  }
})

test('The pit divider and each assigned stall stay on the paved side',()=>{
  assert.ok(pitEntry<pitWallStart&&pitWall(0)&&!pitWall(pitWallEnd))
  for(let slot=0;slot<10;slot++){
    const c=newCar()
    Object.assign(c,{box:teamBox(slot),pit:true,s:teamBox(slot)-3.61,x:17.6,release:false,speed:23,boost:true})
    advance(c,{gas:1,brake:0,steer:0},{},()=>{},()=>{})
    assert.ok(c.service&&!c.boost&&c.limiter)
    fitTyres(c,c.tyre,2.6)
    assert.ok(!c.service&&c.boxServed)
    assert.ok(Math.abs(c.s-c.box)<=3.6&&wrap(c.s)<timingLine)
  }
})

test('A full Silverstone grid can clear a stopped player and finish a wet lap',()=>{
  const c=Object.assign(newCar(),{rain:1,wet:1,raining:true})
  let hits=0
  const race=localRace(c,{level:2,laps:1},()=>{},()=>hits++)
  for(let t=0;t<145;t++)race.advance(1)
  assert.equal(hits,0)
  assert.ok(race.bots.every(b=>b.finish>70&&b.finish<145&&b.tyre===4))
})
