import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeCode,makeRoomCode,createMultiplayer,CODE_LENGTH,MULTIPLAYER_ERRORS} from '../multiplayer.js'
import {createConditions} from '../conditions.js'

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

test('Winter weather remains host-authoritative across transitions and late joins',t=>{
  const add=room(t),sky=createConditions({weather:'snowHeavy'}),copy=createConditions()
  const host=add(),guest=add({onEnv:copy.applySnapshot,onStart:copy.applySnapshot})
  host.host();guest.join(host.getState().code);sky.advance(50)
  host.startRace({...sky.snapshot(),circuit:'spa',laps:3})
  assert.equal(copy.env.iceRisk,sky.env.iceRisk)
  guest.broadcastEnv({current:'clear',snowCover:0})
  assert.equal(host.getState().env.current,'snowHeavy')
  sky.changeWeather('snowLight');sky.advance(3);host.broadcastEnv(sky.snapshot())
  const late=createConditions();add({onStart:late.applySnapshot}).join(host.getState().code)
  for(const key of ['snowRate','slush','snowCover','seed','roadTemp']){
    assert.equal(copy.env[key],sky.env[key]);assert.equal(late.env[key],sky.env[key])
  }
})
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

test('Long race and airborne pose reach another driver through the room transport',async t=>{
  const add=room(t),poses=[],host=add(),guest=add({onState:(_,s)=>poses.push(s)})
  host.host();guest.join(host.getState().code)
  host.startRace({circuit:'spa',mode:'25',laps:25,solid:true})
  host.sendState({s:100,x:2,v:61,height:1.87,airPitch:-.19,airRoll:3.25})
  await new Promise(resolve=>setTimeout(resolve,110))
  assert.equal(guest.getState().env.laps,25)
  assert.ok(poses.some(p=>p.height===1.87&&p.airPitch===-.19&&p.airRoll===3.25))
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

for(const track of ['yas','silverstone'])test(`Guest loads ${track} before taking a place on the grid`,t=>{
  const add=room(t),host=add({circuit:track});host.host()
  let next
  const guest=add({onCourse:(course,code)=>{next=[course,code]}})
  guest.join(host.getState().code)
  assert.deepEqual(next,[track,host.getState().code]);assert.equal(host.getState().players.length,1)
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

test('Only the host changes flags and broadcasts a shared VSC with individual following distances',async t=>{
  const add=room(t),seen=[],host=add({flags:()=>true}),guest=add({onControl:(s,rule)=>seen.push([s,rule])})
  host.host();guest.join(host.getState().code)
  guest.setFlags(false);assert.equal(guest.getState().flags,true)
  host.setFlags(false);assert.equal(guest.getState().flags,false)
  host.setFlags(true);const {startAt}=host.startRace({solid:true,laps:3})
  const original=Date.now;t.after(()=>{Date.now=original});Date.now=()=>startAt+6300
  host.sendState({s:6800,x:1,v:42});guest.sendState({s:6780,x:-1,v:45,damage:16})
  await new Promise(resolve=>setTimeout(resolve,125))
  assert.equal(seen.at(-1)[0].level,0)
  guest.sendState({s:6780,x:-1,v:45,damage:16,hazards:[{id:1,s:6790,x:0,kind:'wing'}]})
  await new Promise(resolve=>setTimeout(resolve,125))
  assert.equal(seen.at(-1)[0].phase,'vsc');assert.ok(seen.at(-1)[1].room<20)
  guest.setFlags(false);assert.equal(host.getState().flags,true)
  host.setFlags(false);assert.equal(guest.getState().env.flags,false)
  const n=seen.length;await new Promise(resolve=>setTimeout(resolve,100));assert.equal(seen.length,n)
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

test('A room relays impact damage, wheel removal, jack lift and recovery in both directions',async t=>{
  const {newCar,rivalImpact}=await import('../drive.js')
  const {packCondition}=await import('../damage.js')
  const add=room(t),a=newCar(),b=newCar(),seen=[]
  const host=add({onImpact:hit=>rivalImpact(a,hit),onState:(_,state)=>seen.push(state)})
  host.host()
  const guest=add({onImpact:hit=>rivalImpact(b,hit),onState:(_,state)=>seen.push(state)})
  guest.join(host.getState().code)
  const original=Date.now;t.after(()=>{Date.now=original})
  const {startAt}=host.startRace({solid:true});let now=startAt+6000;Date.now=()=>now
  host.sendState({s:103,x:0,v:66});guest.sendState({s:107,x:.6,v:32})
  await new Promise(r=>setTimeout(r,105))
  assert.ok(a.condition.broken&16);assert.ok(b.condition.broken&32)
  assert.ok(a.condition.spinRate&&b.condition.spinRate)
  now+=120
  host.sendState({s:6858,x:17,v:0,damage:packCondition(a.condition),service:true,lift:.138,out:.54,recovery:1})
  guest.sendState({s:6849,x:17,v:0,damage:packCondition(b.condition),service:true,lift:.138,out:.54,recovery:1})
  await new Promise(r=>setTimeout(r,100))
  for(const car of [a,b])assert.ok(seen.some(p=>p.service&&p.damage===packCondition(car.condition)&&p.recovery===1&&p.lift===.138&&p.out===.54))
  now+=2500;host.sendState({s:6858,x:17,v:0,recovery:1});guest.sendState({s:6849,x:17,v:0,recovery:1})
  await new Promise(r=>setTimeout(r,100))
  for(const s of [6858,6849])assert.ok(seen.some(p=>p.s===s&&!p.service&&!p.damage&&!p.lift))
})

test('Continuous contacts catch a fast crossing, but skip separated pit lanes and jacked cars',async()=>{
  const {resolvePairs}=await import('../race-contact.js')
  const a={s:104,x:0,v:100,yaw:0},b={s:103,x:0,v:0,yaw:0},hits=[]
  const check=()=>{const seen=new Map();seen.last=920;resolvePairs([['a',a,1000],['b',b,1000]],7004,1000,seen,(_,h)=>hits.push(h))}
  b.service=true;check();b.service=false;b.divided=true;a.divided=false;check();assert.equal(hits.length,0)
  b.divided=false;check();assert.equal(hits.length,2);assert.ok(hits[0].dv<0&&hits[1].dv>0)
})

test('A tow retains finished laps and cannot award a short final lap',async()=>{
  const {Standings}=await import('../standings.js')
  const board=new Standings(7004,6880,0,3,true),players=[{id:'a',slot:9}]
  let t=1000
  const drive=(start,end,rescue)=>{for(let s=start;s<=end;s+=4)board.sample('a',s%7004,t+=50,9,rescue)}
  drive(6798,6880+7004+5200,0);const first=board.table(players)[0];assert.equal(first.lap,2)
  drive(6777,6890,1);const next=board.table(players)[0]
  assert.equal(next.lap,2);assert.equal(next.best,first.best);assert.equal(next.finish,0)
  drive(6893,6880+2*7004+6,1);assert.ok(board.table(players)[0].finish)
})

test('Solid cars keep pace at the host clock even at 90 m/s',async()=>{
  const {MotionBuffer}=await import('../ghost-motion.js')
  const motion=new MotionBuffer(5807)
  for(let t=0;t<=240;t+=40)motion.push({s:t*.09,x:0,v:90},t,t)
  assert.ok(motion.sample(250,.016,true))
  assert.ok(Math.abs(motion.s-22.5)<.01)
})

test('Rivals carry their own tyres, signal lights, exhaust and wing through a restart',async()=>{
  const {MotionBuffer}=await import('../ghost-motion.js')
  const a=new MotionBuffer(5807),b=new MotionBuffer(5807)
  a.push({s:20,x:1,tyre:4,drs:false,b:true,lit:true,flame:.73},0,1)
  b.push({s:30,x:-1,tyre:0,drs:true,b:false},0,1)
  for(const motion of [a,b])assert.ok(motion.sample(10,.01,true))
  assert.deepEqual([a.tyre,a.drs,a.br,a.lit,a.flame],[4,false,true,true,.73])
  assert.deepEqual([b.tyre,b.drs,b.br],[0,true,false])
  a.clear()
  a.push({s:0,x:0},100,1)
  assert.ok(a.sample(110,.01,true))
  assert.deepEqual([a.tyre,a.drs,a.br,a.lit,a.flame],[1,false,false,false,0])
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
