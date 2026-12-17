import test from 'node:test'
import assert from 'node:assert/strict'
import {Standings} from '../standings.js'
import {createContacts} from '../contacts.js'
globalThis.localStorage={getItem:()=> 'suzuka'}
const {length,at,timingLine,wrap}=await import('../track.js')
delete globalThis.localStorage

test('Suzuka overpass clears Degner exit and closes at the grid',()=>{
  assert.equal(length,5807)
  const a=at(2321),b=at(4691)
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<2)
  assert.ok(b.y-a.y>8)
  assert.ok(at(0).equals(at(length)))
})
for(const laps of [1,3,5])test('Host orders sectors and counts '+laps+' laps',()=>{
  const grid=new Standings(length,timingLine,0,laps)
  grid.sample('a',wrap(timingLine+length/2),1000)
  assert.equal(grid.entries.get('a').next,0)
  for(let i=0;i<=length*laps;i+=1)grid.sample('a',wrap(timingLine+i),2000+i*15)
  const [row]=grid.table([{id:'a'}])
  assert.equal(row.lap,laps)
  assert.equal(row.finish,2000+length*laps*15)
  assert.equal(row.best,length*15)
  assert.equal(row.splits.length,3)
})
test('Rapier retains more tangential speed on rail than tyre wall',async()=>{
  const solver=await createContacts(.002)
  try{
    const rail=solver.resolve(24,88,1),tyres=solver.resolve(24,88,2)
    assert.ok(rail>tyres&&rail<=88&&tyres>0)
  }finally{solver.free()}
})

test('Every Suzuka terrain chunk has finite vertices',async()=>{
  const {chunk}=await import('../scenery.js')
  const {chunkCount}=await import('../track.js')
  for(let i=0;i<chunkCount;i++){
    const data=chunk(i*200,i===chunkCount-1?length:(i+1)*200)
    assert.ok(data.position.length>0&&data.position.every(Number.isFinite))
  }
})
