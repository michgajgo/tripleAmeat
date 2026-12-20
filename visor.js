import * as T from 'three'

// The visor samples the colour buffer after the 3D pass, before the HTML HUD.
// Only pixels covered by a bead run the lens shader; the track isn't rendered
// a second time and no image data crosses from the GPU to the CPU.
const vertex=`
  attribute vec4 bead,flow;
  uniform vec2 viewport;
  varying vec2 local,axis;
  varying vec4 lens;
  void main(){
    axis=flow.xy;
    local=position.xy;
    vec2 perp=vec2(axis.y,-axis.x);
    float px=min(viewport.x,viewport.y)*bead.z;
    vec2 offset=(perp*local.x+axis*local.y*flow.z)*px;
    gl_Position=vec4((bead.xy+offset/viewport)*2.-1.,0.,1.);
    lens=vec4(bead.w,flow.w,px,flow.z);
  }`
const fragment=`
  uniform sampler2D image;
  uniform vec2 viewport;
  uniform float light;
  varying vec2 local,axis;
  varying vec4 lens;
  void main(){
    vec2 p=local;
    float seed=lens.y;
    p.x*=1.+.13*sin(3.*p.y+seed)-.35*min(1.,lens.w-1.)*p.y;
    p.x+=.041*sin(4.7*p.y+seed);
    p.y+=.047*cos(p.x*4.+seed);
    float r2=dot(p,p);
    if(r2>.96)discard;
    vec2 q=vec2(axis.y,-axis.x)*p.x+axis*p.y;
    float sag=sqrt(1.-r2);
    vec2 uv=gl_FragCoord.xy/viewport;
    vec2 bend=(q*(.82+1.46*r2)+vec2(0.,.19))*lens.z/viewport;
    vec3 col=texture2D(image,uv-bend).rgb;
    vec3 soft=texture2D(image,uv-bend*.6).rgb;
    col=mix(col,soft,.22);
    float rim=smoothstep(.34,.75,r2);
    float crown=clamp(.58+q.y*.78,0.,1.);
    col*=1.-rim*(.28+.54*crown);
    col+=vec3(.45,.55,.63)*(.2+.8*light)*(1.-crown)*smoothstep(.24,.59,r2)*(1.-smoothstep(.6,.88,r2));
    col+=vec3(.65,.79,.87)*(.18+.82*light)*(.12*sag+.28*rim*(1.-crown));
    vec2 a=(q-vec2(-.28,.44))*vec2(.74,1.18);
    float glint=exp(-dot(a,a)*30.);
    float crescent=exp(-abs(r2-.51)*16.)*smoothstep(.28,.67,q.y-q.x*.43);
    col+=vec3(.87,.94,1.)*(glint*.92+crescent*.7)*(.52+.48*light);
    float edge=max(.34,.84-2./max(1.,lens.z));
    gl_FragColor=vec4(col,lens.x*(1.-smoothstep(edge,.96,r2)));
  }`

const maxBeads=212,maxTrail=112,limit=maxBeads+maxTrail
const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x))

export function makeVisor(){
  const layer=new T.Scene(),camera=new T.Camera(),quad=new T.PlaneGeometry(2,2)
  const geo=new T.InstancedBufferGeometry()
  geo.setIndex(quad.index);geo.setAttribute('position',quad.attributes.position)
  const beads=new T.InstancedBufferAttribute(new Float32Array(limit*4),4).setUsage(T.DynamicDrawUsage)
  const flows=new T.InstancedBufferAttribute(new Float32Array(limit*4),4).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('bead',beads);geo.setAttribute('flow',flows)
  const u={image:{value:null},viewport:{value:new T.Vector2()},light:{value:1}}
  const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:u,transparent:true,
    depthTest:false,depthWrite:false,toneMapped:false,fog:false})
  const screen=new T.Mesh(geo,material);screen.frustumCulled=false;layer.add(screen)
  const drops=Array.from({length:limit},()=>({r:0}))
  let seed=8271,clock=0,cursor=0,active=false,aspect=1,film=0
  const random=()=>{seed=seed*16807%2147483647;return seed/2147483647}
  function land(d,initial){
    const large=random()<.26
    d.x=random();d.y=random()
    const center=Math.abs(d.x-.5)<.17&&Math.abs(d.y-.49)<.105
    d.r=(large?.0055+random()*.009:.0015+random()*.0034)*(center?.6:1)
    d.phase=random()*6.283;d.stick=.003+random()*.008
    d.age=initial?.3+random():0;d.life=1.85+random()*4.4
    d.vx=d.vy=d.trail=0;d.strength=.63+random()*.35
  }
  function leaveTrail(d){
    const t=drops[maxBeads+cursor];cursor=(cursor+1)%maxTrail
    t.r=d.r*(.14+random()*.25);t.phase=d.phase;t.age=.04;t.life=.24+random()*.66
    t.x=d.x;t.y=d.y;t.vx=d.vx*.05;t.vy=d.vy*.05;t.strength=.55
  }
  function clear(){
    if(active)for(const d of drops)d.r=0
    active=false;film=0;geo.instanceCount=0
  }
  function update(env,dt,inside,cover,speed,lateral,reduced){
    if(!inside){clear();return}
    const rain=env.rain*(1-cover),air=reduced?0:clamp(Math.abs(speed)/88)
    if(!active&&rain<.015)return
    const step=clamp(dt,0,.09)
    clock+=step
    film=rain>film?rain:Math.max(rain,film-step*(.54+air*.81))
    if(film<.008){clear();return}
    const count=Math.round((146+52*air)*Math.sqrt(rain)),dx=Math.min(1,1/aspect),dy=Math.min(1,aspect)
    u.light.value=clamp(.17+.82*env.day)
    let n=0
    for(let i=0;i<limit;i++){
      const d=drops[i],main=i<maxBeads
      if(main&&i<count&&!d.r)land(d,!active||reduced)
      if(!d.r)continue
      if(!reduced||i>=count)d.age+=step*(i<count?1:4)
      if(d.age>d.life||d.x<-.02||d.x>1.02||d.y<-.02||d.y>1.02){d.r=0;continue}
      if(main&&!reduced){
        // Surface tension pins small drops. Merged drops overcome it and
        // gravity draws them down until the slipstream drives them up/out.
        const slip=clamp((d.r*(1+air*1.6)-d.stick)*129)
        const pressure=air*air,relax=1-Math.exp(-step*7)
        const stream=pressure*(.42+d.r*25)
        d.vx+=((stream*((d.x-.5)*2.2-lateral*.32)+Math.sin(clock*4+d.phase)*.023+env.wind*.014)*slip-d.vx)*relax
        d.vy+=((stream*(.33+d.y*.63)-.037-d.r*6.7)*slip-d.vy)*relax
        if(slip>.1){
          for(let j=0;j<count;j++){
            const b=drops[j]
            if(!b.r||b.r>=d.r)continue
            const x=(d.x-b.x)/dx,y=(d.y-b.y)/dy
            if(x*x+y*y<(d.r+b.r)**2*.69){d.r=Math.min(.018,Math.sqrt(d.r*d.r+b.r*b.r));b.r=0}
          }
        }
      }
      const v=Math.hypot(d.vx,d.vy)
      if(main&&v>.075){
        d.trail+=v*step
        if(d.trail>d.r*1.54){leaveTrail(d);d.r*=.984;d.trail=0}
      }
      d.x+=d.vx*step*dx;d.y+=d.vy*step*dy
      const opacity=clamp(d.age*19)*clamp((d.life-d.age)*2.8)*d.strength*clamp(film*3.7)
      const radius=d.r*(1+.18*Math.exp(-d.age*22))
      beads.setXYZW(n,d.x,d.y,radius,opacity)
      flows.setXYZW(n,v>.01?d.vx/v:0,v>.01?d.vy/v:1,1+Math.min(1.85,v*3.6),d.phase)
      n++
    }
    geo.instanceCount=n;beads.needsUpdate=flows.needsUpdate=true;active=true
  }
  function render(renderer){
    if(!active||!geo.instanceCount)return
    const {width,height}=renderer.domElement
    aspect=width/height
    if(!u.image.value||width!==u.viewport.value.x||height!==u.viewport.value.y){
      u.image.value?.dispose();u.image.value=new T.FramebufferTexture(width,height)
      u.image.value.minFilter=u.image.value.magFilter=T.LinearFilter
      u.viewport.value.set(width,height)
    }
    renderer.copyFramebufferToTexture(u.image.value)
    const auto=renderer.autoClear
    renderer.autoClear=false;renderer.render(layer,camera);renderer.autoClear=auto
  }
  function dispose(){u.image.value?.dispose();geo.dispose();material.dispose()}
  return {update,render,clear,dispose,get active(){return active}}
}
