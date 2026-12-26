import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {heading,length,trackside,at,WIDEN} from './track.js'
import {silverstone} from './circuit.js'
import {hasStand} from './scenery.js'

// Seated figure in metres, facing local +Z. The vertex palette separates
// clothing, skin, shoes and hair so the crowd can use one draw per section.
function figure(cheer,distant=false){
  const parts=[]
  const up=new T.Vector3(0,1,0)
  function oval(start,end,width,depth,color,joint=0){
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
    geo.setAttribute('joint',new T.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(joint),1))
    parts.push(geo)
  }
  const skin=cheer?0xae7457:0xe0ac84,shirt=0xffffff,pants=0x243449
  oval([0,.02,0],[0,.64,.08],.208,.145,shirt)
  if(!distant)oval([0,.49,.06],[0,.64,.07],.235,.128,shirt)
  if(!distant)oval([0,.57,.07],[0,.72,.09],.07,.075,skin)
  oval([0,.66,.1],[0,.905,.1],.095,.109,skin,1)
  oval([0,.785,.078],[0,.929,.081],.108,.119,cheer?0xb92526:0x2e231f,1)
  if(cheer)oval([0,.826,.08],[0,.826,.255],.1,.014,0xa91b1d,1)
  for(const side of [-1,1]){
    const x=side*.104
    oval([x,.086,.015],[x,.05,.399],.097,.086,pants)
    if(!distant)oval([x,.065,.38],[x,-.335,.435],.069,.062,pants)
    if(!distant)oval([x,-.35,.386],[x,-.35,.604],.074,.06,0x18191b)
    const elbow=cheer?[side*.305,.822,.09]:[side*.215,.301,.18]
    const hand=cheer?[side*.225,1.083,.12]:[side*.103,.187,.356]
    oval([side*.163,.585,.063],elbow,.071,.076,shirt,side*2)
    oval(elbow,hand,.049,.048,skin,side*2)
    if(!distant)oval(hand,[hand[0],hand[1]+(cheer?.103:-.05),hand[2]+.06],.05,.052,skin,side*2)
  }
  const geo=mergeGeometries(parts)
  for(const part of parts)part.dispose()
  return geo
}

export function spectators(scene,low){
  const templates=[figure(false),figure(true)],distant=[figure(false,true),figure(true,true)]
  const fabric=new T.MeshLambertMaterial({vertexColors:true})
  const focus={value:new T.Vector3()},reaction={value:new T.Vector4()}
  fabric.onBeforeCompile=shader=>{
    shader.uniforms.followCar=focus;shader.uniforms.reaction=reaction
    shader.vertexShader='uniform vec3 followCar; uniform vec4 reaction; attribute float joint;\n'+shader.vertexShader
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      // Apply rotations in the same local frame at both levels of detail.
      if(joint!=0.&&reaction.w>0.){
        vec3 toCar=followCar-instanceMatrix[3].xyz;
        float phase=instanceMatrix[3].x*3.8+instanceMatrix[3].z*2.9;
        float nearCar=1.-smoothstep(25.,85.,length(toCar));
        if(joint==1.){
          float turn=clamp(dot(toCar,instanceMatrix[0].xyz)/max(4.,length(toCar)),-.95,.95)*nearCar;
          float c=cos(turn),s=sin(turn);
          transformed.xz=mat2(c,-s,s,c)*(position.xz-vec2(0.,.075))+vec2(0.,.075);
          transformed.y+=nearCar*(.014*sin(phase+reaction.x*4.)-.046*reaction.z);
        }else{
          float hand=sign(joint);
          vec2 pivot=vec2(hand*.163,.585);
          float swing=nearCar*hand*(.056+.33*reaction.y)*sin(phase+reaction.x*6.+hand);
          swing+=hand*nearCar*.25*reaction.z;
          float c=cos(swing),s=sin(swing);
          transformed.xy=mat2(c,s,-s,c)*(position.xy-pivot)+pivot;
        }
      }
    `)
    shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',`
      vColor = color.r > .99 ? instanceColor : color.rgb;
    `)
  }
  const palette=[0xf3eee8,0xb71e2d,0x253d66,0x2f353d,0xf1b532,0x06878f,0xd74224,0x57739e]
  let seed=6129
  function rand(){seed=seed*16807%2147483647;return seed/2147483647}
  // An open canopy shared by front-row spectators. Skip this batch in
  // economy mode. It never casts a shadow through the grandstand roof.
  const canopy=new T.ConeGeometry(.51,.21,8,1,true)
  const cloth=new T.MeshLambertMaterial({side:T.DoubleSide})
  const builds=[[.93,.9],[1.03,.96],[.92,1.04],[1.07,1.11],[1.1,1.02],[.91,.95],[1.04,1.04],[.88,1.08]]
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
      const canopies=[]
      for(let i=0;i<list.length;i+=2){
        const s=list[i],r=list[i+1]
        trackside(s,side*(15.81+WIDEN+r*.85),1.58+r*.62,dummy.position)
        dummy.rotation.set(.05*rand(),(side>0?Math.PI:0)-heading(s)+(rand()-.5)*.6,(rand()-.5)*.1)
        const [width,height]=builds[Math.floor(rand()*builds.length)]
        dummy.scale.set(width,height,width);dummy.updateMatrix()
        if(!low&&!pose&&r<4&&r%2===0&&s%3<.63)canopies.push(dummy.position.clone())
        mesh.setMatrixAt(i/2,dummy.matrix)
        mesh.setColorAt(i/2,color.setHex(palette[Math.floor(rand()*palette.length)]).multiplyScalar(.65+.35*rand()))
      }
      let umbrellas
      if(canopies.length){
        umbrellas=new T.InstancedMesh(canopy,cloth,canopies.length)
        canopies.forEach((p,i)=>{
          umbrellas.setMatrixAt(i,new T.Matrix4().makeTranslation(p.x,p.y+1.14,p.z))
          umbrellas.setColorAt(i,color.setHex(palette[(i+start)%palette.length]))
        })
        umbrellas.visible=false
      }
      mesh.computeBoundingSphere();scene.add(mesh)
      if(umbrellas)scene.add(umbrellas)
      groups.push({mesh,pose,s:start+26,umbrellas})
    }
  }
  let rank
  function update(s,economy,car={x:0},env={},dt=0,launch=false,reduced=false){
    const r=reaction.value
    at(s,car.x,1,focus.value)
    r.x=(r.x+dt)%(Math.PI*100)
    r.y=launch||car.rank<rank?1:Math.max(0,r.y-dt*.62)
    r.z=Math.min(1,Math.max(car.impact||0,r.z-dt*1.6))
    r.w=reduced||economy?0:1
    rank=car.rank
    const range=economy?86:158
    for(const group of groups){
      const delta=Math.abs(group.s-s),d=Math.min(delta,length-delta)
      group.mesh.visible=d<range
      if(group.umbrellas)group.umbrellas.visible=!economy&&env.rain>.14&&d<105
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
    for(const {mesh,umbrellas} of groups){
      scene.remove(mesh);mesh.dispose()
      if(umbrellas){scene.remove(umbrellas);umbrellas.dispose()}
    }
    canopy.dispose();cloth.dispose()
    for(const geo of [...templates,...distant])geo.dispose()
    fabric.dispose()
  }
  return update
}
