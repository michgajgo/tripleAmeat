import test from 'node:test'
import assert from 'node:assert/strict'
import {snowField} from '../snow-field.js'
import {length,roadHalf} from '../track.js'
import {surfaceGrip} from '../wet-grip.js'

test('A wet pass dries just the wheel tracks, once per cell, including across the line',()=>{
  const field=snowField(),car={},weather={wet:.91,rain:.44}
  const drive=()=>field.wheels(car,.1,0,88,.06,weather)
  drive()
  const dry=field.film(.1,0,weather.wet)
  assert.ok(dry<weather.wet)
  assert.equal(field.film(length-1,0,weather.wet),dry)
  assert.equal(field.film(.1,3,weather.wet),weather.wet)
  for(let i=0;i<50;i++)field.wheels(car,.1,0,1,.002,weather)
  assert.equal(field.film(.1,0,weather.wet),dry)
  drive()
  assert.ok(field.film(.1,0,weather.wet)<dry)
  field.advance(6,0,1)
  assert.equal(field.film(.1,0,weather.wet),weather.wet)
  field.clear();assert.ok(!field.pixels.some(Boolean))
})

test('A wet white line costs grip only when a tyre touches it; a dry straight is unchanged',()=>{
  const grip=(x,wet)=>surfaceGrip('M',500,x,48,wet)
  const paint=roadHalf-.095-.84
  assert.ok(grip(paint,.75)<grip(0,.75))
  assert.equal(grip(-paint,.75),grip(paint,.75))
  assert.equal(grip(paint,0),grip(0,0))
  assert.equal(grip(0,0),1)
})
