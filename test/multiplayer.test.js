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

test('Host applies a bounded collision response only to solid cars',async t=>{
  const add=room(t),hits=[]
  const host=add({onImpact:h=>hits.push(h)})
  host.host()
  const guest=add({onImpact:h=>hits.push(h)})
  guest.join(host.getState().code)
  const original=Date.now
  t.after(()=>{Date.now=original})
  for(const solid of [false,true]){
    const {startAt}=host.startRace({solid})
    Date.now=()=>startAt+6000
    host.sendState({s:120,x:1,v:76})
    guest.sendState({s:124,x:1,v:51})
    await new Promise(r=>setTimeout(r,150))
    assert.equal(hits.length,solid?2:0)
  }
  assert.ok(hits[0].dv<0&&hits[1].dv>0)
})

test('Solid cars keep pace at the host clock even at 90 m/s',async()=>{
  const {MotionBuffer}=await import('../ghost-motion.js')
  const motion=new MotionBuffer(5807)
  for(let t=0;t<=240;t+=40)motion.push({s:t*.09,x:0,v:90},t,t)
  assert.ok(motion.sample(250,.016,true))
  assert.ok(Math.abs(motion.s-22.5)<.01)
})

test('Rivals carry their own tyres, brake lights and wing through a restart',async()=>{
  const {MotionBuffer}=await import('../ghost-motion.js')
  const a=new MotionBuffer(5807),b=new MotionBuffer(5807)
  a.push({s:20,x:1,tyre:4,drs:false,b:true},0,1)
  b.push({s:30,x:-1,tyre:0,drs:true,b:false},0,1)
  for(const motion of [a,b])assert.ok(motion.sample(10,.01,true))
  assert.deepEqual([a.tyre,a.drs,a.br],[4,false,true])
  assert.deepEqual([b.tyre,b.drs,b.br],[0,true,false])
  a.clear()
  a.push({s:0,x:0},100,1)
  assert.ok(a.sample(110,.01,true))
  assert.deepEqual([a.tyre,a.drs,a.br],[1,false,false])
})

test('Rear impact dissipates closing speed without launching the leading car',async()=>{
  const {resolvePairs}=await import('../race-contact.js')
  const {newCar,rivalImpact}=await import('../drive.js')
  const a=Object.assign(newCar(),{speed:97,release:false})
  const b=Object.assign(newCar(),{speed:9,release:false})
  const cars=[['a',{s:101,x:0,v:a.speed,yaw:0},200],['b',{s:103,x:1.1,v:b.speed,yaw:0},200]]
  resolvePairs(cars,7004,200,new Map(),(id,h)=>rivalImpact(id==='a'?a:b,h))
  assert.ok(a.speed>=0&&a.speed<b.speed)
  assert.ok(b.speed>9&&b.speed<=15)
})

test('Side contact separates cars, with a cooldown and no bridge-level contact',async()=>{
  const {resolvePairs}=await import('../race-contact.js')
  const hits=[],seen=new Map(),send=(id,hit)=>hits.push(hit)
  const cars=[['a',{s:5806,x:0,v:70,yaw:.04},500],['b',{s:1,x:1.4,v:70,yaw:0},500]]
  resolvePairs(cars,5807,500,seen,send)
  resolvePairs(cars,5807,510,seen,send)
  assert.equal(hits.length,2)
  assert.ok(hits[0].dx<0&&hits[1].dx>0)
  cars[0][1].s=2321;cars[1][1].s=4691
  resolvePairs(cars,5807,520,seen,send)
  assert.equal(hits.length,2)
})
