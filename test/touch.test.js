import test from 'node:test'
import assert from 'node:assert/strict'
import {screenTiltDegrees,steerCurve} from '../touch.js'

test('Tilt steering is symmetric around the tablet centre and rotates with the screen',()=>{
  assert.equal(screenTiltDegrees(50,0,0),0)
  const right=screenTiltDegrees(60,20,0),left=screenTiltDegrees(60,-20,0)
  assert.ok(right>5&&left<-5)
  assert.ok(Math.abs(right+left)<1e-9)
  // Landscape (90 degrees) uses the device axis that now lies across the screen.
  assert.ok(Math.abs(screenTiltDegrees(20,35,90)-20)<1e-9)
  assert.ok(Math.abs(screenTiltDegrees(20,35,270)+20)<1e-9)
  // Missing sensor values never produce NaN input.
  assert.equal(screenTiltDegrees(undefined,undefined,0),0)
})

test('Sensitivity makes small steering inputs finer or quicker without changing full lock',()=>{
  assert.equal(steerCurve(1,.5),1)
  assert.equal(steerCurve(-1,2),-1)
  const normal=steerCurve(.5,1),quick=steerCurve(.5,1.6),fine=steerCurve(.5,.6)
  assert.ok(quick>normal&&normal>fine)
  assert.ok(Math.abs(steerCurve(-.4,1)+steerCurve(.4,1))<1e-12)
})
