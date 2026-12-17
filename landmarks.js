import * as T from 'three'
import {at} from './track.js'

export function landmarks(scene){
  const concrete=new T.MeshStandardMaterial({color:0x979698})
  const box=new T.BoxGeometry()
  function beam(parent,p,q,width,depth,material){
    const m=new T.Mesh(box,material)
    m.position.lerpVectors(p,q,.5)
    m.scale.set(width,depth,p.distanceTo(q))
    m.lookAt(q);parent.add(m)
  }
  beam(scene,at(4647,0,-.7),at(4735,0,-.7),29,1.3,concrete)
  for(const s of [4657,4725])for(const x of [-10,10])
    beam(scene,at(s,x,-17),at(s,x),3,3,concrete)
  const base=new T.Group(),wheel=new T.Group()
  base.position.copy(at(5670,-85,36));base.lookAt(at(5650,0,30));scene.add(base);base.add(wheel)
  const steel=new T.MeshStandardMaterial({color:0xeeeeef})
  const lights=new T.MeshBasicMaterial({color:0xff7452})
  const center=new T.Vector3()
  for(const side of [-1,1]){
    beam(base,new T.Vector3(side*14,-40,4),center,1.5,1.5,steel)
    const ring=new T.Mesh(new T.TorusGeometry(29,.33,6,96),lights)
    ring.position.z=side*1.5;wheel.add(ring)
  }
  const cabins=new T.InstancedMesh(new T.SphereGeometry(1.45,10,8),lights,32)
  const spokes=new T.InstancedMesh(box,steel,32),matrix=new T.Matrix4()
  for(let i=0;i<32;i++){
    const a=i*Math.PI/16,x=29*Math.cos(a),y=29*Math.sin(a)
    cabins.setMatrixAt(i,matrix.makeTranslation(x,y,0))
    spokes.setMatrixAt(i,matrix.makeRotationZ(a).scale(new T.Vector3(29,.18,.18)).setPosition(x/2,y/2,0))
  }
  wheel.add(cabins,spokes)
  return wheel
}
