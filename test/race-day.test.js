import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {driverMotion,mountVibration,shiftMotion} from '../onboard.js'
import {trackDetail} from '../track-detail.js'
import {supporters} from '../stands.js'
import {length} from '../track.js'

const neutral=()=>({bank:0,rate:0,brake:0,pulse:0,phase:0})
const car={speed:22,steer:.8,turnRate:.95,accel:-25,condition:{}}

test('Helmet rolls into the hairpin and unwinds consistently at 30, 60 and 120 Hz',()=>{
  function turn(hz,view,c=car){
    const rig=neutral()
    for(let i=0;i<hz/2;i++)driverMotion(rig,c,1/hz,view,true)
    return rig
  }
  const half=turn(30,'cockpit')
  assert.ok(half.bank<-.21&&half.bank>-.25)
  const mounted=turn(30,'tcam')
  assert.ok(Math.abs(mounted.bank)<.017)
  for(const hz of [60,120]){
    const rig=turn(hz,'cockpit')
    for(const key of Object.keys(rig))assert.ok(Math.abs(half[key]-rig[key])<1e-8,key)
    assert.equal(turn(hz,'cockpit',{...car,steer:-car.steer,turnRate:-car.turnRate}).bank,-rig.bank)
    for(let i=0;i<hz;i++)driverMotion(rig,{...car,steer:0,accel:0},1/hz,'cockpit',true)
    assert.ok(Math.abs(rig.bank)<.001&&rig.brake<.01)
  }
  for(const item of [{steer:0},{steer:-1},{speed:0},{turnRate:0},{condition:{slide:.4}}])
    assert.equal(Math.abs(turn(30,'cockpit',{...car,...item}).bank),0)
})
test('Motion settles after a kerb and clears immediately in the pits and with reduced motion',()=>{
  const rig=neutral()
  for(let i=0;i<30;i++){
    driverMotion(rig,{...car,kerb:true},1/60,'cockpit',true)
    assert.ok(Math.abs(mountVibration(rig,100,93))<.015)
  }
  assert.ok(rig.pulse>.98)
  driverMotion(rig,car,.25,'cockpit',true)
  assert.ok(rig.pulse<.07)
  for(const state of [{air:{}},{pit:true},{service:true},{release:true}]){
    driverMotion(rig,car,.1,'cockpit',true)
    assert.deepEqual(driverMotion(rig,{...car,...state},.01,'cockpit',true),neutral())
  }
  assert.deepEqual(driverMotion(rig,car,.01,'cockpit',false),neutral())
})
test('Seat plan is reproducible across chunk boundaries, keeps aisles open and fills every row',()=>{
  function snapshot(step){
    const out=[]
    for(let i=0;i<length;i+=step)supporters(i,i+step,fan=>{
      const {station,row,p,w,h,u,U,v,V}=fan
      assert.ok(station%24>=1.32)
      assert.ok(Number.isFinite(p.x+p.y+p.z)&&w>0&&w<.7&&h>1.1&&h<1.45)
      assert.ok(Math.min(u,U,v,V)>=0&&Math.max(u,U,v,V)<=1)
      out.push([station,row,u,w])
    })
    return out
  }
  const seats=snapshot(52)
  assert.ok(seats.length>9000)
  assert.equal(new Set(seats.map(x=>x[1])).size,11)
  assert.deepEqual(snapshot(200),seats)
})
test('High detail is opt-in, drops stale deliveries and keeps the standard surface on network failure',async()=>{
  const keys=['asphalt','grass','sand','concrete','pitSurface']
  const u={detailMaps:{value:new Vector3()}}
  const fallback={colorSpace:'sRGB',anisotropy:4}
  for(const k of keys)u[k]={value:fallback}
  let loads=0,dropped=0,release
  const large=()=>({dispose(){dropped++}})
  const detail=trackDetail(u,async()=>{
    loads++
    if(loads===1)return new Promise(r=>{release=r})
    if(loads===4)throw Error('offline')
    return large()
  },()=>{})
  await detail(false);assert.equal(loads,0)
  const pending=detail(true)
  await detail(false);release(large());await pending
  assert.equal(u.asphalt.value,fallback);assert.equal(dropped,1)
  await detail(true);await detail(true)
  assert.equal(loads,6);assert.equal(u.sand.value,fallback)
  assert.equal(u.grass.value.colorSpace,'sRGB')
  assert.deepEqual(u.detailMaps.value.toArray(),[1,1,1])
  await detail(false);assert.equal(dropped,5)
  assert.ok(keys.every(k=>u[k].value===fallback))
})

test('Gear shifts ease in and out without a camera step on either shift length',()=>{
  for(const t of [0,.081,.102])assert.equal(shiftMotion(t),0)
  assert.ok(shiftMotion(.02)>0&&shiftMotion(.06)<0)
  for(const t of [.001,.080])assert.ok(Math.abs(shiftMotion(t))<1e-6)
})
