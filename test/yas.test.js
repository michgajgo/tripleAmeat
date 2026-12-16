import test from 'node:test'
import assert from 'node:assert/strict'

// Course selection runs once per document, as in a real map switch.
globalThis.localStorage={getItem:key=>key==='triple-track'?'yas':null}
const {at,trackside,roadHalf,barrierX,length,inZone,grid,wrap}=await import('../track.js')
delete globalThis.localStorage

test('Yas Marina closes at the grid and has two independent DRS straights',()=>{
  assert.equal(length,5281)
  assert.ok(at(grid.s).distanceTo(at(wrap(grid.s+length)))<.0001)
  assert.equal(inZone(grid.s),false)
  assert.equal(inZone(1800),true)
  assert.equal(inZone(2448),false)
  assert.equal(inZone(3000),true)
  assert.equal(inZone(3500),false)
})

test('Yas Marina kerbs, fences and runoff advance with the road even inside the chicane',()=>{
  for(let s=0;s<length;s+=2){
    const t=Math.min(s+2,length),forward=at(t).sub(at(s))
    for(const side of [-1,1]){
      for(const offset of [roadHalf,barrierX,18]){
        const edge=trackside(t,side*offset).sub(trackside(s,side*offset))
        assert.ok(edge.dot(forward)>0,`reversed strip at ${s} m, offset ${side*offset}`)
      }
    }
  }
})
