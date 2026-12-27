// The route and scenery share the same right-handed world. Convert both to
// Unity once at export. Keep 200 m sections separate for frustum culling.
import {gzipSync} from 'node:zlib'
import {writeFileSync} from 'node:fs'
import {chunk} from '../scenery.js'
import {chunkCount,length} from '../track.js'
import {circuit} from '../circuit.js'

export function exportScenery(){
  const buffers=[],trees=new Map()
  const count=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);buffers.push(b)}
  count(1) // format version
  count(chunkCount+1)
  let faces=0,metres=0
  for(let i=-1;i<chunkCount;i++){
    const {position:p,layer,uv,tint}=i<0?chunk(0,length,true):chunk(i*200,i===chunkCount-1?length:(i+1)*200)
    if(!p.every(Number.isFinite)||!uv.every(Number.isFinite))throw Error('Non-finite scenery')
    const buffer=Buffer.alloc(layer.length/4*68)
    let offset=0
    const f=x=>{buffer.writeFloatLE(x,offset);offset+=4}
    for(let k=0;k<layer.length;k+=4){
      const id=layer[k],j=k*3,u=k*2
      if(id===1){
        if(uv[u+1]!==metres)throw Error("Track gap at "+metres)
        metres=uv[u+5]
      }
      if(id===5){
        // Use only the first trunk contact of each set of crossed cards.
        const v=uv[u+1],base=v>=256?.36:0
        if(Math.abs(v%2-base)>.0001)continue
        const x=(p[j]+p[j+3])*.5,y=p[j+1],z=-(p[j+2]+p[j+5])*.5
        const radius=Math.hypot(x-p[j],z+p[j+2])
        const height=(p[j+7]-y)*Math.round((.998-base)/(uv[u+5]-v))
        const species=Math.floor(uv[u]*8)
        trees.set([x.toFixed(2),z.toFixed(2)].join(','),[x,y,z,radius,height,
          tint[j+1]<tint[j]*.94?2:species>=6||base?1:0])
        continue
      }
      for(let l=j;l<j+12;l+=3){f(p[l]);f(p[l+1]);f(-p[l+2])}
      for(const l of [0,1,4,5])f(uv[u+l])
      for(let l=0;l<3;l++)buffer[offset++]=Math.min(255,Math.max(0,Math.round(255*(tint[j+l]+tint[j+6+l])*.5)))
      buffer[offset++]=id
    }
    count(offset/68);faces+=offset/68
    buffers.push(buffer.subarray(0,offset))
  }
  if(metres!==length)throw Error("Incomplete lap at "+metres+" of "+length)
  count(trees.size)
  for(const tree of trees.values()){
    if(!tree.every(Number.isFinite)||tree[3]<=0||tree[4]<=0)throw Error('Invalid tree')
    const buf=Buffer.alloc(24)
    tree.forEach((v,i)=>buf.writeFloatLE(v,i*4))
    buffers.push(buf)
  }
  const bytes=gzipSync(Buffer.concat(buffers),{level:6})
  console.log(circuit,faces,'faces,',trees.size,'trees,',bytes.length,'bytes')
  writeFileSync(new URL('../TripleAmeat-Unity/Assets/Resources/'+circuit+'World.bytes',import.meta.url),bytes)
}
