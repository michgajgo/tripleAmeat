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
    // A negative phase identifies a patch of snow in the same instance buffer.
    if(seed<0.){
      float edge=.072*sin(12.*p.x+seed)*cos(p.y*16.-seed)+.09*sin(p.y*7.+p.x*9.);
      float r=length(p)+edge;
      if(r>.97)discard;
      float grain=fract(52.982*fract(dot(floor(p*max(lens.z,.5)*.77),vec2(.06711,.00584))));
      float frost=.64+.25*grain+.11*p.y;
      vec3 powder=mix(vec3(.58,.7,.83),vec3(.99,1.,1.),frost)*(.42+.58*light);
      vec2 uv=gl_FragCoord.xy/viewport;
      vec3 base=texture2D(image,uv-p*1.73*lens.z/viewport).rgb;
      gl_FragColor=vec4(mix(base,powder,.91-.32*smoothstep(.48,.91,r)),lens.x*(1.-smoothstep(.55,.96,r)));
      return;
    }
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
    // Reflected highlights follow the curvature of the moving bead.
    vec3 reflected=texture2D(image,uv+bend*1.34).rgb;
    col=mix(col,soft,.17);
    float rim=smoothstep(.34,.75,r2);
    float crown=clamp(.58+q.y*.78,0.,1.);
    col*=1.-rim*(.28+.54*crown);
    col+=vec3(.45,.55,.63)*(.2+.8*light)*(1.-crown)*smoothstep(.24,.59,r2)*(1.-smoothstep(.6,.88,r2));
    col+=vec3(.65,.79,.87)*(.18+.82*light)*(.12*sag+.28*rim*(1.-crown));
    vec2 a=(q-vec2(-.28,.44))*vec2(.74,1.18);
    float glint=exp(-dot(a,a)*30.);
    float crescent=exp(-abs(r2-.51)*16.)*smoothstep(.28,.67,q.y-q.x*.43);
    col+=vec3(.87,.94,1.)*(glint*.92+crescent*.7)*(.52+.48*light);
    col+=max(reflected-.48,vec3(0.))*(.15+.55*rim)*(1.-.55*light);
    float edge=max(.34,.84-2./max(1.,lens.z));
    gl_FragColor=vec4(col,lens.x*(1.-smoothstep(edge,.96,r2)));
  }`

const maxRain=252,maxBeads=maxRain+148,maxTrail=144,limit=maxBeads+maxTrail
const snowLimit=188
const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x))

// Gap is signed along the racing surface, not a straight line through a bend.
export function wakeWater(gap,offset,speed,wet){
  if(gap<=2||gap>=48||speed<3||wet<.012)return 0
  const width=1.75+gap*.074
  return clamp((speed-3)/48)*Math.sqrt(wet)*clamp((48-gap)/37)*clamp(1-(offset/width)**2)
}

export function makeVisor(){
  const layer=new T.Scene(),camera=new T.Camera(),quad=new T.PlaneGeometry(2,2)
  const geo=new T.InstancedBufferGeometry()
  geo.setIndex(quad.index);geo.setAttribute('position',quad.attributes.position)
  const beads=new T.InstancedBufferAttribute(new Float32Array((limit+snowLimit)*4),4).setUsage(T.DynamicDrawUsage)
  const flows=new T.InstancedBufferAttribute(new Float32Array((limit+snowLimit)*4),4).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('bead',beads);geo.setAttribute('flow',flows)
  const u={image:{value:null},viewport:{value:new T.Vector2()},light:{value:1}}
  const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:u,transparent:true,
    depthTest:false,depthWrite:false,toneMapped:false,fog:false})
  const screen=new T.Mesh(geo,material);screen.frustumCulled=false;layer.add(screen)
  // Mist scatters light in a broad central patch. Reuse the bead refraction
  // texture and let the spray fall away rapidly when pulling out of the wake.
  const veilMaterial=new T.ShaderMaterial({
    transparent:true,depthTest:false,depthWrite:false,toneMapped:false,
    uniforms:{image:u.image,viewport:u.viewport,light:u.light,density:{value:0},time:{value:0}},
    vertexShader:`varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 v;
    uniform sampler2D image;
    uniform vec2 viewport;
    uniform float light,density,time;
    void main(){
      vec2 p=(v-vec2(.5,.51))*vec2(1.4,2.2);
      float a=density*(1.-smoothstep(.14,.86,length(p)));
      if(a<.004)discard;
      float wave=sin(86.*v.x+14.*v.y-time*3.)*cos(68.*v.y-5.*time);
      vec2 d=vec2(1.9+.74*wave,2.8-.48*wave)*min(viewport.x,viewport.y)/640./viewport;
      vec3 soft=(texture2D(image,v+d).rgb+texture2D(image,v-d).rgb+
        texture2D(image,v+vec2(d.x,-d.y)).rgb+texture2D(image,v+vec2(-d.x,d.y)).rgb)*.25;
      gl_FragColor=vec4(mix(soft,vec3(.76,.815,.86)*light,.41+.045*wave),a);
    }`
  })
  const veil=new T.Mesh(quad,veilMaterial)
  veil.frustumCulled=false;veil.renderOrder=-1;layer.add(veil)
  // Nearby beads alone can merge. Bins are wider than two maximum radii.
  const bins=new Int16Array(25*25),links=new Int16Array(maxBeads)
  const drops=Array.from({length:limit},()=>({r:0}))
  const snow=Array.from({length:snowLimit},()=>({age:0,life:0}))
  let coating=0
  let seed=8271,clock=0,cursor=0,active=false,aspect=1,film=0,mist=0
  const random=()=>{seed=seed*16807%2147483647;return seed/2147483647}
  function land(d,initial,spray){
    const large=random()<(spray?.12:.26)
    d.x=random();d.y=random()
    if(spray)d.y=.16+d.y*.54
    const center=Math.abs(d.x-.5)<.17&&Math.abs(d.y-.49)<.105
    d.r=(large?.0055+random()*.009:.0015+random()*.0034)*(center&&!spray?.74:1)
    d.phase=random()*6.283;d.stick=.003+random()*.008
    d.age=initial?.3+random():0;d.life=1.85+random()*4.4
    if(spray){d.life*=.32;d.stick*=.62}
    d.vx=d.vy=d.trail=0;d.strength=.63+random()*.35
  }
  function leaveTrail(d){
    const t=drops[maxBeads+cursor];cursor=(cursor+1)%maxTrail
    t.r=d.r*(.14+random()*.25);t.phase=d.phase;t.age=.04;t.life=.24+random()*.66
    t.x=d.x;t.y=d.y;t.vx=d.vx*.05;t.vy=d.vy*.05;t.strength=.55
  }
  function clear(){
    if(active)for(const d of drops)d.r=0
    for(const patch of snow)patch.life=0
    active=false;film=mist=coating=0;geo.instanceCount=0
  }
  function update(env,dt,inside,cover,speed,lateral,reduced,wake=0){
    if(!inside){clear();return}
    const rain=env.rain*(1-cover),air=reduced?0:clamp(Math.abs(speed)/97)
    const step=clamp(dt,0,.09)
    mist+=(clamp(wake)*(1-cover)-mist)*(1-Math.exp(-step*(wake>mist?13:5)))
    const water=clamp(rain+mist)
    const fall=(env.snow||0)*(1-cover)
    if(!active&&water<.015&&fall<.005)return
    coating+=(fall-coating)*(1-Math.exp(-step*(fall>coating?1.6:.53+1.2*water)))
    clock+=step
    film=Math.max(water,film-step*(.54+air*.81))
    if(film<.008&&coating<.006&&fall<.005){clear();return}
    const intensity=clamp((rain-.23)/.77)
    const count=Math.round((166+86*air)*rain),total=count+Math.round(148*mist*(.24+.76*intensity))
    const haze=veilMaterial.uniforms
    haze.density.value=(.12*intensity**2+mist*(.08+.66*intensity))*(reduced?.62:1)
    haze.time.value=reduced?0:clock
    veil.visible=haze.density.value>.015
    if(!reduced){
      bins.fill(-1)
      for(let j=0;j<total;j++){
        const b=drops[j]
        if(!b.r)continue
        const cell=clamp(Math.floor(b.x*25),0,24)+25*clamp(Math.floor(b.y*25),0,24)
        links[j]=bins[cell];bins[cell]=j
      }
    }
    const dx=Math.min(1,1/aspect),dy=Math.min(1,aspect)
    u.light.value=clamp(.17+.82*env.day)
    let n=0
    for(let i=0;i<limit;i++){
      const d=drops[i],main=i<maxBeads
      if(i<total&&!d.r)land(d,!active||reduced,i>=count)
      if(!d.r)continue
      if(!reduced||i>=total)d.age+=step*(main&&i>=total?4:1)
      if(d.age>d.life||d.x<-.02||d.x>1.02||d.y<-.02||d.y>1.02){d.r=0;continue}
      if(main&&!reduced){
        // Surface tension pins small drops. Merged drops overcome it and
        // gravity draws them down until the slipstream drives them up/out.
        const slip=clamp((d.r*(1+air*2.5)-d.stick+air*air*.004)*155)
        const pressure=air*(.42+.58*air),relax=1-Math.exp(-step*10)
        const stream=pressure*(.78+d.r*39)
        d.vx+=((stream*((d.x-.5)*1.12-lateral*.25)+Math.sin(clock*4+d.phase)*.023+env.wind*.014)*slip-d.vx)*relax
        d.vy+=((stream*(.75+d.y*.62)-.037-d.r*6.7)*slip-d.vy)*relax
        if(slip>.1){
          const cx=Math.floor(d.x*25),cy=Math.floor(d.y*25)
          for(let row=Math.max(0,cy-1);row<=Math.min(24,cy+1);row++)
          for(let col=Math.max(0,cx-1);col<=Math.min(24,cx+1);col++)
          for(let j=bins[row*25+col];j>=0;j=links[j]){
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
        if(d.trail>d.r*2.2){leaveTrail(d);d.r*=.984;d.trail=0}
      }
      d.x+=d.vx*step*dx;d.y+=d.vy*step*dy
      const opacity=clamp(d.age*19)*clamp((d.life-d.age)*2.8)*d.strength*clamp(film*3.7)
      const radius=d.r*(1+.18*Math.exp(-d.age*22))
      beads.setXYZW(n,d.x,d.y,radius,opacity)
      flows.setXYZW(n,v>.01?d.vx/v:0,v>.01?d.vy/v:1,1+Math.min(1.85,v*1.86),d.phase)
      n++
    }
    // More flakes strike at speed. Larger clumps survive along the visor rim;
    // on the centreline airflow clears the driver's sight line sooner.
    const amount=Math.round(snowLimit*coating*(.68+.32*air))
    for(let i=0;i<snowLimit;i++){
      const d=snow[i]
      if(!d.life&&i<amount){
        d.x=random();d.y=random()
        const rim=Math.max(Math.abs(d.x-.5),Math.abs(d.y-.5))*2
        d.size=(.004+.025*random()**2)*(.39+.94*rim**2)*(.68+.55*coating)
        d.life=1.3+random()*3.1+rim*2.1;d.age=reduced?.35:0
        d.phase=-1-random()*42;d.rim=rim
      }
      if(!d.life)continue
      if(!reduced||i>=amount)d.age+=step*(i>=amount?5:1+air*(1-d.rim))
      if(d.age>=d.life){d.life=0;continue}
      const thaw=clamp((d.life-d.age)*.9)
      const opacity=clamp(d.age*8)*thaw*clamp(coating*4)*(.38+.51*d.rim)
      if(!reduced)d.y+=step*(air*air*.015-.012*(1-thaw))
      beads.setXYZW(n,d.x,d.y,d.size*(.63+.37*thaw),opacity)
      flows.setXYZW(n,0,1,1+.38*(1-thaw),d.phase)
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
  function dispose(){u.image.value?.dispose();geo.dispose();quad.dispose();material.dispose();veilMaterial.dispose()}
  return {update,render,clear,dispose,get active(){return active}}
}
