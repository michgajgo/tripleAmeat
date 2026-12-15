import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// The chassis points down local -Z. Bake the fixed suspension and aero parts once per material.
export function makeCar(){
  const car=new T.Group(),parts=new Map()
  const paint=new T.MeshStandardMaterial({color:0xe4091b,metalness:.33,roughness:.21,envMapIntensity:1.4})
  const carbon=new T.MeshStandardMaterial({color:0x17191d,metalness:.42,roughness:.36})
  const rubber=new T.MeshStandardMaterial({color:0x202026,roughness:.79})
  const rim=new T.MeshStandardMaterial({color:0x4d4f56,metalness:.83,roughness:.27})
  const glow=new T.MeshBasicMaterial({color:0xff1827})
  const add=(g,m,x,y,z)=>{
    g.translate(x,y,z)
    if(!parts.has(m))parts.set(m,[])
    const p=g.index?g.toNonIndexed():g;p.deleteAttribute('uv');parts.get(m).push(p)
  }
  const box=(m,x,y,z,w,h,d,tilt=0)=>add(new T.BoxGeometry(w,h,d).rotateX(tilt),m,x,y,z)
  function tube(m,from,to,r){
    const a=new T.Vector3(...from),b=new T.Vector3(...to),diff=b.clone().sub(a)
    const geo=new T.CylinderGeometry(r,r,diff.length(),10)
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),diff.normalize()))
    add(geo,m,...a.lerp(b,.5).toArray())
  }
  function body(m,x,rings){
    const v=[],idx=[],n=24
    rings.forEach(([z,w,h,y],i)=>{
      for(let j=0;j<n;j++){
        const r=j/n*2*Math.PI
        v.push(x+w*Math.sin(r),y+h*Math.cos(r),z)
        const a=i*n+j,b=i*n+(j+1)%n
        if(i)idx.push(a,b,a-n,b,b-n,a-n)
      }
    })
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.setIndex(idx);geo.computeVertexNormals();add(geo,m,0,0,0)
  }
  box(carbon,0,.115,.39,1.76,.09,2.94)
  body(paint,0,[[-2.72,.05,.04,.2],[-2.59,.12,.095,.24],[-1.47,.22,.155,.44],[-.63,.37,.275,.465],[.22,.39,.24,.48],[.8,.48,.26,.45],[1.83,.19,.19,.31],[2.1,.12,.14,.28]])
  body(paint,0,[[.19,.05,.045,.76],[.36,.2,.28,.82],[.69,.22,.34,.79],[1.6,.12,.2,.6],[1.98,.01,.03,.5]])
  box(paint,0,.91,1.13,.025,.24,1.24,.19)
  add(new T.SphereGeometry(.185,24,16),carbon,0,.764,-.066)
  add(new T.SphereGeometry(.145,24,16),paint,0,.822,-.078)
  tube(carbon,[0,.88,-.59],[0,.57,-.65],.026)
  for(const side of [-1,1]){
    const x=side*.53
    body(paint,x,[[-.61,.19,.09,.53],[-.5,.31,.16,.48],[-.19,.33,.19,.43],[.34,.29,.2,.37],[1.35,.035,.045,.24]])
    tube(carbon,[0,.89,-.58],[side*.31,.86,-.28],.027);tube(carbon,[side*.31,.86,-.28],[side*.32,.69,.25],.03)
    tube(carbon,[x*.6,.59,-.58],[x*1.3,.687,-.62],.015);box(paint,x*1.3,.71,-.61,.19,.074,.094)
    for(const z of [-1.55,1.57]){
      for(const y of [.23,.45])for(const dz of [-.31,.31])tube(carbon,[.15*side,y,z+dz],[.86*side,.34,z],.028)
      const w=z>0?.405:.32
      add(new T.CylinderGeometry(.357,.357,w,48).rotateZ(Math.PI/2),rubber,.85*side,.37,z)
      add(new T.CylinderGeometry(.237,.237,w+.014,40).rotateZ(Math.PI/2),rim,.85*side,.37,z)
      for(const sign of [-1,1])add(new T.TorusGeometry(.292,.009,8,48).rotateY(Math.PI/2),paint,side*.85+sign*(w/2+.002),.37,z)
    }
    box(carbon,.96*side,.205,-2.36,.034,.305,.66,-.12)
    box(paint,.61*side,.78,2.06,.048,.48,.51,.04)
    tube(carbon,[side*.25,.23,1.81],[side*.2,.83,2.11],.038)
  }
  for(let i=0;i<4;i++){
    box(carbon,0,.105+.042*i,-2.6+.117*i,1.92,.037,.177,-.2)
    box(i===3?paint:carbon,0,.71+.096*i,1.97+.088*i,1.22,.06,.166,-.32)
  }
  box(carbon,0,.187,2.035,1.14,.115,.315,-.16)
  for(let n=-3;n<=3;n++)box(carbon,n*.15,.15,2.13,.02,.185,.29)
  box(glow,0,.314,2.18,.105,.128,.038)
  for(const [mat,arr] of parts){car.add(new T.Mesh(mergeGeometries(arr),mat));arr.forEach(g=>g.dispose())}
  const shadow=new T.Mesh(new T.PlaneGeometry(2.24,5.45),new T.ShaderMaterial({transparent:true,depthWrite:false,
    vertexShader:'varying vec2 tc; void main(){tc=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 tc; void main(){vec2 p=abs(tc-.5);gl_FragColor=vec4(.01,.01,.02,(1.-smoothstep(.29,.5,max(p.x,p.y)))*.82);}' }))
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.046;car.add(shadow)
  car.brake=on=>glow.color.setHex(on?0xff2936:0x710511)
  return car
}
