import test from 'node:test'
import assert from 'node:assert/strict'
import {createFrameRate,MAX_FPS} from '../frame-rate.js'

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
