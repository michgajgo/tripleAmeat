import test from 'node:test'
import assert from 'node:assert/strict'
import {gridGap} from '../standings.js'

globalThis.localStorage={getItem:key=>key==='triple-track'?'silverstone':null}
const {circuit,courseName}=await import('../circuit.js')
const {grid,at,trackside,wrap,length,hill,heading,roadHalf,inZone,pitEntry,teamBox,inPitBox,pitWall,pitWallEnd,
  pitWallStart,chunkCount,drsZones,barrierX,angleDelta,timingLine}=await import('../track.js')
const {chunk,markerPlan,hasStand}=await import('../scenery.js')
const {newCar,advance,fitTyres}=await import('../drive.js')
const {localRace}=await import('../local-race.js')
const {validLap}=await import('../leaderboard.js')
delete globalThis.localStorage

test('Silverstone uses Hamilton Straight, 22 staggered slots, two zones and a dedicated ranking',()=>{
  assert.equal(circuit,'silverstone')
  assert.equal(courseName,'실버스톤')
  assert.equal(length,5891)
  assert.ok(validLap(circuit,85000)&&!validLap(circuit,48000))
  assert.ok(at(0).equals(at(length)))
  assert.equal(timingLine%2,0)
  for(let i=0;i<22;i++){
    const s=grid.s-i*gridGap
    assert.ok(s<timingLine&&s>pitWallStart)
    assert.ok(Math.abs(angleDelta(heading(s)-heading(grid.s)))<.04)
    assert.ok(!inZone(s))
  }
  assert.equal(drsZones.length,2)
  assert.equal(markerPlan.filter(b=>b.label==='DRS').length,2)
  assert.ok(inZone(1200)&&inZone(4300)&&!inZone(3150))
  let min=Infinity,max=-Infinity
  for(let i=0;i<length;i++){
    const y=at(i).y
    min=Math.min(min,y);max=Math.max(max,y)
    assert.ok(Math.abs(hill[i])<.04)
  }
  assert.ok(max-min>10&&max-min<13)
})

// Interpolate the exported grass triangles, rather than assuming that the
// roadside slope is the same as the centreline (or on both sides).
function groundHeight({position:p,index,layer},start,end,x,z){
  let top=-Infinity
  for(let i=start;i<end;i+=3){
    if(layer[index[i]]!==2)continue
    const a=index[i]*3,b=index[i+1]*3,c=index[i+2]*3
    const bx=p[b]-p[a],bz=p[b+2]-p[a+2],cx=p[c]-p[a],cz=p[c+2]-p[a+2]
    const det=bx*cz-bz*cx
    if(Math.abs(det)<1e-6)continue
    const u=((x-p[a])*cz-(z-p[a+2])*cx)/det
    const v=((z-p[a+2])*bx-(x-p[a])*bz)/det
    if(u>=-.001&&v>=-.001&&u+v<=1.001)top=Math.max(top,(1-u-v)*p[a+1]+u*p[b+1]+v*p[c+1])
  }
  return top
}
function checkTrees(data,n){
  const {position:p,offsets,index,layer,uv}=data
  let trees=0
  for(let i=0;i<offsets.length-1;i++){
    for(let k=offsets[i];k<offsets[i+1];k+=6){
      const j=index[k]
      if(layer[j]!==5)continue
      // Only the first band of a tree card has a root. Check the rest
      // for a continuous join in both geometry and wind coordinates.
      const row=uv[j*2+1],base=row>=256?.36:0
      if(Math.abs(row%2-base)>.001){
        assert.ok(k>=offsets[i]+6)
        const previous=index[k-6]
        assert.equal(layer[previous],5)
        for(let side=0;side<2;side++){
          const a=previous+3-side,b=j+side
          for(let d=0;d<3;d++)assert.equal(p[a*3+d],p[b*3+d])
          for(let d=0;d<2;d++)assert.equal(uv[a*2+d],uv[b*2+d])
        }
        continue
      }
      const x=(p[3*j]+p[3*j+3])*.5,z=(p[3*j+2]+p[3*j+5])*.5
      const ground=groundHeight(data,offsets[i],offsets[i+1],x,z)
      const depth=ground-p[3*j+1]
      const s=n*200+i*2
      assert.ok(depth>.1&&depth<1.15,`Root at ${s} m embedded by ${depth} m`)
      trees++
    }
  }
  return trees
}

test('Silverstone road, kerbs and variable escape roads have no reversed strips or invalid meshes',()=>{
  for(let s=0;s<length;s+=2){
    const t=Math.min(length,s+2),forward=at(t).sub(at(s))
    for(const x of [roadHalf,8.7,barrierX,25,50])for(const side of [-1,1]){
      const edge=trackside(t,x*side).sub(trackside(s,x*side))
      assert.ok(forward.dot(edge)>0,`Fold at ${s} m, ${x*side} m lateral`)
    }
  }
  let vegetation=0
  for(let n=-1;n<chunkCount;n++){
    const data=n<0?chunk(0,length,true):chunk(n*200,n===chunkCount-1?length:n*200+200)
    assert.ok(data.position.length&&data.position.every(Number.isFinite))
    assert.ok(data.uv.every(Number.isFinite)&&data.index.every(k=>k<data.position.length/3))
    assert.equal(data.offsets.at(-1),data.index.length)
    if(n>=0)vegetation+=checkTrees(data,n)
  }
  assert.ok(vegetation>1000)
  for(const s of [240,1400,1620,3300])assert.equal(hasStand(s,1),true)
})

test('The pit divider and each assigned stall stay on the paved side',()=>{
  assert.ok(pitEntry<pitWallStart&&pitWall(0)&&!pitWall(pitWallEnd))
  for(let slot=0;slot<10;slot++){
    const c=newCar()
    Object.assign(c,{box:teamBox(slot),pit:true,s:teamBox(slot)-3.61,x:17.6,release:false,speed:23,boost:true})
    advance(c,{gas:1,brake:0,steer:0},{},()=>{},()=>{})
    assert.ok(!c.service&&!c.boost&&c.limiter)
    for(let n=0;n<100&&!c.service;n++)advance(c,{gas:1,brake:0,steer:0},{},()=>{},()=>{})
    assert.ok(c.service&&inPitBox(c.s,c.x,c.box))
    fitTyres(c,c.tyre,2.6)
    assert.ok(!c.service&&c.boxServed)
    assert.ok(inPitBox(c.s,c.x,c.box)&&wrap(c.s)<timingLine)
  }
})

test('A full Silverstone grid can clear a stopped player and finish a wet lap',()=>{
  const c=Object.assign(newCar(),{rain:1,wet:1,raining:true})
  let hits=0
  const race=localRace(c,{level:2,laps:1},()=>{},()=>hits++)
  for(let t=0;t<145;t++)race.advance(1)
  assert.equal(hits,0)
  assert.ok(race.bots.every(b=>b.finish>70&&b.finish<145&&b.tyre===4))
})

test('Both service crossings sit above the racing surface and keep a sheltered strip',async()=>{
  const {rainExposure}=await import('../wet-grip.js')
  for(const s of [1316,4208]){
    const data=chunk(s,s+2)
    const base=at(s).y
    assert.equal(rainExposure(s+4.5),0)
    assert.equal(rainExposure(s-3),1)
    assert.ok(Array.from(data.position).some((v,i)=>i%3===1&&Math.abs(v-base-6.48)<.01))
  }
})
