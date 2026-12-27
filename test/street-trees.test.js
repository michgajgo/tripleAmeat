import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.localStorage={getItem:key=>key==='triple-track'?'monaco':null}
const {plantBeside}=await import('../nature.js')
const {trackside,length,pitEntry,apronEnd,roadHalf,inGallery}=await import('../track.js')
delete globalThis.localStorage

test('Monaco street trees keep clear of the road, the pit lane and the tunnel',()=>{
  let cards=0
  for(let s=0;s<length;s+=2){
    const o=trackside(s),r=trackside(s,1).sub(o)
    plantBeside((...v)=>{
      const [a,b]=v;cards++
      assert.ok(!inGallery(s))
      const x=((a.x+b.x)/2-o.x)*r.x+((a.z+b.z)/2-o.z)*r.z
      if(a.y<o.y+2.5)assert.ok(Math.abs(x)>roadHalf+1,`${x.toFixed(1)} m at ${s}`)
      if(s>=pitEntry||s<apronEnd)assert.ok(x<0,`tree over the pit lane at ${s}`)
    },s)
  }
  assert.ok(cards>100)
})
