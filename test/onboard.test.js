import test from 'node:test'
import assert from 'node:assert/strict'
import {hill,length} from '../track.js'
import {roadAttitude} from '../onboard.js'

const attitude=(s,v=85,yaw=0)=>{
  const out={};roadAttitude(s,0,yaw,v,out);return out
}
test('The seat climbs and descends with the axles and goes level when sideways',()=>{
  for(const s of [hill.indexOf(Math.max(...hill)),hill.indexOf(Math.min(...hill))]){
    const {grade}=attitude(s)
    assert.ok(Math.abs(grade-hill[s])<.01)
    assert.ok(Math.abs(attitude(s,85,Math.PI/2).grade)<1e-8)
    assert.ok(Math.abs(attitude(s,85,Math.PI).grade+grade)<1e-8)
    assert.equal(attitude(s,-15).preview,0)
    assert.equal(attitude(s,0).preview,0)
  }
})
test('The forward scan leads the horizon both ways without a step at the seam',()=>{
  let rise=0,fall=0,previous=attitude(-.5)
  for(let s=0;s<=length;s+=.5){
    const a=attitude(s)
    assert.ok(Math.abs(a.preview)<=.034)
    assert.ok(Math.abs(a.grade+a.preview-previous.grade-previous.preview)<.006,`pitch step at ${s}`)
    rise=Math.max(rise,a.preview);fall=Math.min(fall,a.preview);previous=a
  }
  assert.ok(rise>.005&&fall<-.005)
  const seam=attitude(0)
  assert.ok(Math.abs(seam.grade-previous.grade)<1e-10&&Math.abs(seam.preview-previous.preview)<1e-10)
})
