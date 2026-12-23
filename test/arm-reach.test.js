import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {armReach,FOREARM,UPPER} from '../arm-reach.js'

const wheel=new T.Object3D();wheel.rotation.order='XZY';wheel.position.set(0,.711,-.403);wheel.rotation.x=-.23
function grip(sign,angle){
  wheel.rotation.z=angle;wheel.updateMatrix()
  return [new T.Vector3(.18*sign,-.064,.081).applyMatrix4(wheel.matrix),new T.Vector3(.012*sign,-.047,.045).normalize().applyQuaternion(wheel.quaternion)]
}
for(const sign of [-1,1])test(`${sign<0?'Left':'Right'} arm keeps its length and folds smoothly from lock to lock`,()=>{
  const solve=armReach(sign),seat=new T.Vector3(.205*sign,.6,.185);let last,worst=0,step=0
  for(let a=-1.31;a<=1.31;a+=.02){
    const [wrist,hand]=grip(sign,a),{elbow,shoulder,bend}=solve(wrist,seat,hand)
    assert.ok(Math.abs(elbow.distanceTo(wrist)-FOREARM)<1e-6)
    assert.ok(Math.abs(elbow.distanceTo(shoulder)-UPPER)<1e-6)
    assert.ok(shoulder.distanceTo(seat)<1e-6,'the shoulder stays in the seat')
    assert.ok(elbow.y<shoulder.y+.12&&elbow.x*sign>0,'the elbow hangs on its own side')
    worst=Math.max(worst,bend);if(last)step=Math.max(step,last.distanceTo(elbow))
    last=elbow.clone()
  }
  assert.ok(worst<70*Math.PI/180,`wrist bends ${(worst*180/Math.PI).toFixed(1)} degrees`)
  assert.ok(step<.008,`elbow jumps ${step}`)
})
test('A palm out of reach brings the shoulder forward and a straight arm keeps its last bend',()=>{
  const solve=armReach(1),seat=new T.Vector3(.2,.6,.2),hand=new T.Vector3(0,-.7,.7)
  const near=solve(new T.Vector3(.2,.6,-.3),seat,hand).elbow.clone()
  const far=solve(new T.Vector3(.2,.6,-.9),seat,hand)
  assert.ok(far.shoulder.z<seat.z&&Number.isFinite(far.elbow.y))
  assert.ok(Math.abs(far.elbow.distanceTo(far.shoulder)-UPPER)<1e-6)
  assert.ok(solve(new T.Vector3(.2,.6,-.3),seat,hand).elbow.distanceTo(near)<1e-6)
})
