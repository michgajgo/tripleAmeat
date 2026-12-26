import * as T from 'three'
import {hill,wrap,clamp} from './track.js'

// How hard the titanium skid blocks press on the road. Downforce grows with
// the square of speed and a dip adds its own load; crests take it away.
export function plankContact(s,v,kerb=false,wet=0){
  if(v<52)return 0
  const i=Math.floor(wrap(s)),a=hill[Math.floor(wrap(i+9))],b=hill[Math.floor(wrap(i-9))]
  const seam=Math.sin(s*.37)*Math.sin(s*.083+1.4)
  const load=v*v*(.0034+(a-b)/18)+5.5*Math.max(0,seam-.3)/.7+(kerb?7:0)
  return clamp((load-29.5)/15,0,1)*(1-.8*wet)
}

// Sparks are launched once and then fly in the vertex shader, so a long stream
// costs one draw call and no per-frame particle work.
export function makeSparks(scene,small=false){
  const count=small?240:560,start=new Float32Array(count*4).fill(-99),velocity=new Float32Array(count*4)
  const geometry=new T.InstancedBufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3))
  // The perpendicular points left of the projected velocity: the strip runs
  // from the right edge to the left edge, so reverse the usual quad winding.
  geometry.setIndex([0,2,1,0,3,2]);geometry.instanceCount=count
  const from=new T.InstancedBufferAttribute(start,4).setUsage(T.DynamicDrawUsage),speed=new T.InstancedBufferAttribute(velocity,4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('start',from);geometry.setAttribute('velocity',speed)
  const clock={value:0}
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{clock},
    vertexShader:`attribute vec4 start,velocity;uniform float clock;varying float heat,edge;
      vec3 fly(float t){
        float slow=(1.-exp(-1.1*t))/1.1;
        float h=velocity.y*t-4.9*t*t;
        // Each spark skips once off the asphalt with a third of its height.
        return vec3(start.x+velocity.x*slow,start.y+(h<0.?min(.4,-h*.33):h),start.z+velocity.z*slow);
      }
      void main(){
        float t=clock-start.w,life=velocity.w;
        if(t<0.||t>=life){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec4 head=viewMatrix*vec4(fly(t),1.),tail=viewMatrix*vec4(fly(max(0.,t-.022)),1.);
        vec4 a=projectionMatrix*head,b=projectionMatrix*tail;
        if(a.w<.1||b.w<.1){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec2 along=a.xy/a.w-b.xy/b.w;
        vec2 across=length(along)>1e-5?normalize(vec2(-along.y,along.x)):vec2(1.,0.);
        vec4 p=mix(b,a,position.y);
        float width=max(.0017,.011/p.w);
        p.xy+=across*position.x*width*p.w;
        gl_Position=p;heat=1.-t/life;edge=position.x;
      }`,
    fragmentShader:`varying float heat,edge;
      void main(){
        float a=(1.-edge*edge)*smoothstep(0.,.25,heat);
        vec3 c=mix(vec3(1.4,.16,.015),vec3(3.2,1.75,.62),smoothstep(.15,.8,heat));
        gl_FragColor=vec4(c,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`})
  const mesh=new T.Mesh(geometry,material)
  mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=9;scene.add(mesh)
  let cursor=0,until=0,fresh=false
  const rnd=Math.random
  function launch(x,y,z,vx,vy,vz,life){
    const i=cursor*4;cursor=(cursor+1)%count
    start[i]=x;start[i+1]=y;start[i+2]=z;start[i+3]=clock.value
    velocity[i]=vx;velocity[i+1]=vy;velocity[i+2]=vz;velocity[i+3]=life
    until=Math.max(until,clock.value+life);fresh=true
  }
  // Skid blocks sit under the middle and the tail of the floor.
  function scrape(owner,dt,p,side,front,v,contact){
    if(contact<=0||dt<=0){owner.sparkCarry=0;return}
    owner.sparkCarry=Math.min(40,(owner.sparkCarry||0)+dt*(small?170:390)*(.25+.75*contact))
    while(owner.sparkCarry>=1){
      owner.sparkCarry--
      const across=(rnd()<.5?-1:1)*(.1+.2*rnd()),back=-.35-1.25*rnd()-v*dt*rnd()
      const keep=v*(.34+.5*rnd()),spray=(rnd()-.5)*(3+v*.07)
      launch(p.x+side.x*across+front.x*back,p.y+.035+front.y*back,p.z+side.z*across+front.z*back,
        front.x*keep+side.x*spray,front.y*keep+.4+rnd()**2*(1.8+v*.045),front.z*keep+side.z*spray,.22+.6*rnd()*(.4+contact))
    }
  }
  // Wing, wheel or bodywork against a wall, or a landing.
  function strike(p,side,front,car){
    const edge=car.strikeSide??Math.sign(car.x),n=Math.ceil((small?46:96)*car.spark)
    for(let i=0;i<n;i++){
      const along=(car.strikeAlong??0)*2.08+rnd()*.9-.45,away=-edge*rnd()**2*8,forward=car.speed*(.2+.6*rnd())
      launch(p.x+side.x*edge+front.x*along,p.y+.08+rnd()*.42,p.z+side.z*edge+front.z*along,
        front.x*forward+side.x*away,front.y*forward+rnd()**1.6*6,front.z*forward+side.z*away,.2+.75*rnd())
    }
    car.spark=0
  }
  function update(dt){
    // Keep float precision on long drives, once nothing is in the air.
    if(clock.value>600&&clock.value>until){clock.value=until=0;start.fill(-99);fresh=true}
    clock.value+=dt
    if(fresh){from.needsUpdate=speed.needsUpdate=true;fresh=false}
    mesh.visible=clock.value<until
  }
  return {scrape,strike,update,clear(){start.fill(-99);until=0;fresh=true;mesh.visible=false},get active(){return mesh.visible}}
}
