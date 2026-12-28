// Preserve the exact web geometry and track UVs for the offline Unity build.
// Independent compressed chunks let the player use normal frustum culling.
import {writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
const course=process.argv[2]
globalThis.localStorage={getItem:()=>course}
const {chunk}=await import('../scenery.js')
const {supporters}=await import('../stands.js')
let spectators=0
const {chunkCount,length}=await import('../track.js')
if((await import('../circuit.js')).circuit!==course)throw Error('Wrong circuit')
const header=Buffer.alloc(4)
header.writeInt32LE(chunkCount+1)
const blocks=[header]
for(let i=-1;i<chunkCount;i++){
  const mesh=i<0?chunk(0,length,true):chunk(i*200,i===chunkCount-1?length:(i+1)*200)
  const {position:p,layer,tint,uv}=mesh
  const people=[]
  if(i>=0)supporters(i*200,i===chunkCount-1?length:(i+1)*200,seat=>people.push(seat))
  const count=layer.length/4+people.length
  spectators+=people.length
  const bytes=Buffer.alloc(4+count*71)
  let k=0
  bytes.writeInt32LE(count,k);k+=4
  function put(n){
    if(!Number.isFinite(n))throw Error('Invalid coordinate')
    bytes.writeFloatLE(n,k);k+=4
  }
  for(let v=0;v<layer.length;v+=4){
    bytes[k++]=layer[v]
    for(let j=0;j<12;j++)put((j%3===2?-1:1)*p[v*3+j])
    for(const j of [0,1,4,5])put(uv[v*2+j])
    for(const j of [0,1,2,6,7,8])bytes[k++]=Math.round(255*Math.min(1,Math.max(0,tint[v*3+j])))
  }
  for(const {p,turn,w,h,dim,u,v,U,V} of people){
    bytes[k++]=51
    const x=.5*w*Math.cos(turn),z=.5*w*Math.sin(turn)
    for(const [t,y] of [[-1,0],[1,0],[1,h],[-1,h]]){
      put(p.x+x*t); put(p.y+y); put(-p.z+z*t)
    }
    for(const f of [u,v,U,V])put(f)
    for(let j=0;j<6;j++)bytes[k++]=Math.min(255,Math.round(225*dim))
  }
  if(k!==bytes.length)throw Error('Misaligned mesh')
  blocks.push(bytes)
}
writeFileSync(new URL('../TripleAmeat-Unity/Assets/Resources/'+course+'-world.bytes',import.meta.url),gzipSync(Buffer.concat(blocks)))
console.log(course,spectators,'supporters')
