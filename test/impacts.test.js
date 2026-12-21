import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Scene} from 'three'
import {makeDebris} from '../debris.js'
import {trackFragments} from '../effects.js'
import {roadHalf,trackLimit} from '../track.js'
import {newCar,rivalImpact,advance,step,fitTyres} from '../drive.js'
import {resolvePairs} from '../race-contact.js'
import {launch,flightStep} from '../flight.js'
import {applyDamage,updateCondition,setDurability,packCondition,limping} from '../damage.js'

test('Disabled durability keeps all parts fresh without suppressing impact motion',()=>{
  const c=newCar(false);c.speed=70;c.skid=1
  rivalImpact(c,{normal:24,wheel:true,side:1,along:1,dv:-4,dx:-.6,spin:-2,force:1})
  updateCondition(c,65,200,true)
  assert.equal(c.speed,66);assert.ok(c.condition.slide>0)
  assert.deepEqual(c.condition.rubber,[1,1,1,1]);assert.equal(c.condition.body,1)
  assert.equal(c.condition.broken,0);assert.equal(c.condition.flat,0);assert.equal(c.condition.fragments.length,0)
})

test('Switching durability mid-slide suspends damage until the same car is serviced',()=>{
  const c=Object.assign(newCar(),{speed:58,timed:true,elapsed:82,release:false})
  const hit={normal:36,wheel:true,side:1,along:1,dv:-4,dx:-.6,spin:-2,force:1}
  rivalImpact(c,hit);updateCondition(c,54,.1,false)
  const worn=packCondition(c.condition),omega=c.condition.omega
  assert.ok(worn&&omega&&limping(c.condition))
  setDurability(c,false)
  assert.equal(packCondition(c.condition),0);assert.equal(c.condition.gripLoss,0)
  assert.equal(c.condition.omega,omega);assert.equal(c.speed,54);assert.equal(c.elapsed,82)
  rivalImpact(c,{...hit,side:-1,spin:2});updateCondition(c,50,200,true)
  const nextSpin=c.condition.omega
  assert.equal(packCondition(c.condition),0);assert.equal(c.speed,50)
  setDurability(c,true)
  assert.equal(packCondition(c.condition),worn);assert.equal(c.condition.omega,nextSpin)
  assert.equal(c.condition.fragments.length,0)
  setDurability(c,false);Object.assign(c,{service:true,speed:0,pit:true,s:c.box,x:17});fitTyres(c,c.tyre,2.5)
  assert.equal(c.durability,false);assert.equal(c.elapsed,84.5)
  setDurability(c,true)
  assert.equal(packCondition(c.condition),0);assert.ok(!limping(c.condition))
  applyDamage(c,12,1,1);assert.ok(c.condition.front<1)
})

test('A hard wheel hook spins the chassis across continuing forward momentum, a brush does not',()=>{
  function run(yaw){
    const c=Object.assign(newCar(),{s:1500,x:0,speed:76,release:false})
    const a={s:c.s,x:0,v:c.speed,yaw},b={s:c.s+2,x:1.97,v:50,yaw:0}
    let hit,peak=0
    resolvePairs([['a',a,1000],['b',b,1000]],7004,1000,new Map(),(id,h)=>{if(id==='a')hit=h})
    assert.ok(hit.wheel);rivalImpact(c,hit)
    for(let n=0;n<2000;n++){
      advance(c,{gas:0,brake:0,steer:0},{},()=>{},()=>{})
      peak=Math.max(peak,Math.abs(c.condition.rotation||0))
      if(n===Math.round(.4/step))assert.ok(c.s>1510&&Math.abs(c.x)<8)
    }
    assert.ok(!c.condition.slide&&!c.condition.omega&&Number.isFinite(c.speed))
    return peak
  }
  assert.equal(run(.03),0);assert.ok(run(.27)>Math.PI)
})

test('A severe oblique wall strike lifts the chassis; glances and a square stop do not',()=>{
  const c=newCar()
  assert.ok(!launch(c,80,7,1,1,'wall')&&!launch(c,80,79,1,1,'wall'))
  assert.ok(launch(c,80,51,1,1,'wall'))
  let high=0,roll=0
  for(let t=0;t<1600;t++){
    flightStep(c,step,58,c.condition)
    if(c.air){high=Math.max(high,c.air.height);roll=Math.max(roll,c.air.roll)}
  }
  assert.ok(high>.5&&high<3&&roll>.35&&c.land>0&&!c.air)
})

test('Offset wheel overlap launches only the closing car and airborne cars can clear a second impact',()=>{
  const c=Object.assign(newCar(),{speed:85,s:1200,x:0,release:false})
  const entries=[['a',{s:1200,x:0,v:85,yaw:0},0],['b',{s:1204.7,x:1.6,v:48,yaw:0},0]]
  resolvePairs(entries,7004,0,new Map(),(id,hit)=>{if(id==='a')rivalImpact(c,hit);else assert.ok(!hit.wheel)})
  assert.ok(c.air)
  let height=0,roll=0
  for(let t=0;t<2100;t++){
    advance(c,{gas:1,brake:0,steer:0},{},()=>{},()=>{})
    if(c.air){height=Math.max(height,c.air.height);roll=Math.max(roll,Math.abs(c.air.roll))}
  }
  assert.ok(height>1.1&&roll>Math.PI&&!c.air&&Number.isFinite(c.speed))
  entries[0][1].height=height
  resolvePairs(entries,7004,0,new Map(),()=>assert.fail('cars separated in height'))
})

test('A discarded wheel can be struck again after settling, not twice on one contact',()=>{
  const scene=new Scene(),c=newCar(),parts=Array.from({length:6},()=>new Group())
  const debris=makeDebris(scene,parts)
  c.s=1000;c.x=0;debris.release(c,{index:1,speed:0,normal:0})
  debris.update(c,8)
  c.speed=80
  let hit
  for(c.x=0;!hit&&c.x<12;c.x+=.05)hit=debris.hitWheel(c)
  assert.ok(hit?.wheel&&hit.normal>10);assert.equal(debris.hitWheel(c),undefined)
  assert.ok(debris.update(c,.1))
})

test('A side trip into gravel rolls onto the rear, while riding up a rear tyre pitches end over end',()=>{
  function touchdown(c,v){
    let high=0
    for(let i=0;i<1250&&!c.land;i++){
      flightStep(c,step,v,c.condition)
      high=Math.max(high,c.air.height)
    }
    assert.ok(c.land>0)
    return {high,...c.air}
  }
  const c=newCar()
  launch(c,58,47,1,-.5,'gravel')
  const trip=touchdown(c,42)
  assert.ok(trip.age>.78&&trip.age<1.1&&trip.high<2)
  assert.ok(Math.abs(trip.roll+3*Math.PI)<1&&trip.along===-1)
  const chaser=Object.assign(newCar(),{speed:86,s:1200,x:0,release:false})
  resolvePairs([['a',{s:1200,x:0,v:86,yaw:0},0],['b',{s:1204.7,x:.83,v:39,yaw:0},0]],7004,0,new Map(),(id,h)=>{
    if(id==='a')rivalImpact(chaser,h)
  })
  const ramp=touchdown(chaser,chaser.speed)
  assert.ok(ramp.high>3&&ramp.pitch>5.6&&Math.abs(ramp.roll)<1.5)
})

test('A board breaks into independently moving printed pieces; only a restart restores it',()=>{
  const scene=new Scene(),c=newCar(),parts=Array.from({length:6},()=>new Group())
  const debris=makeDebris(scene,parts,[{s:450,side:1,label:'100'}],()=>new Group())
  Object.assign(c,{s:448,speed:62,x:6})
  const board=scene.children[0],origin=board.position.clone()
  assert.equal(debris.hit(c),false)
  c.x=9;assert.ok(debris.hit(c));assert.ok(!debris.hit(c))
  applyDamage(c,34,1,1);debris.update(c,.15)
  const [face,batch]=board.children
  assert.equal(face.visible,false);assert.equal(scene.children.length,3)
  const {position,uv}=batch.geometry.attributes
  assert.ok(position.count>600&&uv.count===position.count)
  const first=batch.geometry.boundingSphere.radius
  for(let i=0;i<100;i++)debris.update(c,.1)
  assert.ok(batch.geometry.boundingSphere.radius>first+2)
  const settled=position.array.slice()
  const resting=scene.children.map(m=>m.position.clone())
  assert.equal(debris.update(c,90),false)
  assert.deepEqual(position.array,settled)
  assert.deepEqual(scene.children.map(m=>m.position),resting);assert.equal(resting.length,3)
  debris.clear();assert.equal(scene.children.length,1);assert.equal(board.children.length,1);assert.ok(face.visible)
  assert.deepEqual(board.position,origin);assert.ok(debris.hit(c))
})

test('Only wheels touching the trap throw gravel, including the outside pair before the car leaves the road',()=>{
  const scene=new Scene(),fx=trackFragments(scene,false),c=Object.assign(newCar(),{s:230,speed:63,x:trackLimit-.4})
  c.condition.broken=10
  assert.equal(fx.update(c,.05),false)
  c.condition.broken=0;fx.update(c,.05)
  assert.ok(scene.children[0].count>0)
  fx.clear();c.air={height:1};assert.equal(fx.update(c,.05),false)
  c.air=null;c.s=800;c.x=11;assert.equal(fx.update(c,.05),false)
})

test('Broken markers and gravel are reported only when they reach the racing surface',t=>{
  let seed=737
  t.mock.method(Math,'random',()=> (seed=seed*16807%2147483647)/2147483647)
  for(const travel of [0,-.55]){
    seed=737
    const c=Object.assign(newCar(false),{s:448,x:9,speed:52,travel})
    const board=makeDebris(new Scene(),[],[{s:450,side:1,label:'100'}],()=>new Group())
    assert.ok(board.hit(c));assert.ok(!c.hazards)
    board.update(c,4)
    if(!travel)assert.ok(!c.hazards)
    else{
      assert.equal(c.hazards.length,1);assert.equal(c.hazards[0].kind,'foam')
      assert.ok(c.hazards[0].s>450&&Math.abs(c.hazards[0].x)<roadHalf)
    }
  }
  for(const slipAngle of [-.3,.3]){
    const c=Object.assign(newCar(false),{s:230,x:trackLimit-.28,speed:75,slipAngle,skid:.8})
    const fx=trackFragments(new Scene(),false)
    for(let i=0;i<42;i++)fx.update(c,.04)
    if(slipAngle<0)assert.ok(!c.hazards)
    else assert.equal(c.hazards[0].kind,'gravel')
  }
})

test('Loaded tyres can be cut in deep gravel at high speed, a short straight crossing stays intact',()=>{
  const c=Object.assign(newCar(),{gravel:true,x:11,load:.8})
  for(let i=0;i<50;i++)updateCondition(c,83,.002,true)
  assert.equal(c.condition.flat,0)
  c.skid=1
  for(let i=0;i<300;i++)updateCondition(c,83,.002,true)
  assert.ok(c.condition.flat&&c.condition.flat!==15)
})

test('Loose gravel wears faster, and a thin casing fails earlier under sustained scrub',()=>{
  const run=(gravel,skid,rubber)=>{
    const c=newCar();c.gravel=gravel;c.skid=skid;c.condition.rubber.fill(rubber)
    for(let i=0;i<1300;i++)updateCondition(c,40,.002,true)
    return c.condition
  }
  const grass=run(false,0,1),loose=run(true,0,1),thin=run(true,0,.045)
  assert.ok(grass.rubber[0]>loose.rubber[0]&&thin.gripLoss>loose.gripLoss)
  assert.equal(thin.flat,0)
  const sliding=run(true,1,.025)
  assert.ok(sliding.stress[0]>=1);assert.equal(sliding.flat,15)
})
