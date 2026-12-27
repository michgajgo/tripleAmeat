import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,newCar,step} from '../drive.js'
import {groundForces,tyreShare} from '../ground-contact.js'

const idle={steer:0,gas:0,brake:0}
// Hold the car parallel to the road so only the ground slows it.
function coast({s,x,speed,seconds=8,input=idle,straight=true,wet=0}){
  const c=Object.assign(newCar(false),{s,x,speed,release:false,gear:5,wet})
  let time=0,distance=0,worst=0
  while(time<seconds&&(c.speed>0||input.gas)){
    if(straight){c.x=x;c.yaw=0;c.turnRate=0;c.s=s}
    const v=c.speed
    advance(c,input,{autoBrake:false},()=>{},()=>{})
    time+=step;distance+=c.speed*step;worst=Math.max(worst,(v-c.speed)/step)
  }
  return {c,time,distance,worst}
}

test('A car entering gravel at 200 km/h without brakes stops in about 105 m and 3.8 s',()=>{
  const {time,distance,worst}=coast({s:2200,x:11.5,speed:200/3.6})
  assert.ok(Math.abs(distance-105)<4,`${distance} m`)
  assert.ok(Math.abs(time-3.78)<.2,`${time} s`)
  assert.ok(worst<2.6*9.81,`${worst/9.81} g`)
})

test('Grass slows a coasting car by 0.4 to 0.7 g at speed and grips less when wet',()=>{
  const {c}=coast({s:1400,x:11.5,speed:200/3.6,seconds:1})
  const g=(200/3.6-c.speed)/9.81
  assert.ok(g>.4&&g<.72,`${g} g`)
  assert.ok(c.ground.grip<.45)
  const wet=coast({s:1400,x:11.5,speed:200/3.6,seconds:1,wet:1}).c
  assert.ok(wet.grip<c.grip*.85&&wet.ground.drag>c.ground.drag)
})

test('Two wheels on the loose surface pull the nose toward it on either side',()=>{
  for(const s of [1400,2200])for(const side of [-1,1]){
    const c=Object.assign(newCar(false),{s,x:side*8.7,speed:50})
    groundForces(c,50,step)
    const loose=[0,1,2,3].map(i=>c.ground.grass[i]+c.ground.stones[i])
    assert.ok(loose.filter(q=>q>.5).length===2,loose.join())
    assert.ok(c.ground.pull*side>0)
    const {c:run}=coast({s,x:side*8.7,speed:50,seconds:.3})
    assert.ok(run.pull*side>.004,`${run.pull}`)
    if(s===2200)assert.ok(Math.abs(run.pull)>.06)
  }
})

test('Sideways tyres plough harder, a light throttle bogs down and full throttle crawls out',()=>{
  const c=Object.assign(newCar(false),{s:2200,x:11.5,speed:30})
  const straight=groundForces(c,30,step).drag
  c.slipAngle=-1
  assert.ok(groundForces(c,30,step).drag>straight*1.3)
  assert.ok(coast({s:2200,x:11.5,speed:2,seconds:5,input:{...idle,gas:.2}}).c.speed<.4)
  const out=coast({s:2200,x:11.5,speed:.5,seconds:6,input:{...idle,gas:1}}).c
  assert.ok(out.speed>1.6&&out.speed<8,`${out.speed}`)
})

test('Picked-up dirt costs grip on rejoining and wears off within 200 to 400 metres',()=>{
  const c=Object.assign(newCar(false),{s:1400,x:11.5,speed:50})
  for(let i=0;i<500;i++)groundForces(c,50,step)
  assert.ok(c.ground.dirt>.9)
  c.x=0
  const first=groundForces(c,50,step).grip
  assert.ok(first>.8&&first<.9)
  for(let i=0;i<200/50/step;i++)groundForces(c,50,step)
  assert.ok(c.ground.dirt>.08)
  for(let i=0;i<220/50/step;i++)groundForces(c,50,step)
  assert.ok(c.ground.dirt<.03)
})

test('Standing water resists rolling wheels, not a flying car or a dry track',()=>{
  const c=Object.assign(newCar(false),{s:1420,x:1.7,wet:1,rain:1})
  const slow=groundForces(c,20,step).drag
  assert.ok(slow>0&&groundForces(c,60,step).drag>slow)
  c.air={height:1};assert.equal(groundForces(c,60,step).drag,0)
  c.air=null;c.wet=0;assert.equal(groundForces(c,60,step).drag,0)
})

test('Load transfer changes individual tyre forces, not the total normal force',()=>{
  for(const accel of [-45,0,14])for(const load of [-1.6,0,1.6]){
    const c=Object.assign(newCar(),{accel,load})
    const shares=[0,1,2,3].map(i=>tyreShare(c,i,16))
    assert.ok(shares.every(n=>n>0))
    assert.ok(Math.abs(shares.reduce((a,b)=>a+b)-1)<1e-12)
    assert.equal(Math.sign(shares[0]-shares[2]),Math.sign(-accel)||0)
    assert.equal(Math.sign(shares[0]-shares[1]),Math.sign(load))
  }
  function shoulder(accel,load,side=1){
    const c=Object.assign(newCar(),{s:1400,x:side*7.63,yaw:side*.37,load,accel})
    const g=groundForces(c,40,step)
    assert.deepEqual([...g.grass],side===1?[0,1,0,0]:[1,0,0,0])
    return g
  }
  const brake=shoulder(-20,0),gas=shoulder(11,0)
  assert.ok(brake.drag>gas.drag&&brake.grip<gas.grip)
  const outside=shoulder(-20,-1),mirror=shoulder(-20,1,-1)
  assert.ok(outside.drag>brake.drag&&outside.grip<brake.grip)
  assert.ok(Math.abs(mirror.drag-outside.drag)<1e-12)
  assert.ok(Math.abs(mirror.pull+outside.pull)<1e-12)
})

test('A single wheel can climb the bevel before the centre crosses the white stripe',()=>{
  const c=Object.assign(newCar(),{s:563,x:6.27,yaw:.24,release:false,speed:40,gear:4})
  advance(c,idle,{autoBrake:false},()=>{},()=>{})
  assert.ok(c.kerb)
  assert.deepEqual([...c.ground.kerbs].map(k=>k>.1),[false,true,false,false])
  assert.ok(c.springs[1]>c.springs[0])
  c.condition.broken=2
  groundForces(c,40,step)
  assert.equal(c.ground.kerbs[1],0)
  c.condition.broken=0;c.x=0
  groundForces(c,40,step)
  assert.ok(c.ground.kerbs.every(k=>!k))
})
