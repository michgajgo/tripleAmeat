import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera, Vector3} from 'three'
import {arrangePlates,circuitDiagram} from '../race-graphics.js'
import {at,timingLine} from '../track.js'
import {wetReflection} from '../wet-reflection.js'
import {createConditions} from '../conditions.js'

test('Full course map uses the track timing line, closed loop and three separated sector numbers',()=>{
  const {sectors,project,route,finish}=circuitDiagram()
  assert.match(route,/^M.* Z$/)
  assert.ok(!route.includes('NaN'))
  assert.equal(project(at(timingLine)),finish.map(n=>n.toFixed(1)).join(','))
  assert.equal(new Set(sectors.map(String)).size,3)
  for(const [x,y] of sectors)assert.ok(Math.abs(x)<=118&&Math.abs(y)<=80)
})
test('Visible rivals win over hidden or overlapping plates regardless of roster order',()=>{
  const rect=(x,y,depth)=>({x,y,axis:x,w:.16,h:.025,depth,label:{}})
  const far=rect(.01,0,85),near=rect(0,.05,18),other=rect(.3,0,34),overlap=rect(.39,0,53)
  const input=[far,near,overlap,other]
  arrangePlates(input)
  assert.deepEqual([near,far,other,overlap].map(p=>p.label.visible),[true,false,true,false])
  assert.equal(input.length,0)
})
test('Rain brightens a film before puddles fill. A view cut bypasses the normal capture interval.',()=>{
  const sky=createConditions({weather:'clear'})
  sky.changeWeather('rain')
  const {rain,wet}=sky.advance(.6)
  assert.ok(rain>.08&&wet<rain)
  const uniforms={wet:{value:.34*Math.sqrt(rain)}}
  let count=0
  const renderer={getRenderTarget:()=>null,getClearAlpha:()=>1,shadowMap:{needsUpdate:true},
    setRenderTarget(){},setClearAlpha(){},render(){count++}}
  const mirror=wetReflection({},uniforms,()=>{}),eye=new PerspectiveCamera()
  const update=(time,reset=false)=>mirror.update(renderer,eye,new Vector3(),new Vector3(0,1,0),time,1,reset)
  update(0);update(7);assert.equal(count,1)
  update(12,true);assert.equal(count,2)
  eye.rotateY(.17);update(20);assert.equal(count,3)
  uniforms.wet.value=0;update(100)
  assert.equal(uniforms.mirrorOn.value,0)
  assert.equal(renderer.shadowMap.needsUpdate,true)
  mirror.dispose()
})

test('Plates do not flicker at the halo or trail a new camera view',async()=>{
  const {projectPlate}=await import('../race-graphics.js')
  const label={center:{set(x,y){this.x=x;this.y=y}},material:{opacity:1}}
  const p={w:.15,h:.03,label}
  projectPlate(p,-.003,0,35,'cockpit',0,.016)
  for(let i=1;i<14;i++){
    projectPlate(p,.003*(-1)**i,0,35,'cockpit',16*i,.016)
    assert.ok(p.x<=-.075)
  }
  projectPlate(p,.10,.04,35,'cockpit',224,.016)
  assert.ok(p.x>-.092&&p.x<.10)
  projectPlate(p,.18,.12,35,'tcam',240,.016)
  assert.equal(p.x,.18)
  assert.equal(p.y,.12)
  assert.equal(label.center.x,.5)
  const nearer={...p,label:{material:{opacity:1}},depth:25}
  arrangePlates([p],.016)
  arrangePlates([p,nearer],.016)
  assert.ok(label.material.opacity>0&&label.material.opacity<1)
  assert.ok(nearer.label.visible)
})
