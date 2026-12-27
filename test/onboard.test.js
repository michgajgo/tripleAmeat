import test from 'node:test'
import assert from 'node:assert/strict'
import {hill,length,heading,angleDelta} from '../track.js'
import {Vector3} from 'three'
import {roadAttitude,mountDirection,viewHeading,cameraBank,labelClearance,cornerLook} from '../onboard.js'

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
    assert.equal(attitude(s,85,Math.PI/2).preview,0)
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

test('All four mounts stay aligned when driving straight across the hairpin approach and during steering',()=>{
  for(const mode of ['cockpit','chase','tcam','hood']){
    const dir=new Vector3()
    for(const fps of [30,60,120]){
      const straight=heading(175)
      for(let s=175;s<280;s+=.25){
        const oldYaw=straight-heading(s-.25),yaw=straight-heading(s)
        const angle=viewHeading(s,yaw,s-.25,oldYaw,.6)
        const pose=attitude(s,70,yaw)
        mountDirection(dir,angle,pose.grade,pose.preview,mode,1/fps,true)
        assert.ok(Math.abs(angleDelta(Math.atan2(dir.z,dir.x)-straight))<1e-9)
      }
      for(const angle of [0,.2,.5,0,-.2,-.5,Math.PI-.01,-Math.PI+.01,0]){
        mountDirection(dir,angle,.13,-.015,mode,1/fps,true)
        assert.ok(Math.abs(angleDelta(Math.atan2(dir.z,dir.x)-angle))<1e-9)
      }
    }
    assert.equal(Math.abs(cameraBank(1,.02,mode,0)),0)
    assert.equal(Math.abs(cameraBank(.05,0,mode,80)),0)
    assert.equal(cameraBank(.9,.018,mode,80),-cameraBank(-.9,-.018,mode,80))
  }
})

test('Interpolating a real spin across the timing line takes the short way around 180 degrees',()=>{
  const s=.02,prev=length-.03
  const before=Math.PI-.015,after=-Math.PI+.015
  for(const mix of [0,.25,.5,.75,1]){
    const yaw=viewHeading(s,after-heading(s),prev,before-heading(prev),mix)
    assert.ok(Math.abs(angleDelta(yaw-(after-.03*mix)))<1e-10)
  }
})

test('Rival labels disappear before a partial name is exposed next to the tower',()=>{
  const screen={width:896,height:414,left:0,top:0},tower={left:25,top:64,right:173,bottom:232}
  const size={x:2.4,y:.6}
  const fade=(x,y)=>labelClearance({x:(x-448)/40,y:(207-y)/40,z:-10},size,414/800,screen,tower)
  assert.equal(fade(153,94),0)
  assert.equal(fade(201,94),0)
  assert.ok(Math.abs(fade(226,94)-.5)<1e-8)
  assert.equal(fade(235,94),1)
  assert.equal(fade(119,257),1)
  assert.equal(fade(400,180),1)
})

test('Cockpit gaze follows only an actual steered turn, with no drift, overshoot or stale offset',()=>{
  const car={speed:45,turnRate:.74,steer:.8,condition:{}}
  for(const changes of [{turnRate:0},{steer:0},{steer:-1},{steer:.04},{speed:-15},{speed:0},{pit:true},{air:{}},{condition:{slide:.4}}]){
    assert.equal(cornerLook(0,{...car,...changes},.05,true),0)
  }
  assert.equal(cornerLook(.03,car,.016,false),0)
  for(const fps of [30,60,120]){
    let angle=0
    for(let i=0;i<fps/2;i++){
      const next=cornerLook(angle,car,1/fps,true)
      assert.ok(next>angle&&next<Math.PI/90)
      assert.equal(cornerLook(-angle,{...car,turnRate:-.74,steer:-.8},1/fps,true),-next)
      angle=next
    }
    assert.ok(Math.abs(angle-Math.PI/90*(1-Math.exp(-.5/.135)))<1e-9)
    for(let i=0;i<fps/2;i++)angle=cornerLook(angle,{...car,steer:0},1/fps,true)
    assert.equal(angle,0)
  }
})

test('Helmet travel under braking and lateral load is bounded and time-based',async()=>{
  const {helmetTravel}=await import('../onboard.js')
  const run=fps=>{
    const state={x:0,z:0},car={speed:75,load:3,accel:-72}
    for(let i=0;i<fps;i++)helmetTravel(state,car,1/fps,true)
    assert.ok(state.x>=-.016&&state.x<-.015&&state.z<=.019&&state.z>.018)
    return state
  }
  const low=run(30),high=run(120)
  assert.ok(Math.hypot(low.x-high.x,low.z-high.z)<1e-8)
  assert.deepEqual(helmetTravel(low,{load:0,accel:0},0,false),{x:0,z:0})
})
