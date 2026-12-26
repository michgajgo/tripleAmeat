import * as T from 'three'

// Two return strokes and a fading afterglow, or a slow swell in reduced motion.
export function strokeLight(t,gentle=false){
  if(t<0||t>1.3)return 0
  if(gentle)return .3*Math.sin(Math.PI*Math.min(1,t/1.3))
  const first=Math.exp(-t*13),second=t>.41?.72*Math.exp(-(t-.41)*6.5):0
  return Math.min(1,Math.max(first,second))
}
export const thunderDelay=metres=>metres/343

const levels=64
export function makeLightning(scene,{random=Math.random,thunder=()=>{},gentle=false}={}){
  const position=new Float32Array(levels*18),bright=new Float32Array(levels*6)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(position,3).setUsage(T.DynamicDrawUsage))
  geometry.setAttribute('bright',new T.BufferAttribute(bright,1).setUsage(T.DynamicDrawUsage))
  const flash={value:0},direction={value:new T.Vector3(1,.2,0)}
  const bolt=new T.Mesh(geometry,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{flash},
    vertexShader:'attribute float bright;varying float b;void main(){b=bright;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.99999;}',
    fragmentShader:'uniform float flash;varying float b;void main(){gl_FragColor=vec4(vec3(.86,.9,1.)*b*flash*2.2,1.);}'}))
  bolt.frustumCulled=false;bolt.visible=false;bolt.renderOrder=10001;scene.add(bolt)
  let age=9,wait=5+random()*9,rumble=0,distance=0,ring=false
  let used=0
  const wide=new T.Vector3()
  function segment(from,to,width,light){
    if(used>=levels)return
    const n=used++*18
    // The path is drawn on a shell around the camera: width runs along it.
    wide.subVectors(to,from).cross(from).normalize().multiplyScalar(width)
    const q=[from,-1,from,1,to,1,from,-1,to,1,to,-1]
    for(let i=0;i<6;i++){
      const p=q[i*2],k=q[i*2+1]
      position[n+i*3]=p.x+wide.x*k;position[n+i*3+1]=p.y+wide.y*k;position[n+i*3+2]=p.z+wide.z*k
      bright[n/3+i]=light
    }
  }
  function branch(angle,height,floor,steps,lean,width,light,depth){
    const a=new T.Vector3(),b=new T.Vector3()
    const shell=300,put=(out,x,y)=>out.set(Math.cos(x)*shell,y,Math.sin(x)*shell)
    put(a,angle,height)
    for(let i=1;i<=steps;i++){
      const y=height+(floor-height)*i/steps
      angle+=(random()-.5)*.026+lean/steps
      put(b,angle,y+(random()-.5)*2)
      segment(a,b,width*(1-.45*i/steps),light*(1-.3*i/steps))
      if(depth&&i>3&&random()<.3)branch(angle,y,Math.max(floor,y-24-random()*26),5,(random()<.5?-1:1)*(.05+random()*.07),width*.5,light*.45,0)
      a.copy(b)
    }
  }
  function strike(heading){
    distance=1100+random()*4300;age=0;rumble=thunderDelay(distance);ring=true
    // Most strikes fall inside the driver's forward view.
    const angle=heading+(random()-.5)*2.3,close=1-(distance-1100)/4300
    direction.value.set(Math.cos(angle),.2,Math.sin(angle)).normalize()
    position.fill(0);bright.fill(0);used=0
    branch(angle,118,-6,24,(random()-.5)*.12,.32+.42*close,1,1)
    geometry.attributes.position.needsUpdate=geometry.attributes.bright.needsUpdate=true
  }
  function update(dt,env,camera,heading,cover=0){
    if(dt>0){
      age+=dt
      if(ring&&(rumble-=dt)<=0){ring=false;thunder(distance,cover)}
      if(env.rain>.84){
        wait-=dt
        if(wait<=0&&!ring){wait=9+random()*17;strike(heading)}
      }
    }
    flash.value=strokeLight(age,gentle)
    bolt.visible=!gentle&&flash.value>.02&&used>0
    bolt.position.copy(camera)
    // What reaches the road: weaker from far away and under a roof.
    return flash.value*(1-.55*(distance-1100)/4300)*(1-cover)
  }
  return {update,strike,flash,direction,clear(){age=9;wait=5+random()*9;ring=false;bolt.visible=false;flash.value=0}}
}
