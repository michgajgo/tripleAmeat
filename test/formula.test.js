import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {detailLevel,middleRig,horizonGeometry} from '../formula-lod.js'
import {firingHz,torqueDemand} from '../power-unit.js'
import {advance,newCar,step} from '../drive.js'
import {roadProfile} from '../road-profile.js'
import {twill} from '../finishes.js'
import {speedPlan,line} from '../trajectory.js'

test('GLB is self contained, metre scale, with the existing independent steering and damage pivots',async()=>{
  const raw=await readFile(new URL('../art/formula.glb',import.meta.url))
  const {scene}=await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length),'')
  const expected={Hub0:[-.839,.365,-1.54],Hub1:[.839,.365,-1.54],Hub2:[-.789,.365,1.58],Hub3:[.789,.365,1.58],
    FrontWing:[0,.18,-2.4],RearWing:[0,.73,2.08],Flap:[0,.946,2.21]}
  for(const [name,pos] of Object.entries(expected))
    assert.ok(scene.getObjectByName(name).position.distanceTo(new T.Vector3(...pos))<1e-5,name)
  for(const mesh of scene.children){
    for(const key of ['position','normal','color'])assert.ok(mesh.geometry.attributes[key].array.every(Number.isFinite))
    const normal=mesh.geometry.attributes.normal
    for(let i=0;i<normal.count;i++)
      assert.ok(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<.01,mesh.name)
  }
  const rig=()=>middleRig(scene,new T.MeshStandardMaterial(),new T.MeshBasicMaterial())
  const a=rig(),b=rig()
  const get=(name,car=a)=>car.model.getObjectByName(name)
  a.pose(1,.5,1.43,1|16|32|128,.04,.05)
  assert.equal(get('Hub0').visible,false)
  assert.equal(get('Hub0',b).visible,true)
  assert.equal(get('Hub1').scale.y,.77)
  assert.equal(get('FrontWing').visible,false)
  assert.equal(get('Flap').parent.visible,false)
  assert.equal(get('Hub2').rotation.y,0)
  assert.equal(get('Hub1').rotation.y,-.17)
  assert.equal(get('Paint').geometry,get('Paint',b).geometry)
  assert.notEqual(get('Paint').material,get('Paint',b).material)
  a.pose(0,0,.32,0,0,0)
  for(const name of Object.keys(expected))assert.equal(get(name).visible,true)
  assert.equal(get('Hub1').scale.y,1)
  assert.equal(get('Flap').rotation.x,.32)
  a.dispose();b.dispose()
})

test('four detail levels use hysteresis and never restore detached parts in the distance',()=>{
  assert.deepEqual([150,60,23,6].map(p=>detailLevel(0,p,0)),[0,1,2,3])
  assert.equal(detailLevel(0,99,0),0)
  assert.equal(detailLevel(1,104,0),1)
  assert.equal(detailLevel(3,7,16),1)
  assert.equal(detailLevel(3,170,1),0)
  const g=horizonGeometry()
  assert.ok(g.index.count/3<120)
  g.dispose()
})

test('road lookup is periodic and includes braking zones, weave normals are non-colour mipmapped data',()=>{
  const road=roadProfile(line,speedPlan(1)),carbon=twill(2,3)
  for(const texture of [road,carbon]){
    assert.equal(texture.colorSpace,T.NoColorSpace)
    assert.equal(texture.wrapS,T.RepeatWrapping)
  }
  assert.ok(road.image.data.some((v,i)=>i%2&&v>64))
  assert.equal(carbon.generateMipmaps,true)
  road.dispose();carbon.dispose()
})

test('V6 crank rate and torque demand distinguish lift, coast, load and drag',()=>{
  assert.equal(firingHz(10000),500)
  assert.equal(firingHz(12000),600)
  const c=newCar()
  c.speed=96;c.gas=1
  const high=torqueDemand(c)
  assert.ok(high>.95&&high<=1)
  c.speed=26
  assert.ok(torqueDemand(c)<high)
  c.gas=0
  assert.equal(torqueDemand(c),0)
})

test('fixed input produces the same pose and tyre loads at 30, 60, 120 and 240 Hz',()=>{
  assert.equal(step,.002)
  function run(hz){
    const car=newCar()
    let tick=0
    for(let f=1;f<=hz*4;f++){
      const until=Math.floor(f*500/hz)
      while(tick<until){
        const input={gas:tick<1400?1:0,brake:tick>=1400?.52:0,steer:tick>750&&tick<900?.16:0}
        advance(car,input,{precision:true,autoBrake:true},()=>{},()=>{})
        tick++
      }
    }
    assert.equal(tick,2000);assert.ok(car.speed>0)
    return [car.s,car.x,car.speed,car.yaw,car.gear,car.spin,car.grip,car.elapsed,...car.springs,...car.condition.rubber]
  }
  for(const hz of [30,120,240])assert.deepEqual(run(hz),run(60))
})