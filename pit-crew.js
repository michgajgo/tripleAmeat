import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {at,pitBox,pitCentre,targetHalf,ease} from './track.js'
import {paintedTexture,wordmark,type} from './apx-livery.js'
import {teams} from './teams.js'
import {reskin} from './team-paint.js'

const ramp=(t,a,b)=>ease((t-a)/(b-a))
const ink=0x17171b,pad=0x202027,glove=0x101114,amber=0xf3b352,metal=0x999ba2

export function serviceStage(t){
  return t<.14?'정비팀 진입':t<.24?'차체 들어 올리기':t<.41?'휠 분리':t<.69?'새 타이어 장착':t<.79?'휠 고정':t<.87?'차체 내리기':'출발 준비'
}

// An individual pit stall is drawn in the same local coordinates as the car.
export function makeStall(scene){
  // Project the paint onto the same two-metre road segments as the apron,
  // including on sloped or curved grid slots. A single batched overlay.
  const points=[],colors=[],indices=[]
  function stripe(l,r,back,front,ink){
    const base=points.length,color=new T.Color(ink)
    for(const pair of [[l,back],[r,back],[r,front],[l,front]]){
      points.push(pair);colors.push(color.r,color.g,color.b)
    }
    indices.push(base,base+1,base+2,base,base+2,base+3)
  }
  const gold=0xffd337,white=0xfff9d2,w=(pitBox.right-pitBox.left)/2,h=targetHalf
  for(const sign of [-1,1]){
    for(let j=-4;j<4;j++)stripe(sign*(w-.14),sign*w,j,j+1,gold)
    stripe(-w+.14,w-.14,sign*3.86,4*sign,gold)
    for(const axle of [-1.58,1.54])stripe(sign*1.06,sign*1.82,axle-.06,axle+.06,gold)
    stripe(sign*h,sign*(h+.105),-h,h,white)
    stripe(-h-.105,h+.105,sign*h,sign*(h+.105),white)
    stripe(-.065,.065,sign*.13,sign*.52,white)
    for(let i=0;i<3;i++)stripe(-.11,.11,sign*(1.3+.89*i),sign*(1.77+.89*i),gold)
  }
  stripe(-.52,.52,-.065,.065,white)
  for(let i=-3;i<=3;i++)stripe(i*.63-.19,i*.63+.19,-3.47,-3.29,gold)
  const geo=new T.BufferGeometry(),position=new T.Float32BufferAttribute(new Float32Array(points.length*3),3)
  geo.setAttribute('position',position);geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices)
  const paint=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,toneMapped:false}))
  const pad=new T.Mesh(new T.PlaneGeometry(w*2,8,1,8),new T.MeshBasicMaterial({color:0x6c5417,transparent:true,opacity:.52,depthWrite:false,side:T.DoubleSide}))
  const g=new T.Group();g.add(paint,pad);scene.add(g)
  function set(s){
    function project(object,coords,y){
      const attr=object.geometry.attributes.position
      coords.forEach(([x,z],i)=>{
        const pt=at(s+z,pitCentre+x,y)
        attr.setXYZ(i,pt.x,pt.y,pt.z)
      })
      attr.needsUpdate=true;object.geometry.computeBoundingSphere()
    }
    project(paint,points,.052)
    project(pad,Array.from({length:18},(_,i)=>[i%2?w:-w,4-(i>>1)]),.037)
  }
  return {set,group:g}
}

function overalls(id){
  const t=teams[id],classic=id==='apex'
  return paintedTexture(1024,512,g=>{
    g.fillStyle=classic?'#26262c':id==='ferrari'?'#d61629':id==='mclaren'?'#f86e00':'#182948';g.fillRect(0,0,1024,512)
    for(const x of [256,768]){
      g.save();g.translate(x,0)
      for(const s of [-1,1]){
        g.save();g.scale(s,1)
        g.fillStyle='#111117';g.fill(new Path2D('M101 0L164 175L103 391L126 512H256V0Z'))
        g.fillStyle=classic?'#be8b4e':t.stripe;g.fill(new Path2D('M93 0L175 162L113 380L152 174L77 0Z'))
        g.fillStyle=classic?'#d8b27e':'#fafcff';g.fillRect(173,190,3,114);g.restore()
      }
      if(x===256){g.fillStyle='#111116';g.fillRect(-3,0,6,512)}
      if(classic)wordmark(g,0,157,240,49)
      else type(g,t.title,0,151,257,43)
      g.translate(x===256?62:0,232);g.scale(x===256?.52:1,1)
      type(g,String(t.number),0,65,t.number===44?182:103,132,classic?'#edbf78':'#ffffff')
      g.restore()
    }
    g.fillStyle='#131316';g.fillRect(0,412,1024,58);g.fillStyle=classic?'#b98e54':t.stripe;g.fillRect(0,404,1024,6)
  })
}

// Four wheel-gun operators and two jack operators, with a pair of tyre
// carriers per corner. Articulation, tools and clothes share instance buffers.
export function makeCrew(scene,parts,spares,initial='apex'){
  const uniform=new T.MeshStandardMaterial({map:overalls(initial),roughness:.81})
  let active=initial,suit,trim,helmet
  function setTeam(id){
    if(active!==id)reskin(uniform.map,overalls(id))
    active=id
    suit=teams[id].suit
    trim=id==='redbull'?0xff233d:teams[id].trim
    helmet=id==='ferrari'?teams[id].paint:trim
  }
  setTeam(initial)
  const group=new T.Group(),temp=new T.Object3D(),color=new T.Color()
  const material=new T.MeshStandardMaterial({roughness:.69,metalness:.06})
  const polished=new T.MeshStandardMaterial({roughness:.23,metalness:.58})
  const batch=(geo,n,mat=material)=>{
    const m=new T.InstancedMesh(geo,mat,n)
    m.castShadow=m.receiveShadow=!mat.transparent
    m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);group.add(m);return m
  }
  const spheres=batch(new T.SphereGeometry(1,12,8),300),boxes=batch(new RoundedBoxGeometry(1,1,1,1,.14),128)
  const bars=batch(new T.CylinderGeometry(1,1,1,10),260),lenses=batch(new T.SphereGeometry(1,20,12),60,polished)
  const profile=[[.74,-.5],[.87,-.38],[.83,-.18],[.94,.1],[1,.28],[.92,.43],[.52,.5]]
  const jackets=batch(new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),24,-Math.PI/2),14,uniform)
  const shadows=batch(new T.CircleGeometry(1,18),32,new T.MeshBasicMaterial({transparent:true,opacity:.44,depthWrite:false}))
  const sets=[spheres,boxes,bars,lenses,jackets,shadows]
  // Separate the outgoing compound and the booked set in the carriers' hands.
  const tyres=Array.from({length:8},(_,i)=>{
    const wheel=i<4?parts[i].clone(true):spares.wheel(parts[i%4]);wheel.name=(i<4?'used':'new')+i%4
    wheel.traverse(o=>{if(o.isMesh&&!o.material.transparent)o.receiveShadow=o.castShadow=true})
    group.add(wheel);return wheel
  })
  const up=new T.Vector3(0,1,0),delta=new T.Vector3(),arm=new T.Vector3(),pole=new T.Vector3()
  group.visible=false;scene.add(group)
  let x,z,angle,sn,cs
  function station(px,pz,yaw){x=px;z=pz;angle=yaw;sn=Math.sin(yaw);cs=Math.cos(yaw)}
  function write(m,tint){
    temp.updateMatrix();m.setMatrixAt(m.count,temp.matrix);m.setColorAt(m.count++,color.setHex(tint))
  }
  function point(a,b,c){temp.position.set(x+a*cs+c*sn,b,z-a*sn+c*cs)}
  function shape(m,tint,a,b,c,w,h,d,tilt=0){
    point(a,b,c);temp.rotation.set(tilt,angle,0,'YXZ');temp.scale.set(w,h,d);write(m,tint)
  }
  function ball(tint,a,b,c,w,h,d,tilt){shape(spheres,tint,a,b,c,w,h,d,tilt)}
  function box(tint,a,b,c,w,h,d,tilt){shape(boxes,tint,a,b,c,w,h,d,tilt)}
  function link(tint,a,b,c,u,v,w,r){
    point((a+u)*.5,(b+v)*.5,(c+w)*.5)
    delta.set((u-a)*cs+(w-c)*sn,v-b,-(u-a)*sn+(w-c)*cs)
    temp.scale.set(r,delta.length(),r);temp.quaternion.setFromUnitVectors(up,delta.normalize());write(bars,tint)
  }
  function contact(a,c,w,d){shape(shadows,0x040409,a,.033,c,w,d,1,-Math.PI/2)}

  // IK with an outside elbow pole: each wrist stays on its moving tyre,
  // pneumatic handle or jack bar, including during the hand-off.
  function reach(k,sy,lean,hx,hy,hz){
    const sx=k*.202
    arm.set(hx-sx,hy-sy,hz-lean)
    const bend=Math.sqrt(Math.max(.003,.098-arm.lengthSq()*.25))
    arm.normalize();pole.set(k*.49,-.85,-.68);pole.addScaledVector(arm,-arm.dot(pole)).setLength(bend)
    const ex=(sx+hx)*.5+pole.x,ey=(sy+hy)*.5+pole.y,ez=(lean+hz)*.5+pole.z
    ball(suit,sx,sy,lean,.091,.1,.1)
    link(suit,sx,sy,lean,ex,ey,ez,.084)
    link(trim,sx+(ex-sx)*.11,sy+(ey-sy)*.11,lean+(ez-lean)*.11,sx+(ex-sx)*.25,sy+(ey-sy)*.25,lean+(ez-lean)*.25,.088)
    ball(pad,ex,ey,ez,.086,.085,.083);link(pad,ex,ey,ez,hx,hy,hz,.063)
    link(trim,ex*.39+hx*.61,ey*.39+hy*.61,ez*.39+hz*.61,ex*.32+hx*.68,ey*.32+hy*.68,ez*.32+hz*.68,.065)
    ball(glove,hx,hy,hz,.057,.071,.078,-.24)
    ball(ink,hx-k*.043,hy+.022,hz+.016,.027,.032,.056)
  }
  function mechanic(job,work,step,y,reachZ,signal=0){
    const jack=job==='jack',carrier=job==='carrier'
    const hip=.86-(jack?.24:carrier?.31:.43)*work+Math.abs(step)*.19
    const lean=.035+(jack?.17:carrier?.30:.257)*work,sy=hip+.437-lean*.41
    contact(0,.03,.405,.55)
    for(const k of [-1,1]){
      const knee=.13+(k<0?.06:.226)*work+k*step*.38,kh=hip*.54+k*.145*work
      const foot=k*step+(k<0?-.303:.104)*work,heel=.097+Math.max(0,step*k)*.42
      link(suit,k*.113,hip,0,k*.178,kh,knee,.099)
      ball(ink,k*.178,kh,knee,.106,.111,.107)
      link(pad,k*.178,kh,knee,k*.175,heel,foot,.079)
      box(glove,k*.175,heel,foot+.055,.159,.139,.285)
      box(ink,k*.175,heel-.06,foot+.055,.166,.046,.3)
      box(trim,k*.175,heel+.012,foot+.19,.136,.022,.02)
      const wave=k===1?signal:0
      const handX=jack?k*.17:carrier?k*.166:k*.046+wave*.235
      const handY=jack?y:carrier?y+.125+k*.131:y-.056+k*.052+wave*.57
      reach(k,sy,lean,handX,handY,reachZ+(carrier?0:k*.061)-wave*.19)
    }
    ball(ink,0,hip,.014,.19,.149,.149)
    const tilt=Math.atan2(lean,sy-hip)
    shape(jackets,0xffffff,0,(sy+hip)*.5,lean*.5,.226,Math.hypot(sy-hip,lean)+.15,.149,tilt)
    const head=sy+.204-.045*work,face=lean+.054+.061*work,nod=.08+work*.31-signal*.25
    ball(glove,0,head-.131,face-.059,.114,.135,.119)
    shape(lenses,jack?helmet:ink,0,head,face,.146,.166,.166,nod)
    shape(lenses,jack?ink:helmet,0,head+.038,face+.013,.148,.124,.169,nod)
    shape(lenses,0x202833,0,head-.014,face+.056,.149,.083,.139,nod)
    shape(lenses,0x7f8e9a,0,head+.008,face+.083,.124,.012,.11,nod)
    ball(pad,0,head-.086,face+.056,.127,.061,.131,nod)
    for(const k of [-1,1]){
      ball(ink,k*.146,head-.013,face,.024,.063,.063)
      ball(metal,k*.168,head-.013,face,.009,.024,.024)
    }
  }
  function draw(car,t,base,reduced){
    spares.fit(car.pendingTyre??car.tyre)
    const lift=.123*ramp(t,.142,.237)*(1-ramp(t,.785,.86))
    const remove=ramp(t,.286,.406),insert=1-ramp(t,.594,.688)
    const arrival=reduced?1:ramp(t,0,.189)*(1-ramp(t,.842,1))
    const work=ramp(t,.073,.213)*(1-ramp(t,.79,.928))
    const pace=reduced?0:Math.sin(t*83)*(1-work)*.19
    const garage=Math.max(3.1,pitBox.right-car.x+1.25)
    car.lift=lift;car.install=t;car.wheelOut=.554*remove*insert
    group.visible=true;group.position.copy(base.position);group.quaternion.copy(base.quaternion)
    for(const m of sets)m.count=0
    // The jack handle pivots down with lift, then swings out of the way
    // only once the tyres take the load again.
    for(const end of [-1,1]){
      const parked=1-ramp(arrival,0,1),dist=(end<0?3.586:3.17)+parked*.35
      station(parked*garage,end*dist,(end<0?0:Math.PI)+end*parked*1.25)
      const bar=.43+lift*1.39,y=.976-lift*2.17
      mechanic('jack',work,pace*end,y,bar)
      box(ink,0,.089,.843,.288,.063,.514)
      box(trim,0,.079+lift,1.037,.32,.042,.162)
      for(const k of [-1,1]){
        link(metal,k*.096,.071,.72,k*.096,.075+lift,1.041,.024)
        link(ink,k*.13,.089,.806,k*.212,.089,.806,.083)
        link(metal,k*.212,.089,.806,k*.226,.089,.806,.044)
      }
      link(trim,0,.096,.805,0,y,bar,.031);link(ink,-.247,y,bar,.247,y,bar,.028)
    }
    for(let i=0;i<4;i++){
      const sign=i%2?1:-1,front=i<2,end=front?-1:1,axle=front?-1.54:1.58,hub=front?.839:.789
      const broken=car.condition.broken&(1<<i),flat=car.condition.flat&(1<<i)
      const phase=t-.004*i,retract=ramp(phase,.265,.336)*(1-ramp(phase,.637,.7))
      const ready=ramp(phase,.743,.813)*(1-ramp(phase,.855,.942))
      const engage=work*(1-retract)*(1-ready)
      // The far-side gunner rounds the nose or tail, never the cockpit.
      const across=sign<0?ramp(arrival,0,.69):arrival,turn=sign<0?ramp(arrival,.61,1):arrival
      const distance=1.856+.42*retract+.17*ready
      station((garage+.65)*(1-across)+sign*distance*across,end*4.32*(1-turn)+axle*turn,-Math.PI/2*(1-turn+sign*turn))
      const burst=!reduced&&((phase>.204&&phase<.277)||(phase>.687&&phase<.766))
      const gunY=.365+lift+.31*(1-work)+(burst?.009*Math.sin(phase*248):0)
      const gunZ=.439+.196*engage
      mechanic('gun',work,pace*sign,gunY,gunZ,ready)
      box(trim,0,gunY,gunZ,.136,.123,.205)
      link(ink,0,gunY,gunZ-.117,0,gunY,gunZ-.07,.056)
      link(metal,0,gunY,gunZ+.088,0,gunY,gunZ+.207,.04)
      link(burst?amber:ink,0,gunY,gunZ+.161,0,gunY,gunZ+.205,.049)
      box(glove,0,gunY-.09,gunZ-.043,.058,.137,.07,.24)
      link(ink,0,gunY-.137,gunZ-.05,.129,.065,gunZ-.141,.014)
      link(ink,.129,.065,gunZ-.141,.353,.035,.127,.014)
      link(ink,.353,.035,.127,.317,.034,-.501,.014)
      station(0,axle,-sign*Math.PI/2)
      link(pad,0,.365+lift,-.567,0,.365+lift,-.686,.147)
      link(metal,0,.365+lift,-.677,0,.365+lift,-hub,.057)
      for(let j=0;j<2;j++){
        const used=j===0,tyre=tyres[i+4*j],offset=used?remove:insert
        const clear=used?ramp(phase,.368,.549):1-ramp(phase,.444,.609)
        const along=used?end:-end
        const move=(1-arrival)*(sign>0?Math.max(1,garage-1.5):.52)
        const px=hub+.554*offset+.14*clear+move*clear
        const dz=along*(used?.95:.777)*clear
        // The outside carriers go around the ends with the gunner. Only
        // the tyre in their hands follows them back towards the garage.
        const away=sign<0?1-ramp(arrival,0,.62):0,round=sign<0?1-ramp(arrival,.61,1):0
        const detour=(end*(used?4.64:3.88)-axle-dz)*round
        const tx=sign*px+(garage+.38+px)*away*clear,tz=axle+dz+detour*clear
        const radius=used&&flat?.282:.365
        const height=lift+(.365-radius)*ramp(lift,0,.09)
        const y=radius+height*(1-clear)+.046*clear*work+.048*Math.sin(clear*Math.PI)
        tyre.visible=!(used&&broken);tyre.position.set(tx,y,tz)
        tyre.rotation.set((front?car.frontSpin:car.spin)+dz/.364,0,sign*.076*clear,'YXZ')
        tyre.scale.set(1,radius/.365,radius/.365)
        station(tx,tz,0)
        if(tyre.visible)contact(0,0,.31,.446)
        const hold=used?1-ramp(phase,.57,.79):ramp(phase,.29,.47)
        const active=work*(.76+.24*hold),apart=.42+.056*(1-active)
        const mx=Math.max(1.39,px+.359)+(move+.254*work*(1-hold))*(1-clear)
        const sx=sign*mx+(garage+.38+px)*away,mz=axle+dz+detour+along*(apart+.082*(1-clear))
        station(sx,mz,Math.atan2(tx-sx,tz-mz))
        const grip=tyre.visible?Math.min(.56,Math.hypot(sx-tx,mz-tz)-.203):.33
        mechanic('carrier',active,pace*along,y+.39*(1-work),grip)
      }
    }
    for(const m of sets){m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true}
  }
  return {group,draw,setTeam,hide(){group.visible=false}}
}
