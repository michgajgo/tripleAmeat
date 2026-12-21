import test from 'node:test'
import assert from 'node:assert/strict'
import {Standings} from '../standings.js'
import {createContacts} from '../contacts.js'
globalThis.localStorage={getItem:()=> 'suzuka'}
const {length,at,timingLine,wrap,inZone}=await import('../track.js')
delete globalThis.localStorage

test('Suzuka overpass clears Degner exit and closes at the grid',()=>{
  assert.equal(length,5807)
  const a=at(2321),b=at(4691)
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<2)
  assert.ok(b.y-a.y>8)
  assert.ok(at(0).equals(at(length)))
})
test('Suzuka has one continuous DRS zone across the start line',()=>{
  for(let s=0;s<length;s++)assert.equal(inZone(s),s>=5660||s<270)
})
test('The tenth solid grid slot can report its position immediately after green',()=>{
  const board=new Standings(length,timingLine,1000,1,true)
  const players=[{id:'last',slot:9},{id:'host',slot:0}]
  assert.equal(board.table(players)[1].gap,72)
  board.sample('last',timingLine-82.7,1020,9)
  assert.equal(board.entries.get('last').time,1020)
  assert.equal(board.entries.get('last').next,0)
})

test('Spectators stream across the start seam, simplify at distance and clean up',async()=>{
  const {spectators}=await import('../spectators.js')
  const {Scene}=await import('three')
  const scene=new Scene(),update=spectators(scene,false)
  update(length-1,false)
  const first=scene.children[0]
  assert.ok(first.visible)
  const full=first.geometry.index.count
  update(98,true)
  assert.ok(first.visible&&first.geometry.index.count<full)
  update(900,false)
  assert.equal(first.visible,false)
  update.dispose()
  assert.equal(scene.children.length,0)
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

test('Suzuka road edges, barriers and slopes keep their orientation through the chicane',async()=>{
  const {trackside,roadHalf,barrierX,hill}=await import('../track.js')
  for(let s=0;s<length;s+=2){
    const t=Math.min(length,s+2)
    const forward=at(t).sub(at(s))
    assert.ok(Math.abs(hill[s])<.09)
    for(const x of [roadHalf,barrierX,25,56])for(const sign of [-1,1]){
      const edge=trackside(t,sign*x).sub(trackside(s,sign*x))
      assert.ok(forward.dot(edge)>0,`Reversed at ${s}, offset ${sign*x}`)
    }
  }
})

test('The overpass has a continuous grade, dry shelter and clearance below its lowest girders',async()=>{
  const {hill}=await import('../track.js')
  const {rainExposure}=await import('../wet-grip.js')
  assert.equal(rainExposure(2321),0)
  assert.equal(rainExposure(4691),1)
  for(let i=-27;i<=27;i++){
    assert.ok(Math.abs(hill[4691+i]-hill[4691])<.001)
    assert.ok(at(4691+i).y-1.48-at(2321+i).y>6.5)
  }
  for(let s=2290;s<2350;s++)for(const side of [-1,1]){
    for(const pier of [4654,4728])for(const x of [-12.12,-3.78,3.78,12.12]){
      const p=at(pier,x),edge=at(s,side*14.1)
      assert.ok(Math.hypot(p.x-edge.x,p.z-edge.z)>4)
    }
  }
})
