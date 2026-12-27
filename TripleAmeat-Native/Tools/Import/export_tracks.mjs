// Read each web course in its own module graph. No browser state is persisted.
import {spawnSync} from 'node:child_process'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {Vector3} from 'three'

const [,,destination,id]=process.argv
if(!destination)throw Error('Usage: node export_tracks.mjs <output directory>')
if(!id){
  mkdirSync(destination,{recursive:true})
  for(const [course] of (await import('../../../circuit.js')).courses){
    const run=spawnSync(process.execPath,[fileURLToPath(import.meta.url),destination,course],{stdio:'inherit'})
    if(run.status!==0)throw Error(`${course}: export failed`)
  }
}else{
  globalThis.window=globalThis
  globalThis.location=new URL(`https://localhost/?circuit=${id}`)
  const t=await import('../../../track.js')
  const {rainExposure}=await import('../../../wet-grip.js')
  const {circuit}=await import('../../../circuit.js')
  assert.equal(id,circuit)
  const asCm=p=>[-p.z,p.x,p.y].map(m=>Math.round(m*1000)/10)
  const ribbon=['Name,DistanceCm,X,Y,Z,LeftX,LeftY,LeftZ,RightX,RightY,RightZ,Grade,DRS,Bridge,RainLeft,RainCenter,RainRight']
  let error=0
  for(let i=0;i<t.length;i++){
    const coords=[i,i*100]
    for(const lateral of [0,-t.roadHalf,t.roadHalf]){
      const p=t.at(i,lateral),[x,y,z]=asCm(p)
      coords.push(x,y,z)
      error=Math.max(error,p.distanceTo(new Vector3(y/100,z/100,-x/100)))
    }
    assert.ok(coords.every(Number.isFinite))
    const exposure=[-t.roadHalf,0,t.roadHalf].map(x=>rainExposure(i,x).toFixed(5))
    ribbon.push([...coords,t.hill[i].toFixed(7),Number(t.inZone(i)),Number(t.onDeck(i)),...exposure].join(','))
  }
  assert.ok(error<.00087)
  const {fleet,trackVehicles}=await import('../../../track-vehicles.js')
  assert.ok(fleet.every(v=>v.kind==='yacht'))
  const pitSlots=Array.from({length:10},(_,slot)=>{
    const s=t.teamBox(slot)
    assert.ok(t.pitWall(s)&&t.inPitBox(s,t.pitCentre,s))
    return {slot,stationCm:s*100,lateralCm:t.pitCentre*100,centre:asCm(t.at(s,t.pitCentre))}
  })
  const meta={pitSlots,pitLimitKmh:t.pitLimitKmh,pitTargetHalfCm:t.targetHalf*100,
    trucks:0,yachts:fleet.length,
    course:id,units:'cm',timingLine:t.timingLine*100,grid:asCm(t.at(t.grid.s,t.grid.x)),
    pitEntry:t.pitEntry*100,pitBox:t.pitStart*100,drs:t.drsZones.map(({start,end})=>[start*100,end*100])}
  // Separate pit centreline with continuous distance through the lap seam.
  const pit=['Name,DistanceCm,StationCm,X,Y,Z,HeightOffsetCm,Exposure,Limiter']
  for(let i=t.pitEntry;i<=t.length+t.apronEnd;i++){
    const station=t.wrap(i),lateral=t.pitX(station),xyz=asCm(t.at(station,lateral))
    assert.ok(xyz.every(Number.isFinite))
    pit.push([i-t.pitEntry,(i-t.pitEntry)*100,station*100,...xyz,Math.round(t.pitDip(station)*1000)/10,
      rainExposure(station,lateral).toFixed(5),Number(t.pitWall(station))].join(','))
  }
  writeFileSync(resolve(destination,id+'-pit.csv'),pit.join('\n')+'\n')
  const {precinct,tunnelFans}=await import('../../../circuit-architecture.js')
  const faces=[]
  function quad(a,b,c,d,material,colour){
    const points=[a,b,c,d].filter((p,i,arr)=>arr.findIndex(v=>v.distanceToSquared(p)<1e-10)===i)
    if(points.length<3)return
    const xyz=points.map(p=>[p.x,-p.z,p.y].map(v=>Math.round(v*1000)/1000))
    assert.ok(xyz.flat().every(Number.isFinite))
    faces.push([material,colour,xyz])
  }
  const {makeDistrict}=await import('../../../buildings/index.js')
  makeDistrict(quad)
  if(id==='spa'){
    const {laSource}=await import('../../../spa-infield.js')
    // Export the solid infield without the web renderer's textured tree cards.
    laSource((a,b,c,d,kind,tint)=>{if(kind===2)quad(a,b,c,d,kind,tint)})
  }
  precinct(quad)
  for(const s of new Set(fleet.map(f=>f.s)))trackVehicles(s,quad)
  if(id==='monaco')for(let s=1504;s<=1888;s+=64)for(const sign of [-1,1])tunnelFans(quad,s,sign)
  writeFileSync(resolve(destination,id+'-landmarks.json'),JSON.stringify({course:id,units:'m',axis:'Z_UP',
    attribution:'Building footprints © OpenStreetMap contributors (ODbL 1.0) https://www.openstreetmap.org/copyright',faces}))
  writeFileSync(resolve(destination,id+'.csv'),ribbon.join('\n')+'\n')
  writeFileSync(resolve(destination,id+'.json'),JSON.stringify(meta,null,2)+'\n')
  console.log(id,t.length,'stations; max error mm:',(error*1000).toFixed(3))
}
