// Freeze the same banked centreline for a local Unity time trial. Five
// separate imports because circuit.js selects a course once, at startup.
import {spawnSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const id=process.argv[2]
if(!id){
  for(const [name] of (await import('../circuit.js')).courses){
    const run=spawnSync(process.execPath,[fileURLToPath(import.meta.url),name],{stdio:'inherit'})
    if(run.status!==0)throw Error('Export failed for '+name)
  }
}else{
  globalThis.window=globalThis
  globalThis.location=new URL('https://localhost/?circuit='+id)
  const {at,length,timingLine,roadHalf,drsZones}=await import('../track.js')
  const {circuit,splits}=await import('../circuit.js')
  if(circuit!==id)throw Error('Unexpected course')
  const count=Math.ceil(length/3)
  const path=Array.from({length:count},(_,i)=>{
    const p=at((timingLine+i*length/count)%length)
    return {x:+p.x.toFixed(3),y:+p.y.toFixed(3),z:+(-p.z).toFixed(3)}
  })
  const data=JSON.stringify({length,roadHalf,timingLine,drsZones,split1:splits[0],split2:splits[1],path})
  if(data.includes('null'))throw Error('Invalid coordinates')
  writeFileSync(new URL('../TripleAmeat-Unity/Assets/Resources/'+id+'.json',import.meta.url),data+'\n')
  const {bakeGroves}=await import('./unity-groves.mjs')
  const groves=bakeGroves(path,roadHalf)
  if(!groves.plants.length||!groves.plants.every(Number.isFinite)||!groves.elevation.every(Number.isFinite))throw Error('Invalid landscape for '+id)
  writeFileSync(new URL('../TripleAmeat-Unity/Assets/Resources/'+id+'-groves.json',import.meta.url),JSON.stringify(groves)+'\n')
  console.log(id,groves.plants.length/5,'plantings',groves.cols+' × '+groves.rows,'terrain samples')
}
