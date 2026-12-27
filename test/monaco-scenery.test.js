import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.localStorage={getItem:key=>key==='triple-track'?'monaco':null}
const {at,heading,length,roadHalf,barrierX,trackside,piscineBridge}=await import('../track.js')
const {monacoDetails}=await import('../monaco-scenery.js')
delete globalThis.localStorage

test('Monaco: road and rail strips never turn back through the hairpin or harbour',()=>{
  for(let s=0;s<length;s+=2){
    const t=Math.min(s+2,length),forward=at(t).sub(at(s))
    for(const side of [-1,1])for(const edge of [roadHalf,barrierX]){
      assert.ok(trackside(t,side*edge).sub(trackside(s,side*edge)).dot(forward)>0,`strip at ${s} m`)
    }
  }
})

test('Piscine pedestrian bridge has an uninterrupted deck above the car and its supports outside the rail',()=>{
  const base=at(piscineBridge),angle=heading(piscineBridge)
  const x=pt=>-(pt.x-base.x)*Math.sin(angle)+(pt.z-base.z)*Math.cos(angle)
  const deck=[]
  monacoDetails(piscineBridge,(...quad)=>{
    const corners=quad.slice(0,4),edges=corners.map(x)
    if(Math.min(...edges)<-barrierX&&Math.max(...edges)>barrierX)deck.push(...corners.map(pt=>pt.y-base.y))
    if(corners.some(pt=>pt.y-base.y<2.4))assert.ok(edges.every(v=>Math.abs(v)>barrierX),'support inside the rail')
  })
  assert.ok(deck.length>0)
  assert.ok(Math.min(...deck)>=5.5)
})

test('Four qualifying laps put the crest and sector boundaries on the projected streets',async()=>{
  const {splits,timingLine}=await import('../circuit.js')
  assert.deepEqual(splits.map(m=>(m+timingLine)%length),[1045,2460])
  assert.ok(at(876).y>at(580).y+3)
  assert.ok(at(876).y>at(2400).y+39)
  assert.ok(Math.abs(at(3336).y-at(0).y)<.2)
})
