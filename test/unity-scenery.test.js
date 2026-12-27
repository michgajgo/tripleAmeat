import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {courses} from '../circuit.js'

const assets=new URL('../TripleAmeat-Unity/Assets/Resources/',import.meta.url)
for(const [id,,,,start] of courses){
  test(id+' Unity export covers the full lap and places the car on the timing line',()=>{
    const route=JSON.parse(readFileSync(new URL(id+'.json',assets),'utf8'))
    const data=gunzipSync(readFileSync(new URL(id+'World.bytes',assets)))
    assert.equal(data.readInt32LE(0),1)
    const sections=data.readInt32LE(4)
    let off=8,end=0,gridError=Infinity
    for(let section=0;section<sections;section++){
      const count=data.readInt32LE(off)
      off+=4
      for(let i=0;i<count;i++,off+=68){
        if(data[off+67]!==1)continue
        assert.equal(data.readFloatLE(off+52),end)
        if(end===start){
          const {x,y,z}=route.path[0]
          const delta=(j,c)=>c-(data.readFloatLE(off+j)+data.readFloatLE(off+12+j))*.5
          gridError=Math.hypot(delta(0,x),delta(4,y),delta(8,z))
        }
        end=data.readFloatLE(off+60)
      }
    }
    assert.equal(end,route.length)
    assert.ok(gridError<.01,'Spawn must be centred on the timing stripe')
    const trees=data.readInt32LE(off)
    assert.equal(off+4+trees*24,data.length)
    if(id!=='yas')assert.ok(trees>0)
  })
}
