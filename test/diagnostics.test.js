import {test} from 'node:test'
import assert from 'node:assert/strict'
import {recentFrames,summary} from '../diagnostics.js'

test('Live frame timings keep the newest samples when the ring wraps',()=>{
  const frames=new Float32Array(7)
  for(let i=0;i<25;i++){
    frames[i%7]=i+1
    assert.deepEqual([...recentFrames(frames,i+1,5)],Array.from({length:Math.min(i+1,5)},(_,k)=>Math.max(1,i-3)+k))
  }
  const stats=summary([100,...new Array(999).fill(10)])
  assert.equal(stats.low01,10)
  assert.ok(stats.fps>stats.low&&stats.low>stats.low01)
})
