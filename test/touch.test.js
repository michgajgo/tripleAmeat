import test from 'node:test'
import assert from 'node:assert/strict'
import {bindPads} from '../touch.js'

test('Releasing one finger does not release a second pedal or steering contact',()=>{
  const root=new EventTarget(),held=new Set()
  const buttons=['gas','left'].map(input=>Object.assign(new EventTarget(),{
    dataset:{input},closest(){return this},classList:{toggle(_,down){if(down)held.add(input);else held.delete(input)}}
  }))
  root.querySelectorAll=()=>buttons
  const pads=bindPads(root,()=>{})
  const touch=(type,...ids)=>root.dispatchEvent(Object.assign(new Event(type),{
    changedTouches:ids.map(identifier=>({identifier,target:buttons[identifier%2]}))
  }))
  touch('touchstart',0,1,2)
  touch('touchend',0)
  assert.deepEqual([...held],['gas','left'])
  touch('touchcancel',1)
  assert.equal(pads.pressed('left'),false)
  assert.equal(pads.pressed('gas'),true)
  pads.clear();assert.equal(held.size,0)
})
