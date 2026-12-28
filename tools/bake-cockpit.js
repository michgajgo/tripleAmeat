// Offline only. Bake the original cockpit and driver rig into metres for URP.
// The shaft and six sleeve links keep their own coordinate frames. Sample
// wrist/elbow poses at 17 wheel angles, then interpolate in the player.
import {Vector3,Matrix4} from 'three'
import {makeCockpit} from '../cockpit.js'
import {newCar} from '../drive.js'

export function bake(){
  const rig=makeCockpit('ferrari'),car=newCar()
  const root=rig.mesh,wheel=root.getObjectByName('steeringWheel')
  const bones=[root,wheel,...root.children.filter(o=>o.isGroup&&o!==wheel)]
  const chunks=[]
  const bytes=a=>chunks.push(new Uint8Array(a.buffer))
  const ints=(...n)=>bytes(new Int32Array(n))
  const floats=(...n)=>bytes(new Float32Array(n))
  const pose=i=>{
    car.steer=i/8
    car.wheelAngle=car.steer*1.31/4.4
    rig.animate(car,'N',0,16/9,true)
    root.updateMatrixWorld(true)
  }
  ints(bones.length)
  for(let i=-8;i<=8;i++){
    pose(i)
    for(const {position:p,quaternion:q} of bones)floats(p.x,p.y,-p.z,-q.x,-q.y,q.z,q.w)
  }
  pose(0)
  const maps=[],batches=[]
  for(const [link,group] of bones.entries()){
    const inverse=group.matrixWorld.clone().invert()
    group.traverseVisible(obj=>{
      if(!obj.isMesh||obj.isInstancedMesh)return
      if(!link&&bones.slice(1).some(b=>b.getObjectById(obj.id)))return
      const {geometry:g,material:m}=obj
      if(!g.attributes.position||!m.color)return
      const local=new Matrix4().multiplyMatrices(inverse,obj.matrixWorld)
      const {position,normal,uv}=g.attributes,p=new Vector3()
      const count=position.count,vertices=new Float32Array(count*8)
      for(let i=0;i<count;i++){
        obj.getVertexPosition(i,p).applyMatrix4(local)
        vertices.set([p.x,p.y,-p.z],i*8)
        p.fromBufferAttribute(normal,i).transformDirection(local)
        vertices.set([p.x,p.y,-p.z,uv?uv.getX(i):0,uv?uv.getY(i):0],i*8+3)
      }
      const index=g.index?new Uint32Array(g.index.array):Uint32Array.from({length:count},(_,j)=>j)
      let tex=-1
      if(m.map&&m.map.image?.toDataURL&&obj.name!=='wheelOLED'){
        tex=maps.indexOf(m.map)
        if(tex<0)tex=maps.push(m.map)-1
      }
      batches.push({link,tex,m,vertices,index,lcd:obj.name==='wheelOLED'})
    })
  }
  ints(maps.length)
  for(const tex of maps){
    const raw=atob(tex.image.toDataURL('image/png').split(',')[1])
    ints(raw.length)
    bytes(Uint8Array.from(raw,c=>c.charCodeAt(0)))
  }
  ints(batches.length)
  for(const {link,tex,m,vertices,index,lcd} of batches){
    ints(link,tex,lcd?1:0)
    floats(...m.color.toArray(),m.metalness||0,m.map?.repeat.x||1,m.map?.repeat.y||1)
    ints(vertices.length/8,index.length)
    bytes(vertices);bytes(index)
  }
  const result=new Uint8Array(chunks.reduce((s,b)=>s+b.length,0))
  let offset=0
  for(const c of chunks){result.set(c,offset);offset+=c.length}
  return result
}
