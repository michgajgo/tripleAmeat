import * as T from 'three'
import {waterField} from './water.js'

// Pooled point-sprite smoke for hard braking and tyre lock-ups. One draw call.
export function makeSmoke(scene,max=88){
  const pos=new Float32Array(max*3),size=new Float32Array(max),alpha=new Float32Array(max)
  const vel=new Float32Array(max*3),age=new Float32Array(max),life=new Float32Array(max),grow=new Float32Array(max),peak=new Float32Array(max)
  let cursor=0
  for(let i=0;i<max;i++){age[i]=1;life[i]=1;pos[i*3+1]=-999}
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage))
  geo.setAttribute('aSize',new T.BufferAttribute(size,1).setUsage(T.DynamicDrawUsage))
  geo.setAttribute('aAlpha',new T.BufferAttribute(alpha,1).setUsage(T.DynamicDrawUsage))
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uHeight:{value:720},uBright:{value:1}},
    vertexShader:`attribute float aSize,aAlpha;uniform float uHeight;varying float vA,vSeed;
      void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vA=aAlpha*smoothstep(.25,1.14,-mv.z);vSeed=fract(dot(position,vec3(.075,.099,.017)));gl_PointSize=aSize*projectionMatrix[1][1]*uHeight*.5/max(.25,-mv.z);gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`${waterField}
      uniform float uBright;varying float vA,vSeed;
      void main(){vec2 uv=gl_PointCoord-.5;float r=length(uv);if(r>.5||vA<.002)discard;
        vec2 p=uv*5.+vSeed*43.;float billow=noise2(p)*.78+noise2(p*2.9)*.22;
        float a=(1.-smoothstep(.09,.5,r))*(.4+.6*smoothstep(.15,.83,billow));
        gl_FragColor=vec4(vec3(.91,.92,.94)*uBright,a*vA);}`})
  const points=new T.Points(geo,mat)
  points.frustumCulled=false;points.renderOrder=8;points.visible=false;scene.add(points)
  function spawn(x,y,z,vx,vy,vz,lifeSec,startSize,density){
    const i=cursor;cursor=(cursor+1)%max
    pos[i*3]=x;pos[i*3+1]=y;pos[i*3+2]=z
    vel[i*3]=vx;vel[i*3+1]=vy;vel[i*3+2]=vz
    age[i]=0;life[i]=lifeSec;size[i]=startSize;grow[i]=1.1+Math.random()*.98;peak[i]=density*(.44+Math.random()*.19)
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
        age[i]+=dt;const t=age[i]/life[i]
        if(t>=1){age[i]=life[i];alpha[i]=0;continue}
        any=true
        vel[i*3]*=damp;vel[i*3+2]*=damp;vel[i*3+1]=vel[i*3+1]*damp+.42*dt
        pos[i*3]+=vel[i*3]*dt;pos[i*3+1]+=vel[i*3+1]*dt;pos[i*3+2]+=vel[i*3+2]*dt
        size[i]+=grow[i]*dt
        alpha[i]=peak[i]*Math.min(1,.55+t*8)*Math.pow(1-t,1.25)
      }
      geo.attributes.position.needsUpdate=true
      geo.attributes.aSize.needsUpdate=true
      geo.attributes.aAlpha.needsUpdate=true
    }
    if(!any)for(let i=0;i<max;i++)if(age[i]<life[i]){any=true;break}
    points.visible=any
  }
  return {spawn,update,clear(){age.set(life);alpha.fill(0);points.visible=false},get active(){return points.visible}}
}
