import * as T from 'three'
import {waterField} from './water.js'

// Pooled point-sprite smoke for hard braking and tyre lock-ups. One draw call.
export function makeSmoke(scene,max=88,dust=false){
  const pos=new Float32Array(max*3),size=new Float32Array(max),alpha=new Float32Array(max)
  const phase=new Float32Array(max)
  const vel=new Float32Array(max*3),age=new Float32Array(max),life=new Float32Array(max),grow=new Float32Array(max),peak=new Float32Array(max)
  let cursor=0
  for(let i=0;i<max;i++){age[i]=1;life[i]=1;pos[i*3+1]=-999}
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage))
  geo.setAttribute('phase',new T.BufferAttribute(phase,1).setUsage(T.DynamicDrawUsage))
  geo.setAttribute('aSize',new T.BufferAttribute(size,1).setUsage(T.DynamicDrawUsage))
  geo.setAttribute('aAlpha',new T.BufferAttribute(alpha,1).setUsage(T.DynamicDrawUsage))
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uHeight:{value:720},uBright:{value:1}},
    vertexShader:`attribute float aSize,aAlpha,phase;uniform float uHeight;varying float vA,vSeed;
      void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vA=aAlpha*smoothstep(.25,1.14,-mv.z);vSeed=phase;gl_PointSize=aSize*projectionMatrix[1][1]*uHeight*.5/max(.25,-mv.z);gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`${waterField}
      uniform float uBright;varying float vA,vSeed;
      void main(){vec2 uv=gl_PointCoord-.5;float r=length(uv);if(r>.5||vA<.002)discard;
        vec2 p=uv*4.7+vSeed;
        vec2 curl=vec2(noise2(p),noise2(p.yx+3.2))-.5;
        float billow=noise2(p+curl*.84)*.62+noise2(p*2.5+curl)*.26+noise2(p*5.1)*.12;
        float volume=1.-smoothstep(.02,.5,r+.17*(.48-billow));
        float a=volume*volume*(.52+.48*billow);
        a*=1.-smoothstep(.42,.5,r);
        gl_FragColor=vec4(${dust?'vec3(.72,.56,.36)':'vec3(.91,.92,.94)'}*uBright,a*vA);}`})
  const points=new T.Points(geo,mat)
  points.frustumCulled=false;points.renderOrder=8;points.visible=false;scene.add(points)
  function spawn(x,y,z,vx,vy,vz,lifeSec,startSize,density){
    const i=cursor;cursor=(cursor+1)%max
    pos[i*3]=x;pos[i*3+1]=y;pos[i*3+2]=z
    vel[i*3]=vx;vel[i*3+1]=vy;vel[i*3+2]=vz
    phase[i]=Math.random()*120;age[i]=0;life[i]=lifeSec;size[i]=startSize;grow[i]=1.1+Math.random()*.98;peak[i]=density*(.44+Math.random()*.19)
    alpha[i]=0;points.visible=true
  }
  function update(dt,h,bright=1){
    if(!points.visible)return
    mat.uniforms.uHeight.value=h||720
    mat.uniforms.uBright.value=bright
    let any=false
    if(dt>0){
      const damp=Math.max(0,1-1.15*dt)
      for(let i=0;i<max;i++){
        if(age[i]>=life[i]){alpha[i]=0;continue}
        phase[i]+=dt*.52;age[i]+=dt;const t=age[i]/life[i]
        if(t>=1){age[i]=life[i];alpha[i]=0;continue}
        any=true
        vel[i*3]*=damp;vel[i*3+2]*=damp;vel[i*3+1]=vel[i*3+1]*damp+.42*dt
        pos[i*3]+=vel[i*3]*dt;pos[i*3+1]+=vel[i*3+1]*dt;pos[i*3+2]+=vel[i*3+2]*dt
        size[i]+=grow[i]*dt
        alpha[i]=peak[i]*Math.min(1,.55+t*8)*Math.pow(1-t,1.25)
      }
      geo.attributes.position.needsUpdate=true
      geo.attributes.phase.needsUpdate=true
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
