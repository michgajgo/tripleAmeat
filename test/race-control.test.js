import test from 'node:test'
import assert from 'node:assert/strict'
import {raceControl,reportDebris,standby,regulatedDistance} from '../race-control.js'
import {Group,Scene} from 'three'
import {makeDebris} from '../debris.js'
import {length,wrap,roadHalf,timingLine,pitEntry} from '../track.js'
import {newCar,towToBox,fitTyres,advance} from '../drive.js'
import {planStop} from '../race-pits.js'
import {servicePlan} from '../damage.js'
import {localRace} from '../local-race.js'

const driver=(slot,s,v=32)=>({slot,s:wrap(s),distance:s,x:0,v,id:`car${slot}`})
function wait(d,field,seconds,env={}){
  for(let i=0;i<Math.round(seconds*20);i++)d.step(.05,field,env)
}

test('Yellow approach crosses the seam; double yellow workers wait for a gap and clear the sector',()=>{
  const d=raceControl(),r=driver(0,8),near=driver(1,-30),far=driver(2,-600),field=[r,near,far]
  reportDebris(r,'gravel',r.s,r.x);d.step(.02,field,{})
  assert.equal(near.control.level,1);assert.equal(far.control,null)
  reportDebris(r,'foam',r.s,r.x);wait(d,field,5)
  assert.equal(near.control.level,2);assert.ok(near.control.cap<=25)
  assert.equal(d.state.job.access,0);assert.equal(d.state.job.work,0)
  near.s=100;r.s=150;wait(d,field,3.2)
  assert.equal(d.state.level,0);assert.equal(d.state.cleared.length,1)
  assert.equal(near.control,null);assert.ok(d.state.green>0)
})

test('Loose wing gives full-course VSC, holds order and disables boost and DRS, then releases',()=>{
  const d=raceControl(),r=driver(0,40),c=newCar(),back=driver(1,-750),front=driver(2,-738,20)
  r.damage=16;r.x=-1;reportDebris(r,'wing',r.s,r.x)
  const field=[r,back,front];d.step(.05,field,{})
  assert.equal(d.state.phase,'vsc');assert.equal(front.control.limit,120)
  assert.ok(regulatedDistance(back,50,.05)<=12-6+1)
  Object.assign(c,{s:1500,speed:65,release:false,boost:true,drs:true,control:front.control})
  for(let i=0;i<1100;i++)advance(c,{gas:1,steer:0,brake:0},{autoBrake:false},()=>{},()=>{})
  assert.ok(c.speed<=120/3.6);assert.ok(!c.drs&&!c.ersPower)
  r.s=280;wait(d,field,4.1);assert.equal(d.state.phase,'ending')
  wait(d,field,1.2);assert.equal(d.state.level,0);assert.equal(front.control,null)
})

test('Physical car waits at pit exit for P1, waves a backmarker through and restarts at the line',()=>{
  const d=raceControl(),p1=driver(0,standby-800,40),other=driver(1,standby-990,40)
  const field=[other,p1],s=d.state
  reportDebris(other,'wheel',other.s,0);wait(d,field,.2)
  assert.equal(s.phase,'wait');assert.equal(s.sc.s,standby);assert.ok(s.sc.x>roadHalf)
  other.s=wrap(standby-45);p1.s=wrap(standby-138);d.step(.05,field,{})
  assert.equal(s.phase,'out');assert.equal(other.control.pass,'wave');assert.equal(s.sc.signal,'green')
  other.s=wrap(s.sc.s+15);d.step(.05,field,{})
  assert.equal(other.control.pass,null);assert.equal(s.sc.signal,'amber')
  for(let i=0;i<6200&&s.level;i++){
    p1.s=wrap(s.sc.s-20);other.s=wrap(s.sc.s-135)
    p1.distance+=s.sc.v*.05;other.distance=p1.distance-115
    d.step(.05,field,{})
    if(s.phase==='train'&&s.sc.s>600&&s.sc.s<1400)assert.ok(Math.abs(s.sc.x)<.1)
    if(s.phase==='in')assert.equal(s.sc.signal,'off')
    if(s.phase==='return')assert.ok(s.sc.s>=pitEntry)
  }
  assert.equal(s.level,0);assert.ok(s.green>0);assert.ok(p1.s>=timingLine)
})

test('Backmarkers get a real flying lap, then rejoin the tail; no free lap is awarded',()=>{
  const d=raceControl(),p1=driver(0,standby-110,42),back=driver(2,standby-140-length,40)
  const field=[p1,back],s=d.state
  reportDebris(p1,'wheel',p1.s,0);d.step(.05,field,{})
  for(let i=0;i<600&&!back.control.pass;i++){
    p1.s=wrap(s.sc.s-18);back.s=wrap(s.sc.s-46)
    p1.distance+=s.sc.v*.05;back.distance=p1.distance-length-28;d.step(.05,field,{})
  }
  assert.equal(back.control.pass,'unlap');assert.equal(p1.control.pass,null)
  const before=back.distance;back.s=wrap(s.sc.s+22);d.step(.05,field,{})
  assert.equal(back.distance,before);assert.equal(back.control.pass,'unlap')
  back.distance+=length+20;back.s=wrap(s.sc.s-42);d.step(.05,field,{})
  assert.equal(back.control.pass,null);assert.ok(back.control.room<28)
})

test('Heavy rain, stops, damage masks, impacts and debris beyond the kerb cannot open a sector',()=>{
  const d=raceControl(),p=driver(0,1300),cars=[p]
  wait(d,cars,1);p.v=0;p.damage=63;p.disabled=true
  p.alert={id:1,kind:'barrier',level:4,s:p.s,x:p.x}
  p.hazards=[{id:2,kind:'wheel',s:p.s,x:roadHalf+.01},{id:3,kind:'impact',s:p.s,x:0}]
  wait(d,cars,9,{rain:1,wet:.9});assert.equal(d.state.level,0);assert.equal(p.control,null)
})

test('A disabled-durability wall collision does not signal, even after stopping',()=>{
  const c=newCar(false),sim=localRace(c,{level:1,laps:1,flags:true},()=>{},()=>{})
  for(const r of sim.bots)r.retired=true
  Object.assign(c,{s:1340,x:-13,speed:57,slip:-22,yaw:-.42,release:false})
  for(let n=0;n<10;n++)advance(c,{gas:0,brake:0,steer:0},{autoBrake:true},()=>{},()=>{})
  assert.ok(c.wallCooldown>0);assert.equal(c.condition.fragments.length,0)
  sim.advance(.06);c.speed=0;sim.advance(7)
  assert.equal(sim.flags.level,0);assert.equal(sim.flags.cleared.length,0)
})

test('Debris uses its physical landing, not the origin, and only reports once',()=>{
  for(const index of [1,4]){
    const c=Object.assign(newCar(),{s:1200,x:10,id:'car',v:0}),d=raceControl()
    const debris=makeDebris(new Scene(),Array.from({length:6},()=>new Group()))
    const release=()=>debris.release(c,{index,speed:0,normal:1,side:1})
    release();debris.update(c,4);d.step(.02,[c],{});assert.equal(d.state.level,0)
    c.x=0;release();debris.update(c,.1);d.step(.02,[c],{});assert.equal(d.state.level,0)
    c.x=12;c.s=1600;debris.update(c,4);d.step(.02,[c],{})
    assert.equal(d.state.level,index===1?4:3);assert.ok(Math.abs(d.state.job.s-1200)<3)
    wait(d,[c],12);assert.equal(d.state.cleared.length,1);assert.equal(d.state.level,0)
  }
})

test('Service is optional during SC, an immobilised wreck gets a tow but stopped grid cars do not',()=>{
  const d=raceControl(),r=driver(0,315,0),c=newCar()
  wait(d,[r],6);assert.equal(d.state.level,0)
  r.damage=1;r.disabled=true;reportDebris(r,'wheel',316,1);wait(d,[r],4.6)
  assert.ok(r.control.hoist>.8);assert.ok(r.control.recover)
  c.condition.broken=1;c.lap=3;c.timed=true;towToBox(c)
  assert.ok(c.service&&c.pit&&c.s===c.box);assert.equal(c.condition.broken,1);assert.equal(c.lap,3)
  fitTyres(c,c.tyre,10);assert.equal(c.condition.broken,0);assert.ok(!c.timed)
  const bot={...newCar(),s:pitEntry-155,distance:2*length-120,risk:.4,tyre:1,stops:0}
  bot.condition.rubber.fill(.41);planStop(bot,{rain:0,wet:0},3*length);assert.ok(!bot.stop)
  bot.control={level:4};planStop(bot,{rain:0,wet:0},3*length);assert.equal(bot.stop.reason,'wear')
})

test('AI field catches up behind the AMG without racing through it, toggle cancels immediately',()=>{
  const c=newCar(),sim=localRace(c,{level:1,laps:3,flags:true},()=>{},()=>{})
  const a=sim.bots[0],b=sim.bots[1]
  for(const r of sim.bots.slice(2))r.retired=true
  for(const [r,s] of [[a,standby-175],[b,standby-615]]){
    Object.assign(r,{s:wrap(s),distance:wrap(s-timingLine),v:42,speed:42,launched:true})
  }
  a.distance+=length
  reportDebris(a,'wheel',a.s,0)
  for(let i=0;i<900;i++){
    sim.advance(.05)
    assert.ok(a.distance>b.distance)
    if(sim.flags.phase==='train')assert.ok(wrap(sim.flags.sc.s-a.s)>6&&wrap(sim.flags.sc.s-a.s)<180)
  }
  assert.equal(sim.flags.phase,'train');assert.ok(wrap(a.s-b.s)<25&&wrap(a.s-b.s)>6)
  sim.setFlags(false);assert.ok(!a.control&&!b.control&&!c.control&&!sim.flags)
})

test('A towed wreck is lifted, repaired and released within 12 seconds of stopping',()=>{
  const d=raceControl(),r=driver(0,315,0),c=newCar()
  r.damage=1;r.disabled=true;reportDebris(r,'wheel',316,1)
  let t=0
  while(!r.control?.recover&&t<12){d.step(.05,[r],{});t+=.05}
  assert.ok(r.control?.recover&&t<6)
  Object.assign(c.condition,{broken:3,flat:4,front:0,rear:0,body:0});c.condition.dents.fill(1);c.condition.mounts.fill(0)
  assert.ok(servicePlan(c.condition).duration>25)
  c.control=r.control;towToBox(c)
  const plan=servicePlan(c.condition,c.repairBudget)
  assert.ok(Math.abs(t+plan.duration-12)<.15,`${t}+${plan.duration}`)
  assert.equal(servicePlan(newCar().condition,9).duration,2.6)
})
