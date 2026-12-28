import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {summary} from '../diagnostics.js'
import {cachedSection} from '../terrain-cache.js'
import {chunk,separate,isCutout,isGround} from '../scenery.js'
import {length} from '../track.js'
test('A cached 200m section survives structured cloning; reject stale or incomplete mesh data',()=>{
  const record=structuredClone({revision:'current',mesh:chunk(0,200)})
  assert.ok(cachedSection(record,'current'))
  assert.equal(cachedSection(record,'previous'),null)
  record.mesh.offsets[2]=0xffffffff
  assert.equal(cachedSection(record,'current'),null)
  delete record.mesh.offsets
  assert.equal(cachedSection(record,'current'),null)
})
test('Apex Meshopt streams decode with baked hull and unshifted part origins',async()=>{
  const read=async name=>{
    const b=await readFile(`art/${name}.glb`),end=20+b.readUInt32LE(12)
    return [JSON.parse(b.subarray(20,end)),b.subarray(end+8)]
  }
  const [original]=await read('formula'),[asset,data]=await read('formula-apex')
  for(const n of original.nodes){
    const next=asset.nodes.find(o=>o.name===n.name)
    assert.deepEqual(next.translation,n.translation);assert.ok(!next.scale)
  }
  assert.ok(asset.materials.some(m=>m.normalTexture))
  await MeshoptDecoder.ready
  let count=0
  for(const view of asset.bufferViews){
    const q=view.extensions?.EXT_meshopt_compression
    if(!q)continue
    const start=q.byteOffset||0
    MeshoptDecoder.decodeGltfBuffer(new Uint8Array(view.byteLength),q.count,q.byteStride,data.subarray(start,start+q.byteLength),q.mode,q.filter)
    count++
  }
  assert.ok(count>9)
})
test('1% low uses mean slow tail, not reciprocal percentile',()=>{
  const s=summary([...Array(198).fill(10),40,60]);assert.equal(s.low,20);assert.equal(s.over33,2);assert.equal(s.over50,1)
})

test('indexes ground, wire and foliage apart without losing a triangle or a station',()=>{
  const sort=a=>Array.from(a).sort((x,y)=>x-y)
  const far=chunk(0,length,true),split=separate(far)
  assert.deepEqual(sort([...split.index,...split.groundIndex,...split.cutIndex,...split.wireIndex]),sort(far.index))
  const mesh=chunk(0,200),parts=separate(mesh),{offsets,index,layer}=mesh
  assert.equal(parts.index.length+parts.groundIndex.length+parts.cutIndex.length+parts.wireIndex.length,index.length)
  assert.ok(parts.index.every(i=>!isCutout(layer[i])&&!isGround(layer[i])));assert.ok(parts.groundIndex.every(i=>isGround(layer[i])));assert.ok(parts.cutIndex.every(i=>layer[i]===5))
  assert.ok(parts.wireIndex.every(i=>layer[i]===4));assert.equal(parts.wireOffsets.length,offsets.length)
  assert.equal(parts.offsets.length,offsets.length);assert.equal(parts.cutOffsets.length,offsets.length);assert.equal(parts.groundOffsets.length,offsets.length)
  for(let i=1;i<offsets.length;i++){
    const part=(list,at)=>Array.from(list.slice(at[i-1],at[i]))
    const whole=part(index,offsets),solid=part(parts.index,parts.offsets),cut=part(parts.cutIndex,parts.cutOffsets),ground=part(parts.groundIndex,parts.groundOffsets)
    assert.deepEqual(sort([...solid,...ground,...cut,...part(parts.wireIndex,parts.wireOffsets)]),sort(whole))
  }
  // The worker transfers every buffer once.
  const buffers=Object.values(parts).map(a=>a.buffer)
  assert.equal(new Set(buffers).size,buffers.length)
})
