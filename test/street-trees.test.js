import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.localStorage={getItem:key=>key==='triple-track'?'monaco':null}
const {plantBeside}=await import('../nature.js')
const {trackside,length,pitEntry,apronEnd,roadHalf,inGallery}=await import('../track.js')
delete globalThis.localStorage

test('Monaco street trees keep clear of the road, the pit lane and the tunnel',()=>{
  // Count real trunks, not polygons: a single palm has more faces than
  // all seven trees now identified as deciduous or needleleaved.
  const trees=new Map()
  for(let s=0;s<length;s+=2){
    const o=trackside(s),r=trackside(s,1).sub(o)
    plantBeside((a,b,c,d,layer,color,u)=>{
      assert.ok(!inGallery(s))
      assert.equal(layer,5)
      const tree=trees.get(s)||{base:a.y,top:-Infinity,broad:u>=.75}
      tree.top=Math.max(tree.top,c.y)
      trees.set(s,tree)
      const x=((a.x+b.x)/2-o.x)*r.x+((a.z+b.z)/2-o.z)*r.z
      if(a.y<o.y+2.5)assert.ok(Math.abs(x)>roadHalf+1,`${x.toFixed(1)} m at ${s}`)
      if(s>=pitEntry||s<apronEnd)assert.ok(x<0,`tree over the pit lane at ${s}`)
    },s)
  }
  assert.equal(trees.size,7)
  for(const s of [1012,1164,1172])assert.ok(trees.get(s).broad)
  for(const s of [2308,2320,2332,3016])assert.ok(!trees.get(s).broad)
  for(const [s,h] of [[1012,15],[1172,21]]){
    const {top,base}=trees.get(s)
    assert.ok(Math.abs(top-base-h)<.01)
  }
})
