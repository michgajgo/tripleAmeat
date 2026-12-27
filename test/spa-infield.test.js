import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {trackside,pitOuter,pitWallEnd,apronEnd} from '../track.js'
import {bankSection,laSource} from '../spa-infield.js'
import {treeCards,palm} from '../foliage.js'

test('La Source infield joins both pit exit edges without a discontinuity or flipped slope',()=>{
  let prev
  for(let s=pitWallEnd;s<(pitWallEnd+apronEnd)/2;s+=2){
    const row=bankSection(s),opposite=pitWallEnd+apronEnd-s
    assert.deepEqual(row[0],trackside(s,pitOuter(s)))
    assert.deepEqual(row.at(-1),trackside(opposite,pitOuter(opposite)))
    if(prev)for(const [i,p] of row.entries())assert.ok(Math.abs(p.y-prev[i].y)<.18,'height jump at '+s)
    prev=row
  }
  let winding=0,faces=0
  laSource((a,b,c,d,id)=>{
    if(id!==2)return
    for(const [p,q] of [[b,c],[c,d]]){
      if(p.equals(q))continue
      const up=p.clone().sub(a).cross(q.clone().sub(a)).y
      winding ||= Math.sign(up)
      assert.ok(winding*up>0)
      faces++
    }
  })
  assert.ok(faces>1200)
})

test('The base stays anchored and wind coordinates match along shared tree and palm edges',()=>{
  const base=new Vector3(12,4,10)
  for(const build of [emit=>treeCards(emit,base,14,3,.3,5,0xffffff,.9),emit=>palm(emit,base,73)]){
    const weights=new Map()
    let roots=0,tips=0
    build((a,b,c,d,id,color,u,v,U,V)=>{
      for(const [p,x,y] of [[a,u,v],[b,U,v],[c,U,V],[d,u,V]]){
        if(p.y===base.y){assert.equal(y%2,0);roots++}
        if(y%2>.98)tips++
        const key=p.toArray().map(t=>t.toFixed(5)).join()
        const weight=[id===5?1:x,y]
        if(weights.has(key))assert.deepEqual(weights.get(key),weight)
        weights.set(key,weight)
      }
    })
    assert.ok(roots&&tips)
  }
})
