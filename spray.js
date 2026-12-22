import * as T from 'three'
import {waterField} from './water.js'
import {wrap,clamp} from './track.js'

// One instanced draw for the whole field. Store launch conditions in world
// space: old spray stays on the racing line when the car changes direction.
const vertexShader=`
${waterField}
attribute vec4 birth,velocity,surface,shape;
uniform float clock,wind;
uniform vec3 observer;
varying vec2 local;
varying vec3 film;
void main(){
  float t=clock-birth.w;
  if(t>=velocity.w || t<0.){gl_Position=vec4(2.,2.,2.,1.);return;}
  float age=t/velocity.w, mist=shape.x, seed=shape.y;
  float water=standingWater(puddleField(surface.xy),surface.z);
  float lift=.68+.57*water;
  float drag=mix(4.4,9.,mist)+shape.w*6.;
  float decay=exp(-drag*t), d=(1.-decay)/drag;
  vec3 v=velocity.xyz;
  v.y*=lift;
  vec3 offset=v*d;
  // Fine suspended water is entrained by the wake. The larger drops arc
  // back down to the road, with their streaks aligned to camera-relative flow.
  float fall=mix(4.905,.67,mist);
  offset.y-=fall*t*t;
  offset.x+=wind*(t-d)*mist;
  vec3 center=birth.xyz+offset;
  vec3 eye=(viewMatrix*vec4(center,1.)).xyz;
  float depth=-eye.z;
  vec3 rel=mat3(viewMatrix)*(v*decay-vec3(0.,2.*fall*t,0.)-observer);
  vec2 screen=rel.xy+eye.xy*rel.z/max(.35,depth);
  float speed=length(screen);
  vec2 axis=speed>.001?screen/speed:vec2(0.,1.);
  float radius=shape.z+mist*t*(1.5+seed*1.7)*(1.-shape.w*.56);
  float stretch=min(.42,speed*.0038)+mist*radius*.53;
  eye.xy+=axis*position.y*(radius+stretch)+vec2(axis.y,-axis.x)*position.x*radius;
  float a=surface.w*(.58+.7*water)*smoothstep(.44,1.16,depth)*(1.-smoothstep(36.,79.,depth));
  a*=1.-smoothstep(.04,1.,age);
  a*=smoothstep(-.08,.025,offset.y+.04);
  film=vec3(mist,seed,a);
  local=position.xy;
  gl_Position=projectionMatrix*vec4(eye,1.);
}`

const fragmentShader=`
${waterField}
uniform vec3 tint;
varying vec2 local;
varying vec3 film;
void main(){
  float r2=dot(local,local);
  if(r2>1. || film.z<.002)discard;
  float a=film.z*(1.-r2);
  if(film.x>.5){
    vec2 uv=local*vec2(4.,2.6)+film.y*83.;
    float eddies=noise2(uv)+.46*noise2(uv*3.3)+.33*hash21(floor(uv*28.));
    a*=(1.-r2)*smoothstep(.17,1.4,eddies);
  }else{
    a*=.75+local.y*.25;
  }
  gl_FragColor=vec4(tint*(1.15-.18*film.x+.14*film.y),a);
}`

export function makeSpray(scene,small){
  const capacity=small?2048:4096
  const geo=new T.InstancedBufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
  geo.setIndex([0,1,2,0,2,3])
  const buffer=new T.InstancedInterleavedBuffer(new Float32Array(capacity*16),16).setUsage(T.DynamicDrawUsage)
  for(const [i,key] of ['birth','velocity','surface','shape'].entries())geo.setAttribute(key,new T.InterleavedBufferAttribute(buffer,4,i*4))
  const uniforms={clock:{value:0},wind:{value:0},tint:{value:new T.Vector3()},observer:{value:new T.Vector3()}}
  const material=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,depthWrite:false})
  const mesh=new T.Mesh(geo,material)
  mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=2;scene.add(mesh)
  let cursor=0,expires=0,carry=0,frame=0
  function clear(){
    cursor=expires=carry=frame=geo.instanceCount=uniforms.clock.value=0
    mesh.visible=false
  }
  clear()
  function update(dt,env,front,speed){
    if(mesh.visible){
      uniforms.clock.value+=dt
      if(uniforms.clock.value>=expires)clear()
    }
    frame=dt
    uniforms.wind.value=env.wind*2.3
    uniforms.observer.value.copy(front).multiplyScalar(speed)
    const light=.39+.54*env.day+.15*env.lamp
    const snow=env.snowCover||0
    uniforms.tint.value.set(light*(.87+.105*snow),light*(.94+.05*snow),light)
  }
  function emit(p,front,s,x,yaw,speed,steer,wet,rain,scale,low,ghost=false,snow=0){
    const v=Math.abs(speed)
    if(!frame||wet<.012||v<1.8||scale<=0)return
    const fast=clamp((v-1.8)/68,0,1),intensity=Math.sqrt(wet)*(.68+.32*rain)*Math.min(1,(v-1.8)/18)
    const rate=(low?3150:5700)*(.19+.81*fast)*Math.sqrt(wet)*(ghost?.09+.115*rain:1)
    const amount=frame*rate+(ghost?Math.random():carry),count=Math.floor(amount)
    if(!ghost)carry=amount-count
    if(!count)return
    const dir=Math.sign(speed),cos=Math.cos(yaw),sin=Math.sin(yaw),now=uniforms.clock.value
    const gain=intensity*scale*(low?1.42:1),a=buffer.array
    for(let i=0;i<count;i++){
      // Distribute launches along the distance covered since the last frame,
      // so the fans don't break into separate puffs on slower displays.
      const elapsed=(i+Math.random())/count*frame
      const side=Math.random()<.5?-1:1,rear=ghost||Math.random()<.53
      // A second, finer stream peels off the rotating front tread, visible
      // from the driver's seat. The rear diffuser lifts some mist inboard.
      const crown=!rear&&Math.random()<.38*fast
      const mist=Math.random()<(ghost?.84:.39)+snow*.23,seed=Math.random()
      const wake=rear&&mist&&Math.random()<.36
      const lateral=side*((rear?.79:.84)+(Math.random()-.36)*(rear?.41:.32))
      const longitudinal=(rear?-1.58:1.54)-dir*(crown?.03+seed*.16:.09+seed*.11)-speed*elapsed
      const index=cursor*16
      a[index]=p.x+front.x*longitudinal-front.z*lateral
      a[index+1]=p.y+front.y*longitudinal+(crown?.7-seed*.054:.018+seed*.047)
      a[index+2]=p.z+front.z*longitudinal+front.x*lateral
      a[index+3]=now-elapsed
      const fan=wake?-8*Math.random():crown?Math.random()*6-1:.28+Math.random()*(rear?8.8:8.2)
      const out=side*fan*(.15+fast)+(!rear?steer*v*.21:0)
      const along=speed*(crown?1.11+Math.random()*.55:.22+Math.random()*.64)
      const lift=(.33+.67*Math.random())*(.5+fast*(crown?4.6:wake?17:mist?12.8:9.2))
      a[index+4]=front.x*along-front.z*out
      a[index+5]=lift*(1-.36*snow)+front.y*along
      a[index+6]=front.z*along+front.x*out
      a[index+7]=crown?.1+seed*.04:mist?.48+seed*.45:.12+seed*.31
      a[index+8]=x+cos*lateral+sin*longitudinal
      a[index+9]=wrap(s+cos*longitudinal-sin*lateral)
      a[index+10]=wet
      a[index+11]=gain*(crown?.42:rear?1:.84)*(mist?(ghost?.17+.095*rain:.148):.76)*(.54+.46*seed)
      a[index+12]=Number(mist);a[index+13]=seed
      a[index+14]=(mist?.105+seed*.13:.005+seed*.009)*(crown?.42:1)*(1+.54*snow)
      a[index+15]=Number(crown)
      cursor=(cursor+1)%capacity
      geo.instanceCount=Math.min(geo.instanceCount+1,capacity)
    }
    buffer.needsUpdate=true;expires=now+.94;mesh.visible=true
  }
  return {clear,update,emit}
}
