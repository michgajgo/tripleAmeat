import test from 'node:test'
import assert from 'node:assert/strict'
import {createFrameRate,MAX_FPS,HIGH_FLOOR,STEPS} from '../frame-rate.js'

function run(control,hz,from,to,moving=true,automatic=true){
  let frames=0,fps
  for(let i=0;from+i*1000/hz<to;i++){
    const now=from+i*1000/hz
    if(!control.allow(now))continue
    frames++
    fps=control.sample(now,moving,automatic)??fps
  }
  return {frames,fps}
}

test('allows native presentation through 240 Hz and paces faster screens',()=>{
  for(const hz of [60,120,144,240,250,360,480]){
    const {frames,fps}=run(createFrameRate(),hz,0,10000)
    assert.ok(Math.abs(frames-Math.min(hz,MAX_FPS)*10)<=1,`${hz} Hz: ${frames}`)
    assert.ok(Math.abs(fps-Math.min(hz,MAX_FPS))<=1,`${hz} Hz: ${fps} FPS`)
  }
})

test('keeps full automatic resolution on a healthy 60 Hz display',()=>{
  const control=createFrameRate()
  assert.equal(run(control,60,0,10000).fps,60)
  assert.equal(control.target,60)
  assert.equal(control.scale,1)
})

test('reacts within the first second and keeps the 120 Hz budget through sustained load',()=>{
  const control=createFrameRate()
  run(control,120,0,1000,false)
  assert.equal(control.target,120)
  run(control,60,1000,1750)
  assert.equal(control.target,120)
  assert.ok(control.scale<1)
  run(control,60,1750,14000)
  assert.equal(control.target,120)
  assert.equal(control.scale,.48)
  assert.equal(run(control,120,14000,18000).fps,120)
  assert.equal(control.target,120)
  assert.ok(control.scale>.48)
})

test('identifies high refresh even when every fourth frame misses a vsync',()=>{
  const control=createFrameRate()
  for(let i=0;i<180;i++)if(i%5!==4){
    const now=i*1000/120
    if(control.allow(now))control.sample(now,true,true)
  }
  assert.equal(control.target,120);assert.ok(control.scale<1)
})

test('adapts below 60 FPS and never changes manual quality',()=>{
  const control=createFrameRate()
  assert.equal(run(control,45,0,4500).fps,45)
  assert.ok(control.scale<1)
  control.reset(true)
  assert.equal(run(control,45,6000,11000,true,false).fps,45)
  assert.equal(control.scale,1)
})

test('begins at the settled scale and stops retrying a resolution that drops frames',()=>{
  const control=createFrameRate()
  control.restore(.6);assert.equal(control.scale,.6)
  control.restore(9);assert.equal(control.scale,1)
  control.restore(.8)
  let raises=0,previous=control.scale,now=0
  while(now<180000){
    now+=control.scale>.82?1000/90:1000/120
    if(control.allow(now))control.sample(now,true,true)
    if(control.scale>previous)raises++
    previous=control.scale
  }
  assert.ok(raises<=9,String(raises))
})

// A display with a fixed refresh, and a GPU that needs a given time per frame.
function drive(control,{hz=60,cost,from=0,to,mode='high',work=1,watch}){
  let now=from
  while(now<to){
    now+=Math.max(1,Math.ceil(cost(control)*hz/1000-.001))*1000/hz
    if(control.allow(now))control.sample(now,true,mode,work)
    watch?.(now,control)
  }
  return control
}

test('high quality stays untouched while it holds 60 FPS, on any display',()=>{
  for(const hz of [60,120]){
    const control=drive(createFrameRate(),{hz,cost:()=>12,to:30000})
    assert.deepEqual([control.level,control.scale,control.target],[0,1,60])
  }
})

test('high quality spends its small steps before resolution and stops at its floor',()=>{
  const order=[]
  const control=drive(createFrameRate(),{cost:c=>60*c.scale**2,to:9000,watch:(_,c)=>{
    const now=c.level+'/'+c.scale.toFixed(2)
    if(order.at(-1)!==now)order.push(now)
  }})
  assert.deepEqual(order.slice(0,4),['0/1.00','1/1.00','2/1.00','3/1.00'])
  assert.equal(control.level,STEPS);assert.equal(control.scale,HIGH_FLOOR)
})

test('high quality settles at the first picture that holds 60 FPS and returns after the load',()=>{
  let sizes=0,previous=1
  const control=createFrameRate()
  drive(control,{cost:c=>22*c.scale**2,to:60000,watch:(_,c)=>{if(c.scale!==previous)sizes++;previous=c.scale}})
  assert.ok(control.scale>.8&&control.scale<.88,String(control.scale))
  assert.ok(sizes<=9,`${sizes} resizes in a minute`)
  drive(control,{cost:()=>9,from:60000,to:400000})
  assert.deepEqual([control.level,control.scale],[0,1])
})

test('a 30 FPS power saving cap gets its full picture back instead of a blurry one',()=>{
  for(const mode of ['high','auto']){
    let blurred=0,last=0
    const control=drive(createFrameRate(),{hz:30,cost:()=>10,mode,to:120000,watch:(now,c)=>{if(c.scale<1)blurred+=now-last;last=now}})
    assert.ok(control.capped);assert.deepEqual([control.level,control.scale],[0,1])
    assert.ok(blurred<20000,`${mode} ${blurred}`)
    // Once the cap is lifted, normal control resumes.
    drive(control,{cost:()=>10,from:120000,to:125000,mode})
    assert.ok(!control.capped)
    drive(control,{cost:c=>25*c.scale**2,from:125000,to:135000,mode})
    assert.ok(control.scale<1)
  }
})

test('a busy processor never shrinks the picture',()=>{
  const control=drive(createFrameRate(),{cost:()=>30,work:28,to:20000})
  assert.equal(control.scale,1)
})

test('restores the steps of the last race within limits',()=>{
  const control=createFrameRate()
  control.restore(.8,2);assert.deepEqual([control.scale,control.level],[.8,2])
  control.restore(1,99);assert.equal(control.level,STEPS)
  control.restore(1);assert.equal(control.level,0)
  control.restore(.8,2);control.reset(true);assert.deepEqual([control.scale,control.level],[1,0])
})

test('a very slow renderer keeps the lighter picture',()=>{
  const control=drive(createFrameRate(),{cost:()=>400,to:90000,mode:'auto'})
  assert.equal(control.scale,.48);assert.ok(!control.capped)
})
