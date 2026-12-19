import * as T from 'three'
import {at,clamp,pitBox,ease} from './track.js'

const ramp=(t,a,b)=>ease((t-a)/(b-a))
const teal=0x00ded3,ink=0x0c1822,navy=0x183245,white=0xeafaff,glove=0x10141b,amber=0xffb639,metal=0x97a9bd

// An individual pit stall is drawn in the same local coordinates as the car.
export function makeStall(scene){
  const g=new T.Group(),yellow=new T.MeshBasicMaterial({color:0xffd939})
  const bar=(x,z,w,d)=>{
    const m=new T.Mesh(new T.BoxGeometry(w,.012,d),yellow)
    m.position.set(x,0,z);g.add(m)
  }
  for(const k of [-1,1]){
    bar(k*2.39,0,.15,8);bar(0,k*3.93,4.9,.14)
    bar(k*1.42,-1.54,.69,.12);bar(k*1.42,1.58,.69,.12)
    const chevron=new T.Mesh(new T.BoxGeometry(.14,.012,1.04),yellow)
    chevron.position.set(.37*k,0,3.14);chevron.rotation.y=-k*.84;g.add(chevron)
  }
  const pad=new T.Mesh(new T.PlaneGeometry(4.9,8),new T.MeshBasicMaterial({color:0x483d1e,transparent:true,opacity:.61,depthWrite:false}))
  pad.rotation.x=-Math.PI/2;pad.position.y=-.008;g.add(pad);scene.add(g)
  function set(s){
    const x=(pitBox.left+pitBox.right)/2
    g.position.copy(at(s,x,.054))
    g.lookAt(at(s-2,x,.054))
  }
  return {set,group:g}
}

// Six articulated crew, the jacks, air guns and suit details share three
// instance buffers. All phases are fractions of the actual service duration.
export function makeCrew(scene,parts){
  const group=new T.Group(),temp=new T.Object3D(),color=new T.Color()
  const material=new T.MeshStandardMaterial({roughness:.5,metalness:.15})
  const batch=(geo,n,mat=material)=>{
    const m=new T.InstancedMesh(geo,mat,n)
    m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);group.add(m);return m
  }
  const spheres=batch(new T.SphereGeometry(1,14,10),250),boxes=batch(new T.BoxGeometry(),160)
  const bars=batch(new T.CylinderGeometry(1,1,1,10),180)
  const shadows=batch(new T.CircleGeometry(1,16),16,new T.MeshBasicMaterial({transparent:true,opacity:.38,depthWrite:false}))
  const sets=[spheres,boxes,bars,shadows]
  const extras=parts.slice(0,4).map(part=>{const m=part.clone(true);group.add(m);return m})
  const up=new T.Vector3(0,1,0),delta=new T.Vector3()
  group.visible=false;scene.add(group)
  function write(m,tint){
    temp.updateMatrix();m.setMatrixAt(m.count,temp.matrix);m.setColorAt(m.count++,color.setHex(tint))
  }
  function draw(car,t,base,reduced){
    const lift=.138*ramp(t,.21,.31)*(1-ramp(t,.72,.8))
    const out=ramp(t,.31,.48)*(1-ramp(t,.56,.71))
    car.lift=lift;car.install=t;car.wheelOut=out*.54
    group.visible=true;group.position.copy(base.position);group.quaternion.copy(base.quaternion)
    for(const m of sets)m.count=0
    for(let i=0;i<6;i++){
      const jack=i>=4,sign=i%2?1:-1,front=i<2||i===4
      const phase=t-(i%3)*.007,arrival=reduced?1:ramp(phase,0,.24)*(1-ramp(phase,.76,.985))
      const work=ramp(phase,.14,.3)*(1-ramp(phase,.73,.88))
      // The far-side pair runs around the ends of the car, not through it.
      const far=!jack&&sign<0,turn=far?ramp(arrival,.63,1):arrival
      const angle=(jack?(front?0:Math.PI):-sign*Math.PI/2)*turn-Math.PI/2*(1-turn)
      const sn=Math.sin(angle),cs=Math.cos(angle)
      const stance=.65*(1-work),dist=jack?(front?3.38:3.1)+stance:1.87+.25*stance+out*.26
      const start=Math.max(3.3,pitBox.right-car.x+1.5),travel=far?ramp(arrival,0,.7):arrival
      const x=(start+(jack?.6:0))*(1-travel)+(jack?.52:sign*dist)*travel
      const z=(front?-1:1)*(jack?dist:far?4.15*(1-turn)+(front?1.54:1.58)*turn:front?1.54:1.58)
      function point(a,b,c){return temp.position.set(x+a*cs+c*sn,b,z-a*sn+c*cs)}
      function shape(m,tint,a,b,c,w,h,d,tilt=0){
        point(a,b,c);temp.rotation.set(tilt,angle,0,'YXZ');temp.scale.set(w,h,d);write(m,tint)
      }
      function link(tint,a,b,c,u,v,w,r){
        point((a+u)*.5,(b+v)*.5,(c+w)*.5)
        delta.set((u-a)*cs+(w-c)*sn,v-b,-(u-a)*sn+(w-c)*cs)
        temp.scale.set(r,delta.length(),r);temp.quaternion.setFromUnitVectors(up,delta.normalize());write(bars,tint)
      }
      const ball=(...args)=>shape(spheres,...args),box=(...args)=>shape(boxes,...args)
      const step=reduced?0:Math.sin(phase*66)*(1-work)*.17
      const hip=.81-(jack?.21:.36)*work,lean=(jack?.19:.33)*work
      const shoulder=hip+.426-lean*.34,reach=jack?.36+.17*work:.37+(dist-1.45-.54*out)*work
      const gunY=jack?.87-lift*2:.37+lift+.31*(1-work)+(reduced?0:.012*Math.sin(t*172)*work)
      shape(shadows,0x05090e,0,.025,.03,.47,.64,1,-Math.PI/2)
      for(const k of [-1,1]){
        const knee=k<0?.18:.37,kh=hip*.57+k*.075,foot=k*step+(k<0?-.29:.13)
        link(navy,k*.125,hip,0,k*.2,kh,knee,.106)
        ball(ink,k*.2,kh,knee,.109,.118,.107)
        link(ink,k*.2,kh,knee,k*.19,.12,foot,.085)
        box(glove,k*.19,.082,foot+.05,.177,.146,.29)
        box(teal,k*.19,.067,foot+.195,.178,.047,.016)
      }
      ball(ink,0,hip,.015,.215,.162,.16)
      ball(navy,0,(hip+shoulder)*.5,lean*.53,.237,.326,.164,lean*1.9)
      box(ink,0,hip+.05,.035,.45,.078,.292,lean)
      box(teal,0,shoulder-.072,lean-.136,.38,.095,.027,lean*1.8)
      for(let n=-1;n<=1;n++)box(white,n*.058,shoulder-.081,lean-.156,.033,.06,.018,lean*1.8)
      for(const k of [-1,1]){
        const elbow=.245+lean*.66,ey=shoulder-.25,hand=jack?k*.145:k*.049
        ball(teal,k*.225,shoulder,lean,.109,.11,.111)
        link(navy,k*.224,shoulder,lean,k*.292,ey,elbow,.085)
        link(white,k*.232,shoulder-.05,lean+.03,k*.248,shoulder-.093,lean+.062,.09)
        link(ink,k*.292,ey,elbow,hand,gunY,reach,.072)
        ball(glove,hand,gunY,reach,.074,.081,.092)
        ball(teal,hand,gunY+.043,reach,.057,.037,.064)
      }
      const head=shoulder+.187,face=lean+.115
      ball(ink,0,head-.14,face-.073,.155,.114,.149)
      ball(jack?amber:white,0,head,face,.167,.187,.183,.27)
      ball(ink,0,head-.022,face+.071,.172,.12,.15,.38)
      ball(0x125468,0,head-.012,face+.095,.163,.085,.133,.41)
      ball(0x8fe9fa,0,head+.003,face+.135,.141,.023,.092,.39)
      ball(teal,0,head+.142,face-.02,.064,.049,.145,.27)
      for(const k of [-1,1])ball(ink,k*.162,head,face,.022,.058,.056)
      if(jack){
        const axle=.77+.23*work
        box(ink,0,.11,axle,.42,.105,.75)
        box(amber,0,.14+lift,axle+.3,.37,.09,.22)
        link(metal,0,.14,axle,0,gunY,reach,.034)
        link(ink,-.22,gunY,reach,.22,gunY,reach,.036)
        for(const k of [-1,1])ball(glove,k*.23,.098,axle,.06,.09,.09)
      }else{
        box(amber,0,gunY+.01,reach,.129,.148,.218)
        link(metal,0,gunY,reach+.08,0,gunY,reach+.156,.046)
        box(glove,0,gunY-.098,reach-.031,.066,.134,.07,.27)
        const spare=extras[i],old=t>.55
        spare.visible=!(old&&(car.condition.broken&(1<<i)))
        const slide=old?ramp(t,.55,.91):1-ramp(t,.22,.55)
        // The spare arrives at the loose hub exactly as the removed tyre
        // takes its place on the floor. Keep both at the same contact height.
        const offset=.74+slide*.62
        spare.position.set(x*(1-turn)+sign*(1.38+.21*slide)*turn,.365+lift*(1-slide),z+(old?1:-1)*(front?1:-1)*offset)
        spare.rotation.set((front?1:-1)*(old?1:-1)*offset/.364,0,sign*.08)
      }
    }
    for(const m of sets){m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true}
  }
  return {draw,hide(){group.visible=false}}
}
