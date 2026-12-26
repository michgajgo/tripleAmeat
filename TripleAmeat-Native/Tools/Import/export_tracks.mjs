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
  const meta={course:id,units:'cm',timingLine:t.timingLine*100,grid:asCm(t.at(t.grid.s,t.grid.x)),
    pitEntry:t.pitEntry*100,pitBox:t.pitStart*100,drs:t.drsZones.map(({start,end})=>[start*100,end*100])}
  writeFileSync(resolve(destination,id+'.csv'),ribbon.join('\n')+'\n')
  writeFileSync(resolve(destination,id+'.json'),JSON.stringify(meta,null,2)+'\n')
  console.log(id,t.length,'stations; max error mm:',(error*1000).toFixed(3))
}
