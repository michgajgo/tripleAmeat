import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {driver} from '../driver-hands.js'
import {buttons} from '../steering-layout.js'

function rig(){
  const wheel=new T.Group(),cabin=new T.Group(),cloth={}
  for(const key of ['back','leather','suede','thread','thumb'])cloth[key]=new T.MeshStandardMaterial()
  cabin.add(wheel)
  wheel.rotation.order='XZY';wheel.rotation.x=-.23;wheel.position.set(0,.735,-.334)
  const move=driver(wheel,cabin,{},cloth)
  const motion={leftReach:0,rightReach:0,right:'pit',drs:0,tyre:0,pit:0,es:0,up:0,down:0}
  return {wheel,cabin,motion,pose:()=>move(motion,new T.Vector3())}
}

test('Thumb surfaces follow all four physical button faces through their full 3.2 mm travel',()=>{
  const {wheel,motion,pose}=rig()
  for(const [action,[x,y]] of Object.entries(buttons)){
    const mesh=wheel.getObjectByName(x<0?'leftThumb':'rightThumb')
    if(x>0)motion.right=action
    const skin=mesh.geometry.attributes.position
    for(let step=0;step<=16;step++){
      motion.leftReach=motion.rightReach=step/16
      pose()
      assert.ok(skin.array.every(Number.isFinite))
    }
    for(const press of [0,.25,.5,.75,1]){
      motion[action]=press
      pose()
      let nearest=Infinity
      for(let i=0;i<skin.count;i++){
        if(Math.hypot(skin.getX(i)-x,skin.getY(i)-y)<.0066)nearest=Math.min(nearest,skin.getZ(i))
      }
      assert.ok(Math.abs(nearest-(.031-.0032*press))<.0003,action+' cap contact')
    }
    motion[action]=0
  }
})

test('Paddle pulls and lock-to-lock steering leave the grip attached and the thumb buffers untouched',()=>{
  const {wheel,cabin,motion,pose}=rig()
  pose()
  for(const side of ['left','right']){
    const skin=wheel.getObjectByName(side+'Thumb').geometry.attributes.position,version=skin.version
    const cuff=cabin.getObjectByName(side+'Cuff'),finger=wheel.getObjectByName(side+'Index')
    const hand=cuff.position.clone().applyMatrix4(wheel.matrix.clone().invert())
    for(const turn of [-1.31,0,1.31]){
      wheel.rotation.z=turn
      motion.down=side==='left'?1:0;motion.up=1-motion.down
      pose()
      assert.ok(Math.abs(finger.rotation.y)>.1)
      assert.ok(hand.clone().applyMatrix4(wheel.matrix).distanceTo(cuff.position)<1e-6)
      assert.equal(skin.version,version)
    }
  }
})
