import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeCode,makeRoomCode,networkIdFor,CODE_LENGTH,MULTIPLAYER_ERRORS} from '../multiplayer.js'

test('Room codes accept messy input and always produce six safe characters',()=>{
  assert.equal(normalizeCode(' ab-c12 '),'ABC12')
  assert.equal(normalizeCode(null),'')
  for(let i=0;i<40;i++){
    const code=makeRoomCode()
    assert.equal(code.length,CODE_LENGTH)
    assert.match(code,/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/)
  }
})

test('Same Wi-Fi check compares salted hashes, not raw addresses',async()=>{
  const a=await networkIdFor('203.0.113.9','ABC234')
  const b=await networkIdFor('203.0.113.9','abc-234')
  const otherCode=await networkIdFor('203.0.113.9','XYZ789')
  const otherNet=await networkIdFor('198.51.100.7','ABC234')
  assert.equal(a,b)
  assert.notEqual(a,otherCode)
  assert.notEqual(a,otherNet)
  assert.equal(a.length,32)
  assert.ok(!a.includes('203.0.113.9'))
})

test('Every multiplayer failure has a player-facing Korean message',()=>{
  for(const key of ['network-check','not-same-network','room-not-found','room-full','join-timeout','signal','webrtc','host-left','host-gone','code']){
    assert.ok(MULTIPLAYER_ERRORS[key]&&MULTIPLAYER_ERRORS[key].length>5,key)
  }
})
