import * as T from 'three'
import {waterField} from './water.js'
import {at,heading,clamp,roadHalf,trackLimit,hill,wrap,runoff} from './track.js'
import {reportDebris} from './race-control.js'

// One shared batch for stones and broken expanded-foam flakes. Fragments
// keep their velocity in world space after the car changes direction.
export function trackFragments(scene,small,dust){
  const size=small?260:560,mesh=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshLambertMaterial(),size)
  const pose=new T.Object3D(),color=new T.Color(),point=new T.Vector3()
  const pool=Array.from({length:size},()=>({t:0})),rnd=Math.random
  const stone=[0xaa8864,0x63594c,0xd1b28d,0x75685a,0x90816d,0xc4aa86]
  let cursor=0,clock=0
  const clusters=new WeakMap()
  mesh.frustumCulled=false;mesh.visible=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(mesh)
  function emit(kind,s,y,forward,cross,up,radius,tint){
    const f=pool[cursor++%size],angle=heading(s),cs=Math.cos(angle),sn=Math.sin(angle)
    const grade=hill[Math.floor(wrap(s))]
    f.x=point.x;f.y=point.y+y;f.z=point.z;f.floor=point.y+radius*.5
    f.dx=cs*forward-sn*cross;f.dz=sn*forward+cs*cross;f.dy=up;f.grade=grade*forward
    f.radius=radius;f.t=(kind==='gravel'?.67:1.36)+.78*rnd();f.kind=kind
    f.color=tint;f.spin=(rnd()-.5)*58;f.angle=rnd()*6.28;f.aspect=1+rnd()*1.25
    f.owner=null
    return f
  }
  function scatter(kind,{s,x,side,speed,travel,direction,height,normal}){
    const foam=kind==='foam',carbon=kind==='carbon'
    const n=Math.min(foam?126:52,foam?25+speed*1.4:5+normal*1.4)*(small?.64:1)
    at(s,x,0,point)
    for(let i=0;i<n;i++){
      const v=speed*direction*(foam?.07+.61*rnd():.25+.68*rnd())
      const radius=foam?.006+.047*rnd()**3:carbon?.023+.089*rnd()**2:.012+.04*rnd()
      const tint=foam?0xfaf9f4:carbon?[0x11151a,0x383b41,0x13151c,0x626572][i%4]:0x1c1c20
      emit(kind,s,foam?.36+rnd()*.94:height,v*Math.cos(travel),v*Math.sin(travel)+side*1.3+(rnd()-.5)*Math.min(20,2+speed*.31),
        (1+Math.min(8,speed*.14)*rnd())*(foam?1:.8),radius,tint)
    }
  }
  // Each wheel samples the actual trap, including the outside pair when the
  // centre is still on tarmac. Spin flings stones back; sideslip ploughs them out.
  function gravel(owner,dt,s,x,yaw,v,broken,wet,slip,travel,weight=1){
    const speed=Math.abs(v)
    if(speed<3||dt<=0||Math.abs(x)<trackLimit-2||!runoff(s))return
    const cs=Math.cos(yaw),sn=Math.sin(yaw),skew=Math.sin(travel-yaw)*v
    const scrub=clamp(Math.abs(skew)/24+slip,0,1)
    let carry=owner.stoneCarry||0
    for(let i=0;i<4;i++){
      const side=i%2?1:-1,z=i<2?1.54:-1.58
      const wx=x+side*.84*cs+z*sn,station=s+z*cs-side*.84*sn
      if((broken&(1<<i))||Math.abs(wx)<trackLimit||!runoff(station))continue
      const rate=Math.min(230,speed*(i<2?1.58:2.2)*(1+.82*scrub))*weight*(small?.57:1)
      carry+=dt*rate
      while(carry>=1){
        carry--
        const r=.008+.028*rnd()**2,light=1-r*17
        const back=-v*(.015+rnd()**2*.27)*light*(1+(i>=2?slip*.65:0))
        const out=side*(.5+rnd()*(1+speed*.056))+skew*.29+(rnd()-.5)*2.4
        const up=.42+light*speed*(.009+.071*rnd()**2)*(1+scrub*.53)
        const start=station-v*Math.min(dt,.045)*Math.cos(travel)*rnd()
        at(start,wx+(rnd()-.5)*.32,0,point)
        const f=emit('gravel',station,.04,cs*back-sn*out,sn*back+cs*out,up,r,stone[cursor%stone.length])
        if(r>=.014){f.owner=owner;f.station=start}
        if(wet<.43&&cursor%7===0){
          const angle=heading(station)+yaw,k=out*.59
          dust?.spawn(point.x,point.y+.09,point.z,-Math.sin(angle)*k,up*.42,Math.cos(angle)*k,
            .56+rnd()*.38,.42+scrub*.42,Math.min(.9,speed/57)*(1-wet/.43))
        }
      }
    }
    owner.stoneCarry=carry
  }
  // Project the actual landing onto the local branch (also at Suzuka's
  // crossover). Require several sizable stones in the same patch of road.
  function landed(f){
    const owner=f.owner
    f.owner=null
    let s=f.station
    for(let i=0;i<2;i++){
      at(s,0,0,point)
      const a=heading(s)
      s=wrap(s+(f.x-point.x)*Math.cos(a)+(f.z-point.z)*Math.sin(a))
    }
    at(s,0,0,point)
    const a=heading(s),x=(f.z-point.z)*Math.cos(a)-(f.x-point.x)*Math.sin(a)
    if(Math.abs(x)>=roadHalf-.1)return
    let batch=clusters.get(owner)
    if(batch&&clock<batch.until)return
    if(!batch||clock-batch.start>.65||Math.abs(batch.s-s)>8||Math.abs(batch.x-x)>2.6){
      batch={s,x,start:clock,count:0};clusters.set(owner,batch)
    }
    if(++batch.count===3){reportDebris(owner,'gravel',s,x);batch.until=clock+1.6}
  }
  function update(c,dt){
    clock+=dt
    if(!c.pit&&(!c.air||c.air.settling))gravel(c,dt,c.s,c.x,c.yaw+(c.condition.rotation||0),c.speed,
      c.condition.broken,c.wet,c.wheelSlip+c.skid,c.yaw-c.slipAngle)
    let n=0
    if(!cursor)return false
    for(const f of pool){
      if(f.t<=0)continue
      const foam=f.kind==='foam',chip=f.kind==='carbon'
      f.t-=dt;f.dy-=dt*9.81;f.x+=dt*f.dx;f.y+=dt*(f.dy+f.grade);f.z+=dt*f.dz
      f.floor+=dt*f.grade;f.angle+=dt*f.spin
      const drag=Math.exp(-dt*(foam?2.1+Math.abs(Math.sin(f.angle)):chip?1.22:.54))
      f.dx*=drag;f.dz*=drag;f.grade*=drag
      if(foam)f.dy*=Math.exp(-dt*1.73)
      if(f.y<f.floor){
        if(f.owner)landed(f)
        f.y=f.floor;f.dy=f.dy<-.75?-f.dy*(foam?.18:chip?.29:.43):0
        f.dx*=.67;f.dz*=.67;f.grade*=.67;f.spin*=.54
      }
      const r=f.radius*clamp(f.t*6,0,1)
      pose.position.set(f.x,f.y,f.z);pose.rotation.set(f.angle,f.angle*.57,f.angle*.39)
      pose.scale.set(r*f.aspect,chip?r*.42:r*.85,chip?r*.064:foam?r*.38:r*.74);pose.updateMatrix()
      mesh.setColorAt(n,color.setHex(f.color));mesh.setMatrixAt(n++,pose.matrix)
    }
    mesh.visible=n>0;mesh.count=n
    if(n){mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true}else cursor=0
    return true
  }
  return {update,scatter,gravel,clear(){cursor=0;mesh.visible=false;for(const f of pool)f.t=0}}
}

// Camera-facing quads keep the edges of a puff visible when its centre has
// left the frame. One instanced draw for the whole wake, including close-ups.
export function makeSmoke(scene,max=88,dust=false){
  const pos=new Float32Array(max*3),size=new Float32Array(max),alpha=new Float32Array(max)
  const phase=new Float32Array(max),evolution=new Float32Array(max)
  const vel=new Float32Array(max*3),age=new Float32Array(max),life=new Float32Array(max),grow=new Float32Array(max),peak=new Float32Array(max)
  let cursor=0
  for(let i=0;i<max;i++){age[i]=1;life[i]=1;pos[i*3+1]=-999}
  const geo=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry(1,1)
  geo.setIndex(quad.index);geo.setAttribute('position',quad.attributes.position);geo.instanceCount=max
  for(const [key,array] of Object.entries({origin:pos,phase,evolution,aSize:size,aAlpha:alpha})){
    geo.setAttribute(key,new T.InstancedBufferAttribute(array,array===pos?3:1).setUsage(T.DynamicDrawUsage))
  }
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uBright:{value:1}},
    vertexShader:`attribute vec3 origin;attribute float aSize,aAlpha,phase,evolution;
      varying float vA,vSeed,t;varying vec2 puff;
      void main(){vec4 mv=modelViewMatrix*vec4(origin,1.);vA=aAlpha*smoothstep(.38,1.16,-mv.z);vSeed=phase;t=evolution;
        puff=position.xy*vec2(1.,-1.);
        float span=min(aSize,max(0.,-mv.z)*1.65/projectionMatrix[1][1]);
        mv.xy+=position.xy*(vA<.002?0.:span);gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`${waterField}
      uniform float uBright;varying float vA,vSeed,t;varying vec2 puff;
      void main(){vec2 uv=puff;float r=length(uv);if(r>.5||vA<.002)discard;
        float theta=sin(vSeed*7.)*(t*2.7+r*3.);
        vec2 p=mat2(cos(theta),sin(theta),-sin(theta),cos(theta))*uv*(3.4+t*1.4)+vSeed;
        vec2 curl=vec2(noise2(p+vec2(t*.64,-t)),noise2(p.yx+3.2+t*.72))-.5;
        float billow=noise2(p+curl*1.33)*.57+noise2(p*2.23+curl+t)*.29+noise2(p*5.1+curl*.72)*.14;
        float volume=1.-smoothstep(.08,.52,r+.23*(.49-billow));
        float a=volume*(.29+billow*.82)*(1.-smoothstep(.33,.495,r));
        vec3 tint=${dust?'vec3(.72,.56,.36)':'mix(vec3(.71,.74,.79),vec3(1.,.995,.96),clamp(.78*billow+.35-uv.y*.68,0.,1.))'};
        gl_FragColor=vec4(tint*uBright,a*vA);}`})
  const points=new T.Mesh(geo,mat)
  points.frustumCulled=false;points.renderOrder=8;points.visible=false;scene.add(points)
  function spawn(x,y,z,vx,vy,vz,lifeSec,startSize,density){
    const i=cursor;cursor=(cursor+1)%max
    pos[i*3]=x;pos[i*3+1]=y;pos[i*3+2]=z
    vel[i*3]=vx;vel[i*3+1]=vy;vel[i*3+2]=vz
    phase[i]=Math.random()*120;age[i]=evolution[i]=0;life[i]=lifeSec;size[i]=startSize
    grow[i]=(dust?1.1:1.54)+Math.random()*.98;peak[i]=density*(.51+Math.random()*.26)
    alpha[i]=peak[i]*.72;points.visible=true
  }
  function update(dt,bright=1){
    if(!points.visible)return
    mat.uniforms.uBright.value=bright
    let any=false
    if(dt>0){
      const damp=Math.exp(-(dust?1.15:2.14)*dt)
      for(let i=0;i<max;i++){
        if(age[i]>=life[i]){alpha[i]=0;continue}
        age[i]+=dt;const t=evolution[i]=age[i]/life[i]
        if(t>=1){age[i]=life[i];alpha[i]=0;continue}
        any=true
        const curl=dt*Math.sin(phase[i]+t*7.6)*(dust?.23:1.56)
        vel[i*3]=vel[i*3]*damp+curl;vel[i*3+2]=vel[i*3+2]*damp-curl*.76
        vel[i*3+1]=vel[i*3+1]*damp+(dust?.42:1.13)*dt
        pos[i*3]+=vel[i*3]*dt;pos[i*3+1]+=vel[i*3+1]*dt;pos[i*3+2]+=vel[i*3+2]*dt
        size[i]+=grow[i]*dt*(1.38-.81*t)
        alpha[i]=peak[i]*Math.min(1,.74+t*6)*Math.pow(1-t,1.56)
      }
      geo.attributes.origin.needsUpdate=true
      geo.attributes.phase.needsUpdate=true
      geo.attributes.evolution.needsUpdate=true
      geo.attributes.aSize.needsUpdate=true
      geo.attributes.aAlpha.needsUpdate=true
    }
    if(!any)for(let i=0;i<max;i++)if(age[i]<life[i]){any=true;break}
    points.visible=any
  }
  return {spawn,update,clear(){age.set(life);alpha.fill(0);points.visible=false},get active(){return points.visible}}
}

// One dynamic line buffer for a contact burst, shared across restarts.
export function makeSparks(scene){
  const count=48,points=new Float32Array(count*6),speed=new Float32Array(count*3)
  const geometry=new T.BufferGeometry()
  const attr=new T.BufferAttribute(points,3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',attr)
  const mat=new T.LineBasicMaterial({color:0xffb441,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
  const lines=new T.LineSegments(geometry,mat)
  lines.frustumCulled=false;lines.visible=false;scene.add(lines)
  let age=1
  return function update(dt,p,side,front,car){
    if(car.spark){
      age=0
      const edge=car.strikeSide??Math.sign(car.x)
      geometry.setDrawRange(0,2*Math.ceil(count*car.spark))
      for(let i=0;i<count;i++){
        const along=(car.strikeAlong??0)*2.08+Math.random()*.52-.26,drift=Math.random()*7,forward=car.speed*Math.random()*.44
        points[i*6]=p.x+side.x*edge+front.x*along
        points[i*6+1]=p.y+.24
        points[i*6+2]=p.z+side.z*edge+front.z*along
        speed[i*3]=front.x*forward-side.x*edge*drift
        speed[i*3+1]=Math.random()*4
        speed[i*3+2]=front.z*forward-side.z*edge*drift
      }
      car.spark=0
    }
    age+=dt
    lines.visible=age<.32
    if(!lines.visible)return
    mat.opacity=1-age/.32
    for(let i=0;i<count;i++){
      speed[i*3+1]-=dt*12
      for(let j=0;j<3;j++){
        const k=i*6+j,v=speed[i*3+j]
        points[k]+=dt*v;points[k+3]=points[k]-.012*v
      }
    }
    attr.needsUpdate=true
  }
}
