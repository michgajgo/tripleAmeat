import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {heading,length,trackside,WIDEN} from './track.js'
import {silverstone} from './circuit.js'
import {hasStand} from './scenery.js'

// Seated figure in metres, facing local +Z. The vertex palette separates
// clothing, skin, shoes and hair so the crowd can use one draw per section.
function figure(cheer,distant=false){
  const parts=[]
  const up=new T.Vector3(0,1,0)
  function oval(start,end,width,depth,color){
    const a=new T.Vector3(...start),b=new T.Vector3(...end)
    const axis=b.clone().sub(a)
    const geo=distant?new T.OctahedronGeometry(1):new T.SphereGeometry(1,5,3)
    if(distant)geo.setIndex(Array.from({length:geo.attributes.position.count},(_,i)=>i))
    geo.scale(width,axis.length()*.55,depth)
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,axis.normalize()))
    geo.translate(...a.lerp(b,.5).toArray())
    const shading=new Float32Array(geo.attributes.position.count*3)
    const tint=new T.Color(color)
    for(let i=0;i<shading.length;i+=3)tint.toArray(shading,i)
    geo.setAttribute('color',new T.BufferAttribute(shading,3))
    parts.push(geo)
  }
  const skin=cheer?0xae7457:0xe0ac84,shirt=0xffffff,pants=0x243449
  oval([0,.02,0],[0,.64,.08],.208,.145,shirt)
  if(!distant)oval([0,.49,.06],[0,.64,.07],.235,.128,shirt)
  if(!distant)oval([0,.57,.07],[0,.72,.09],.07,.075,skin)
  oval([0,.66,.1],[0,.905,.1],.095,.109,skin)
  oval([0,.785,.078],[0,.929,.081],.108,.119,cheer?0xb92526:0x2e231f)
  if(cheer)oval([0,.826,.08],[0,.826,.255],.1,.014,0xa91b1d)
  for(const side of [-1,1]){
    const x=side*.104
    oval([x,.086,.015],[x,.05,.399],.097,.086,pants)
    if(!distant)oval([x,.065,.38],[x,-.335,.435],.069,.062,pants)
    if(!distant)oval([x,-.35,.386],[x,-.35,.604],.074,.06,0x18191b)
    const elbow=cheer?[side*.305,.822,.09]:[side*.215,.301,.18]
    const hand=cheer?[side*.225,1.083,.12]:[side*.103,.187,.356]
    oval([side*.163,.585,.063],elbow,.071,.076,shirt)
    oval(elbow,hand,.049,.048,skin)
    if(!distant)oval(hand,[hand[0],hand[1]+(cheer?.103:-.05),hand[2]+.06],.05,.052,skin)
  }
  const geo=mergeGeometries(parts)
  for(const part of parts)part.dispose()
  return geo
}

export function spectators(scene,low){
  const templates=[figure(false),figure(true)],distant=[figure(false,true),figure(true,true)]
  const fabric=new T.MeshLambertMaterial({vertexColors:true})
  fabric.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',`
      vColor = color.r > .99 ? instanceColor : color.rgb;
    `)
  }
  const palette=[0xf3eee8,0xb71e2d,0x253d66,0x2f353d,0xf1b532,0x06878f,0xd74224,0x57739e]
  let seed=6129
  function rand(){seed=seed*16807%2147483647;return seed/2147483647}
  const groups=[],dummy=new T.Object3D(),color=new T.Color()
  for(const side of silverstone?[-1,1]:[-1])for(let start=0;start<length;start+=52){
    const seats=[[],[]]
    for(let s=start;s<Math.min(length,start+52);s+=2){
      if(!hasStand(s,side))continue
      for(let row=0;row<10;row+=low?2:1)for(let seat=0;seat<3;seat++){
        const station=s+.32+.65*seat
        if(station%22<1.7||rand()<.28)continue
        seats[rand()<.17?1:0].push(station,row)
      }
    }
    for(let pose=0;pose<2;pose++){
      const list=seats[pose]
      if(!list.length)continue
      const mesh=new T.InstancedMesh(templates[pose],fabric,list.length/2)
      for(let i=0;i<list.length;i+=2){
        const s=list[i],r=list[i+1]
        trackside(s,side*(15.81+WIDEN+r*.85),1.58+r*.62,dummy.position)
        dummy.rotation.set(.05*rand(),(side>0?Math.PI:0)-heading(s)+(rand()-.5)*.6,(rand()-.5)*.1)
        dummy.scale.setScalar(.88+rand()*.21);dummy.updateMatrix()
        mesh.setMatrixAt(i/2,dummy.matrix)
        mesh.setColorAt(i/2,color.setHex(palette[Math.floor(rand()*palette.length)]).multiplyScalar(.65+.35*rand()))
      }
      mesh.computeBoundingSphere();scene.add(mesh);groups.push({mesh,pose,s:start+26})
    }
  }
  function update(s,economy){
    const range=economy?86:158
    for(const group of groups){
      const delta=Math.abs(group.s-s),d=Math.min(delta,length-delta)
      group.mesh.visible=d<range
      if(group.mesh.visible){
        // Reuse the same transforms and colours at both detail levels.
        group.mesh.geometry=(!economy&&d<34?templates:distant)[group.pose]
        // The grandstands occupy a few rows of pixels at speed. Keep a
        // scattered sample (seats are interleaved across the whole stand).
        const count=group.mesh.instanceMatrix.count
        group.mesh.count=economy?Math.ceil(count*.34):d<34?Math.ceil(count*.55):count
      }
    }
  }
  update.dispose=()=>{
    for(const {mesh} of groups){scene.remove(mesh);mesh.dispose()}
    for(const geo of [...templates,...distant])geo.dispose()
    fabric.dispose()
  }
  return update
}
