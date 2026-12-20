import * as T from 'three'
import {waterField} from './water.js'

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
