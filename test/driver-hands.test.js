import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {driver} from '../driver-hands.js'
import {buttons} from '../steering-layout.js'

import {readFile} from 'node:fs/promises'
import {loadGlove,handShape} from '../hand-shape.js'

const mesh=await readFile(new URL('../art/glove.bin',import.meta.url))
await loadGlove(new URL('data:application/octet-stream;base64,'+mesh.toString('base64')))
test('Baked glove keeps all finger weights with a bounded triangle count',()=>{
  const {triangles,joints,weights,position}=handShape()
  assert.ok(triangles.length/3<6000&&triangles.every(i=>i<position.length/3))
  for(let i=0;i<weights.length;i+=4){
    assert.ok(Math.abs(weights[i]+weights[i+1]+weights[i+2]+weights[i+3]-1)<1e-5)
    assert.ok(Math.max(joints[i],joints[i+1],joints[i+2],joints[i+3])<5)
  }
})

function rig(){
  const wheel=new T.Group(),cabin=new T.Group(),cloth={}
  for(const key of ['back','leather','suede','thread'])cloth[key]=new T.MeshStandardMaterial()
  cabin.add(wheel)
  wheel.rotation.order='XZY';wheel.rotation.x=-.23;wheel.position.set(0,.735,-.334)
  const move=driver(wheel,cabin,{},cloth)
  const motion={leftReach:0,rightReach:0,right:'pit',drs:0,tyre:0,pit:0,es:0,up:0,down:0}
  return {wheel,cabin,motion,pose:()=>move(motion,new T.Vector3())}
}

const point=new T.Vector3()
// Skin as the renderer draws it, in the wheel's own space.
function skinPoints(wheel,side){
  const hand=wheel.getObjectByName(side+'Hand')
  wheel.updateMatrixWorld(true)
  return Array.from({length:hand.geometry.attributes.position.count},(_,i)=>hand.getVertexPosition(i,point).clone())
}

test('Thumb pads follow all four physical button faces through their full 3.2 mm travel',()=>{
  const {wheel,motion,pose}=rig()
  for(const [action,[x,y]] of Object.entries(buttons)){
    const side=x<0?'left':'right'
    if(x>0)motion.right=action
    for(let step=0;step<=8;step++){
      motion.leftReach=motion.rightReach=step/8
      pose()
      assert.ok(skinPoints(wheel,side).every(p=>Number.isFinite(p.x+p.y+p.z)))
    }
    for(const press of [0,.5,1]){
      motion[action]=press
      pose()
      let nearest=Infinity
      for(const p of skinPoints(wheel,side))if(Math.hypot(p.x-x,p.y-y)<.0066)nearest=Math.min(nearest,p.z)
      assert.ok(Math.abs(nearest-(.031-.0032*press))<.0005,`${action} cap contact ${nearest}`)
    }
    motion[action]=0
  }
})

test('The closed hand wraps the grip on every side and presses its padding by under 2 mm',()=>{
  const {wheel,pose}=rig()
  pose()
  for(const [side,sign] of [['left',-1],['right',1]]){
    const near=skinPoints(wheel,side).filter(p=>Math.abs(p.y)<.012&&Math.hypot(p.x*sign-.157,p.z)<.032)
    const held=new Set()
    for(const p of near){
      const x=p.x*sign-.157,r=Math.hypot(x,p.z)
      assert.ok(r>.016,`${side} grip depth ${r}`)
      held.add(Math.round(Math.atan2(p.z,x)/(Math.PI/6)))
    }
    assert.ok(held.size>=7,`${side} contact around ${held.size*30} degrees`)
  }
})

test('Paddle pulls curl the index finger and lock-to-lock steering leaves the palm on the grip',()=>{
  const {wheel,cabin,motion,pose}=rig()
  pose()
  for(const side of ['left','right']){
    const before=skinPoints(wheel,side),cuff=cabin.getObjectByName(side+'Cuff')
    const hand=cuff.position.clone().applyMatrix4(wheel.matrix.clone().invert())
    const tip=before.reduce((best,p,i)=>p.z<before[best].z?i:best,0)
    for(const turn of [-1.31,0,1.31]){
      wheel.rotation.z=turn
      motion.down=side==='left'?1:0;motion.up=1-motion.down
      pose()
      const after=skinPoints(wheel,side)
      assert.ok(after[tip].z-before[tip].z>.004,'fingertip draws the paddle toward the driver')
      const still=after.filter((p,i)=>before[i].z>.03&&p.distanceTo(before[i])>1e-5)
      assert.equal(still.length,0)
      assert.ok(hand.clone().applyMatrix4(wheel.matrix).distanceTo(cuff.position)<1e-6)
    }
    motion.down=motion.up=0;wheel.rotation.z=0;pose()
  }
})
