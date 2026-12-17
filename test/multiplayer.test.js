import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeCode,makeRoomCode,createMultiplayer,CODE_LENGTH,MULTIPLAYER_ERRORS} from '../multiplayer.js'

test('Room codes accept messy input and always produce six safe characters',()=>{
  assert.equal(normalizeCode(' ab-c12 '),'ABC12')
  assert.equal(normalizeCode(null),'')
  for(let i=0;i<40;i++){
    const code=makeRoomCode()
    assert.equal(code.length,CODE_LENGTH)
    assert.match(code,/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/)
  }
})

// Intentionally no IP, account or WebRTC identity in this in-memory link.
function room(t){
  const listeners=new Map(),players=[]
  function connect(code,id,ready,receive){
    const link={kind:'direct',open:true,send(to,msg){
      const dst=listeners.get(code+to)
      if(dst)dst.receive(id,structuredClone(msg),dst.link)
    }}
    listeners.set(code+id,{link,receive});ready(link)
    return ()=>listeners.delete(code+id)
  }
  function add(cb={}){
    const p=createMultiplayer({circuit:'spa',...cb},connect);players.push(p);return p
  }
  t.after(()=>{for(const p of players)if(p.connected)p.leave()})
  return add
}

test('No Wi-Fi gate: host sees guest motion, guest receives host motion and a shared start',async t=>{
  const add=room(t),seen=[],starts=[],host=add({onState:(id,s)=>seen.push(s.s)})
  host.host()
  const guest=add({onStart:s=>starts.push(s),onState:(id,s)=>seen.push(s.s)})
  guest.join(host.getState().code)
  assert.deepEqual(host.getState().players,guest.getState().players)
  const env=host.startRace({circuit:'spa',time:.3})
  assert.equal(starts.length,1);assert.ok(Math.abs(starts[0].startAt-env.startAt)<30)
  host.sendState({s:155,x:1});guest.sendState({s:125,x:0})
  await new Promise(resolve=>setTimeout(resolve,110))
  assert.ok(seen.includes(155)&&seen.includes(125))
  host.broadcastEnv({time:.45})
  assert.equal(guest.getState().env.time,.45)
  const late=add({onStart:s=>starts.push(s)})
  late.join(host.getState().code)
  assert.equal(starts.length,2);assert.equal(starts[1].circuit,'spa')
  assert.ok(Math.abs(starts[1].startAt-env.startAt)<30)
  host.leave();assert.equal(guest.getState().errorKey,'host-left')
})

test('Full rooms reject the eleventh player and reuse a slot after a guest leaves',t=>{
  const add=room(t),host=add();host.host()
  const code=host.getState().code,guests=Array.from({length:10},()=>add())
  for(const p of guests)p.join(code)
  assert.equal(guests[9].getState().errorKey,'room-full')
  assert.equal(host.getState().players.length,10)
  guests[1].leave();guests[9].join(code)
  assert.equal(guests[9].getState().players.at(-1).slot,2)
  assert.equal(host.getState().players.length,10)
})

test('Guest loads the room circuit before taking a place on the grid',t=>{
  const add=room(t),host=add({circuit:'yas'});host.host()
  let next
  const guest=add({onCourse:(course,code)=>{next=[course,code]}})
  guest.join(host.getState().code)
  assert.deepEqual(next,['yas',host.getState().code]);assert.equal(host.getState().players.length,1)
})

test('Every multiplayer failure has a player-facing Korean message',()=>{
  for(const key of ['room-not-found','room-full','signal','host-left','host-gone','code']){
    assert.ok(MULTIPLAYER_ERRORS[key]&&MULTIPLAYER_ERRORS[key].length>5,key)
  }
})

test('Host can pass the lobby to a guest with a new code',t=>{
  const add=room(t),host=add(),first=add(),second=add()
  host.host()
  const code=host.getState().code
  first.join(code);second.join(code)
  host.handoff()
  assert.equal(host.connected,false)
  assert.equal(first.role,'host')
  assert.equal(second.role,'guest')
  assert.equal(first.getState().code,second.getState().code)
  assert.equal(first.getState().players.length,2)
})

test('Each driver controls their own name across roster changes',t=>{
  const add=room(t),host=add(),guest=add(),third=add()
  host.host()
  const code=host.getState().code
  guest.join(code)
  assert.equal(guest.rename('   '),false)
  guest.rename('  은빛   레이서  ')
  host.rename('Pilot')
  third.join(code)
  assert.deepEqual(third.getState().players.map(p=>p.name),['Pilot','은빛 레이서','게스트 2'])
  third.leave()
  assert.deepEqual(host.getState().players,guest.getState().players)
  assert.equal(guest.getState().players[1].name,'은빛 레이서')
})

test('Ghost interpolation crosses the lap seam, skips duplicates and expires',async()=>{
  const {MotionBuffer}=await import('../ghost-motion.js')
  const m=new MotionBuffer(1000)
  m.push({s:998,x:0,v:80},0,100)
  m.push({s:2,x:0,v:80},50,150)
  m.push({s:2,x:0,v:80},90,150)
  assert.equal(m.count,2)
  m.sample(90,.016)
  assert.ok(m.s<1||m.s>999)
  m.sample(160,.07)
  assert.ok(m.s>2&&m.s<8)
  assert.equal(m.sample(1800,.016),false)
})
