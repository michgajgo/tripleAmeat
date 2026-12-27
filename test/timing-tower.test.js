import assert from 'node:assert/strict'
import test from 'node:test'
import {gapText,phoneDisplay,phoneRanks} from '../timing-tower.js'
import {summary} from '../diagnostics.js'

test('tower gaps stay within seven characters',()=>{
  assert.equal(gapText(421),'+0.421')
  assert.equal(gapText(99999),'+99.999')
  assert.equal(gapText(99999.7),'+100.0')
  assert.equal(gapText(120345),'+120.3')
  assert.equal(gapText(NaN),'—')
  for(let ms=0;ms<3e6;ms+=317)assert.ok(gapText(ms).length<=7,gapText(ms))
})
test('the performance panel averages frame time rather than instantaneous rates',()=>{
  const s=summary([...Array(99).fill(16),50])
  assert.ok(Math.abs(s.fps-100000/(99*16+50))<1e-9)
  assert.equal(s.low,20)
  assert.equal(s.over33,1)
})

test('Phones show seven places in either orientation and tablets keep the full field',()=>{
  assert.equal(phoneRanks,7)
  const touch={maxTouchPoints:5}
  for(const [width,height] of [[390,844],[896,414],[568,320],[599,1024]]){
    assert.ok(phoneDisplay(touch,{width,height}))
    assert.ok(!phoneDisplay({maxTouchPoints:0},{width,height}))
  }
  assert.ok(!phoneDisplay(touch,{width:600,height:960}))
  assert.ok(!phoneDisplay(touch,{width:1024,height:768}))
})
