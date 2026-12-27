// Sample both decks separately at one metre stations. Test the vertices and
// centre of each solid quad, and catch reversals in the roadside offsets.
// This is a regression check, not a continuous triangle intersection test.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
globalThis.localStorage={getItem:()=>process.argv[2]}
const {courses,isCircuit,circuit}=await import('../circuit.js')
if(!process.argv[2]){
  for(const [id] of courses){
    const result=spawnSync(process.execPath,[fileURLToPath(import.meta.url),id],{stdio:'inherit'})
    if(result.status!==0)process.exitCode=1
  }
  process.exit(process.exitCode||0)
}
assert.ok(isCircuit(process.argv[2]))
assert.equal(circuit,process.argv[2])
const {at,trackside,heading,length,chunkCount,roadHalf,pitWall,barrierX}=await import('../track.js')
const {chunk}=await import('../scenery.js')
const {boardRun}=await import('../advertising.js')
const {teamBox,pitCentre,inPitBox,targetHalf}=await import('../track.js')
const {newCar,advance,fitTyres}=await import('../drive.js')
const {rainExposure,surfaceGrip}=await import('../wet-grip.js')
const {fleet}=await import('../track-vehicles.js')
for(let slot=0;slot<10;slot++){
  const box=teamBox(slot)
  assert.ok(pitWall(box)&&inPitBox(box,pitCentre,box))
  for(const [s,x,expected] of [[box,pitCentre,true],[box,pitCentre-targetHalf-.1,false],
    [box+targetHalf+.1,pitCentre,false],[teamBox((slot+1)%10),pitCentre,false]]){
    const c=Object.assign(newCar(),{s,x,box,release:false,pit:true,energy:0})
    advance(c,{gas:0,brake:0,steer:0},{},()=>{},()=>{})
    assert.equal(c.service,expected,circuit+' bay '+slot)
    fitTyres(c,c.tyre,2.6)
    assert.equal(c.energy>0,expected)
  }
}
const harbour=circuit==='monaco'||circuit==='yas'
assert.ok(fleet.every(v=>v.kind==='yacht'))
assert.equal(fleet.some(v=>v.kind==='yacht'),harbour)
if(harbour){
  const s=circuit==='monaco'?1640:5251,x=circuit==='monaco'?0:12.7
  assert.equal(rainExposure(s,x),0)
  assert.equal(surfaceGrip('M',s,x,77,1),surfaceGrip('M',s,x,77,0))
  if(circuit==='yas')assert.equal(rainExposure(s,0),1)
}
for(const side of [-1,1]){
  let last
  for(let s=0;s<length;s+=2){
    const panel=boardRun(s,side)
    if(!panel){assert.ok(!last||last.last);last=null;continue}
    if(panel.first)assert.ok((!last||last.last)&&panel.u===0)
    else assert.ok(last&&last.row===panel.row&&last.v===panel.u)
    assert.ok((panel.v-panel.u)*side<0)
    if(panel.last)assert.ok(Math.abs(Math.round(panel.v)-panel.v)<1e-6)
    last=panel
  }
  assert.ok(!last||last.last)
}
const hash=new Map()
const cell=(x,z)=>Math.floor(x/10)+Math.floor(z/10)*4096
const sidefolds={}
for(let s=0;s<length;s++){
 const a=heading(s),u=Math.cos(a),v=Math.sin(a)
 const post=(l,r,x)=>{
  const p=at(s,x)
  for(const i of [-1,0,1])for(const j of [-1,0,1]){
   const k=cell(p.x,p.z)+i+j*4096;if(!hash.has(k))hash.set(k,[])
   hash.get(k).push([s,p.x,p.y,p.z,u,v,l-x,r-x,x])
  }
 }
 post(-roadHalf+.18,roadHalf-.18,0)
 if(pitWall(s))post(10.4,19.05,14.6)
 for(const x of [roadHalf,barrierX,19,26,55])for(const a of [-1,1]){
  if(trackside(s+1,a*x).sub(trackside(s,a*x)).dot(at(s+1).sub(at(s)))<=0)(sidefolds[a*x]??=[]).push(s)
 }
}
const hits=new Map(),quads={}
for(let n=-1;n<chunkCount;n++){
 const data=n<0?chunk(0,length,true):chunk(n*200,n===chunkCount-1?length:n*200+200)
 const {position:p,layer,offsets}=data
 assert.ok(p.every(Number.isFinite),circuit+' mesh contains non-finite coordinates')
 let j=0
 for(let i=0;i<p.length;i+=12){
  while(offsets[j+1]<=i/2)j++
  const id=layer[i/3]
  const origin=n<0?'back':n*200+j*2
  if(id===1)continue
  quads[id]=(quads[id]||0)+1
  for(let k=0;k<5;k++){
   const key=i+k*3
   const x=k===4?(p[i]+p[i+6])/2:p[key],y=k===4?(p[i+1]+p[i+7])/2:p[key+1],z=k===4?(p[i+2]+p[i+8])/2:p[key+2]
   const path=hash.get(cell(x,z))
   if(!path)continue
   for(const [s,cx,cy,cz,u,v,l,r,off] of path){
    if(y<cy+.16||y>cy+2.5)continue
    const dx=x-cx,dz=z-cz
    if(Math.abs(dx*u+dz*v)>.56)continue
    const q=dz*u-dx*v
    if(q<l||q>r)continue
    const tag=[off?'pit':'main',Math.floor(s/10)*10,origin==='back'?'bg':Math.floor(origin/10)*10,id].join('/')
    if(!hits.has(tag))hits.set(tag,[s,(q+off).toFixed(1),(y-cy).toFixed(1),origin,...[x,z].map(t=>t.toFixed(1))])
   }
  }
 }
}
console.log(process.argv[2],'intrusions',hits.size,'reversed offsets',Object.keys(sidefolds).length,Object.entries(sidefolds).map(([k,a])=>k+'='+a.length+'@'+a[0]).join(','),'quads',Object.values(quads).reduce((a,b)=>a+b,0))
for(const [tag,h] of [...hits].slice(0,60))console.log(tag,...h)
if(hits.size||Object.keys(sidefolds).length)process.exitCode=1
