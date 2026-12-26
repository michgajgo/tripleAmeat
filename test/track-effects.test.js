import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {advance,newCar,step} from '../drive.js'
import {discGlow,heatDiscs} from '../brakes.js'
import {makeSparks,plankContact} from '../underbody.js'
import {makeLightning,strokeLight,thunderDelay} from '../lightning.js'
import {hill,length} from '../track.js'

test('A stop from top speed heats the discs to a visible glow, and the straight cools them again',()=>{
  const c=Object.assign(newCar(),{s:1500,speed:92,release:false,gear:8})
  const start=c.discs[0]
  for(let i=0;i<4/step&&c.speed>24;i++)advance(c,{steer:0,gas:0,brake:1},{autoBrake:false},()=>{},()=>{})
  assert.ok(c.speed<=24)
  const hot=c.discs[0]
  assert.ok(hot>start+250&&hot<1100,`${hot} C`)
  assert.ok(c.discs[2]<hot)
  const colour=discGlow(hot,new T.Color())
  assert.ok(colour.r>colour.g*2&&colour.g>colour.b)
  assert.ok(discGlow(1050,new T.Color()).g>colour.g)
  assert.ok(discGlow(300,new T.Color()).r<.02)
  for(let t=0;t<8;t+=step)heatDiscs(c,80,step,0)
  assert.ok(c.discs[0]<hot*.5)
})

test('Skid blocks touch only at high speed, harder in a compression, and never on a crest at 250 km/h',()=>{
  const samples=Array.from({length},(_,s)=>s)
  assert.ok(samples.every(s=>plankContact(s,50)===0))
  const contact=samples.map(s=>plankContact(s,88))
  assert.ok(contact.some(q=>q>.5)&&contact.filter(q=>q>0).length<length*.5)
  const bend=s=>hill[(s+9)%length]-hill[(s-9+length)%length]
  const crest=samples.reduce((a,b)=>bend(b)<bend(a)?b:a),dip=samples.reduce((a,b)=>bend(b)>bend(a)?b:a)
  assert.equal(plankContact(crest,70),0)
  assert.ok(plankContact(dip,80)>plankContact(crest,80))
  assert.ok(plankContact(dip,80,false,1)<plankContact(dip,80))
})

test('The spark stream uses one mesh, burns out and leaves no work behind',()=>{
  const scene=new T.Scene(),sparks=makeSparks(scene),p=new T.Vector3(),side=new T.Vector3(0,0,1),front=new T.Vector3(1,0,0)
  assert.equal(scene.children.length,1)
  sparks.update(.016);assert.equal(sparks.active,false)
  sparks.scrape({},.05,p,side,front,85,1);sparks.update(.016)
  assert.equal(sparks.active,true)
  const car={spark:1,x:6,speed:70};sparks.strike(p,side,front,car)
  assert.equal(car.spark,0)
  for(let i=0;i<80;i++)sparks.update(.016)
  assert.equal(sparks.active,false)
})

test('Lightning strikes only in a storm, flashes at most twice a second and thunder follows at the speed of sound',()=>{
  let rises=0,last=0
  for(let t=0;t<1.3;t+=.001){const q=strokeLight(t);if(q>last+.1)rises++;last=q}
  assert.ok(rises<=2)
  let peak=0
  for(let t=0;t<1.3;t+=.01)peak=Math.max(peak,Math.abs(strokeLight(t+.01,true)-strokeLight(t,true)))
  assert.ok(peak<.02,'reduced motion never flickers')
  const claps=[],scene=new T.Scene(),camera=new T.Vector3()
  let clock=0,struck=-1,seed=5
  const random=()=>(seed=seed*16807%2147483647)/2147483647
  const sky=makeLightning(scene,{random,thunder:d=>claps.push([clock-struck,d])})
  for(let i=0;i<6000;i++)assert.equal(sky.update(.02,{rain:.61},camera,0),0)
  for(;clock<60;clock+=.02){
    const before=sky.flash.value
    sky.update(.02,{rain:1},camera,0)
    if(sky.flash.value>.9&&before<.5)struck=clock
  }
  assert.ok(claps.length>=2)
  for(const [delay,distance] of claps)assert.ok(Math.abs(delay-thunderDelay(distance))<.06)
  assert.ok(sky.update(.001,{rain:1},camera,0,1)===0)
})
