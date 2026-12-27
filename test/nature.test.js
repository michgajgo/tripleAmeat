import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.localStorage={getItem:key=>key==='triple-track'?'suzuka':null}
const {chunk}=await import('../scenery.js')
const {chunkCount,length,trackside,nearRoad}=await import('../track.js')
const {woodAt,bankAt,bankCrest,crownAt}=await import('../nature.js')
delete globalThis.localStorage

// Interpolate the exported grass triangles, rather than assuming that the
// roadside slope is the same as the centreline (or on both sides).
function groundHeight({position:p,index,layer},start,end,x,z){
  let top=-Infinity
  for(let i=start;i<end;i+=3){
    if(layer[index[i]]!==2)continue
    const a=index[i]*3,b=index[i+1]*3,c=index[i+2]*3
    const bx=p[b]-p[a],bz=p[b+2]-p[a+2],cx=p[c]-p[a],cz=p[c+2]-p[a+2]
    const det=bx*cz-bz*cx
    if(Math.abs(det)<1e-6)continue
    const u=((x-p[a])*cz-(z-p[a+2])*cx)/det
    const v=((z-p[a+2])*bx-(x-p[a])*bz)/det
    if(u>=-.001&&v>=-.001&&u+v<=1.001)top=Math.max(top,(1-u-v)*p[a+1]+u*p[b+1]+v*p[c+1])
  }
  return top
}
function checkTrees(data,n){
  const {position:p,offsets,index,layer,uv}=data
  let trees=0
  for(let i=0;i<offsets.length-1;i++){
    for(let k=offsets[i];k<offsets[i+1];k+=6){
      const j=index[k]
      if(layer[j]!==5)continue
      // Only the first band of a tree card has a root. Check the rest
      // for a continuous join in both geometry and wind coordinates.
      const row=uv[j*2+1],base=row>=256?.36:0
      if(Math.abs(row%2-base)>.001){
        assert.ok(k>=offsets[i]+6)
        const previous=index[k-6]
        assert.equal(layer[previous],5)
        for(let side=0;side<2;side++){
          const a=previous+3-side,b=j+side
          for(let d=0;d<3;d++)assert.equal(p[a*3+d],p[b*3+d])
          for(let d=0;d<2;d++)assert.equal(uv[a*2+d],uv[b*2+d])
        }
        continue
      }
      const x=(p[3*j]+p[3*j+3])*.5,z=(p[3*j+2]+p[3*j+5])*.5
      const ground=groundHeight(data,offsets[i],offsets[i+1],x,z)
      const depth=ground-p[3*j+1]
      const s=n*200+i*2
      assert.ok(Number.isFinite(ground),`No bank underneath tree at ${s} m`)
      assert.ok(depth>.1&&depth<2.6,`Root at ${s} m embedded by ${depth} m`)
      trees++
    }
  }
  return trees
}

test('Trees only stand where the map has woodland, rooted in the bank',()=>{
  let trees=0
  for(let n=0;n<chunkCount;n++)trees+=checkTrees(chunk(n*200,n===chunkCount-1?length:n*200+200),n)
  assert.ok(trees>800,`${trees} trees`)
})

test('Distant canopies follow the rendered ground and fill holes in the height map',()=>{
  const data=chunk(0,length,true),{position:p,index,layer,uv}=data
  let sampled=0,missing=0
  for(let k=0;k<index.length;k+=6){
    const j=index[k]
    if(layer[j]!==5||uv[j*2+1]>=256)continue
    const x=(p[3*j]+p[3*j+3])*.5,z=(p[3*j+2]+p[3*j+5])*.5
    const kind=woodAt(x,z)
    if(!kind||kind===4)continue
    const h=p[3*j+7]-p[3*j+1]
    if(crownAt(x,z)){
      sampled++
      assert.ok(Math.abs(h-Math.max(3,crownAt(x,z)))<.01)
    }
    else{missing++;assert.ok(h>=2.99&&h<36)}
    if((sampled+missing)%57===0){
      const y=groundHeight(data,0,index.length,x,z)
      assert.ok(Math.abs(y-p[3*j+1]-.35)<.01,`Unsupported distant tree at ${x}, ${z}`)
    }
  }
  assert.ok(sampled>300&&missing>100)
})

test('Suzuka is wooded outside the first esses and open towards the paddock',()=>{
  const wooded=a=>{
    let hit=0
    for(let s=440;s<920;s+=8)for(let x=20;x<56;x+=6){const p=trackside(s,a*x);hit+=woodAt(p.x,p.z)?1:0}
    return hit
  }
  assert.ok(wooded(1)>4*wooded(-1))
  for(let s=0;s<length;s+=20)for(const a of [-1,1]){
    const h=bankCrest(s,a)
    assert.ok(h>=2.3&&h<=8.6&&Math.abs(h-bankCrest(s+4,a))<.9)
    assert.ok(bankAt(s,a,30)<=bankAt(s,a,50))
  }
  assert.equal(woodAt(1e6,0),0)
  assert.ok(nearRoad(trackside(100),5))
})
