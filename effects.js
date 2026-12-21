import * as T from 'three'
import {waterField} from './water.js'
import {at,heading,clamp,trackLimit} from './track.js'

// One shared batch for stones and broken expanded-foam flakes. Fragments
// keep their velocity in world space after the car changes direction.
export function trackFragments(scene,small){
  const size=small?168:348,mesh=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshLambertMaterial(),size)
  const pose=new T.Object3D(),color=new T.Color(),point=new T.Vector3()
  const pool=Array.from({length:size},()=>({t:0})),rnd=Math.random
  let cursor=0,carry=0
  mesh.frustumCulled=false;mesh.visible=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(mesh)
  function launch(origin,angle,speed,side,foam){
    const f=pool[cursor++%size],cs=Math.cos(angle),sn=Math.sin(angle)
    const forward=foam?speed*(.18+.42*rnd()):-speed*(.04+.23*rnd()),cross=side*(.6+rnd()*4)+(rnd()-.5)*3
    f.x=origin.x;f.y=origin.y+(foam?rnd()*.64:.05);f.z=origin.z;f.floor=origin.y+.018
    f.dx=cs*forward-sn*cross;f.dz=sn*forward+cs*cross;f.dy=foam?1+6*rnd():.7+speed*(.013+.062*rnd())
    f.radius=(foam?.023:.012)*(1+1.8*rnd());f.t=foam?1.45:.45+.43*rnd();f.foam=foam
    f.color=foam?0xf7f6ed:[0xaa8864,0x63594c,0xd1b28d,0x75685a][cursor%4]
  }
  function update(c,dt){
    if(c.foam){
      const {s,x,side,speed}=c.foam;c.foam=null
      at(s,x,0,point)
      for(let i=0;i<Math.min(44,5+speed*.5);i++)launch(point,heading(s),speed,side,true)
    }
    const speed=Math.abs(c.speed)
    if(c.gravel&&!c.air&&speed>5){
      carry+=dt*Math.min(720,speed*7)*(small?.55:1)
      const angle=heading(c.s)+c.yaw
      while(carry>=1){
        carry--
        const wheel=Math.floor(rnd()*4),side=wheel%2?1:-1
        if(c.condition.broken&(1<<wheel)||Math.abs(c.x+side*.83)<trackLimit)continue
        at(c.s+(wheel<2?1.55:-1.58),c.x+side*.85,0,point)
        launch(point,angle,speed,side,false)
      }
    }
    let n=0
    if(!cursor)return false
    for(const f of pool){
      if(f.t<=0)continue
      f.t-=dt;f.dy-=dt*9.81;f.x+=dt*f.dx;f.y+=dt*f.dy;f.z+=dt*f.dz
      const drag=Math.exp(-dt*(f.foam?2.2:.56));f.dx*=drag;f.dz*=drag
      if(f.y<f.floor){f.y=f.floor;f.dy*=-.32;f.dx*=.54;f.dz*=.54}
      const r=f.radius*clamp(f.t*6,0,1)
      pose.position.set(f.x,f.y,f.z);pose.rotation.set(19*f.t,13*f.t,8*f.t)
      pose.scale.set(r*1.3,r*.73,f.foam?r*.31:r);pose.updateMatrix()
      mesh.setColorAt(n,color.setHex(f.color));mesh.setMatrixAt(n++,pose.matrix)
    }
    mesh.visible=n>0;mesh.count=n
    if(n){mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true}else cursor=0
    return true
  }
  return {update,clear(){cursor=carry=0;mesh.visible=false;for(const f of pool)f.t=0}}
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
