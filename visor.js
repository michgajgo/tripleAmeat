import * as T from 'three'

// The visor samples the resolved 3D picture, before the HTML HUD. picture.js
// supplies the frame and its glow, so no copy of the canvas is ever taken.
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
  uniform sampler2D image,near,wide;
  uniform vec2 viewport;
  uniform float light,gain;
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
    // Reflected highlights follow the curvature of the moving bead.
    vec3 reflected=texture2D(image,uv+bend*1.34).rgb;
    // Thin flakes of brightness follow reflected sky and trackside lamps.
    // The water lens compresses the scene near the rim of the droplet.
    float edgeLight=smoothstep(.32,.86,r2);
    float brightness=dot(reflected,vec3(.2126,.7152,.0722));
    col=mix(col,soft,.24+edgeLight*.19);
    col=mix(col,reflected,.17*edgeLight);
    col+=reflected*smoothstep(.37,.98,brightness)*edgeLight*.23;
    if(gain>0.)col+=(texture2D(near,uv-bend).rgb*.2+texture2D(wide,uv-bend).rgb*.34)*gain;
    float rim=smoothstep(.34,.75,r2);
    float crown=clamp(.58+q.y*.78,0.,1.);
    col*=1.-rim*(.28+.54*crown);
    col+=vec3(.45,.55,.63)*(.2+.8*light)*(1.-crown)*smoothstep(.24,.59,r2)*(1.-smoothstep(.6,.88,r2));
    col+=vec3(.65,.79,.87)*(.18+.82*light)*(.12*sag+.28*rim*(1.-crown));
    vec2 a=(q-vec2(-.28,.44))*vec2(.74,1.18);
    float glint=exp(-dot(a,a)*30.);
    float crescent=exp(-abs(r2-.51)*16.)*smoothstep(.28,.67,q.y-q.x*.43);
    col+=vec3(.87,.94,1.)*(glint*.69+crescent*.54)*(.52+.48*light);
    col+=max(reflected-.48,vec3(0.))*(.15+.55*rim)*(1.-.55*light);
    float edge=max(.34,.84-2./max(1.,lens.z));
    gl_FragColor=vec4(col,lens.x*(1.-smoothstep(edge,.96,r2)));
  }`

const maxRain=252,maxBeads=maxRain+148,maxTrail=144,limit=maxBeads+maxTrail
const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x))

// Gap is signed along the racing surface, not a straight line through a bend.
export function wakeWater(gap,offset,speed,wet){
  if(gap<=2||gap>=48||speed<3||wet<.012)return 0
  const width=1.75+gap*.074
  return clamp((speed-3)/48)*Math.sqrt(wet)*clamp((48-gap)/37)*clamp(1-(offset/width)**2)
}

export function visorSnow(rate){return clamp((rate-.25)/.7)}
export function makeVisor(){
  const layer=new T.Scene(),camera=new T.Camera(),quad=new T.PlaneGeometry(2,2)
  const geo=new T.InstancedBufferGeometry()
  geo.setIndex(quad.index);geo.setAttribute('position',quad.attributes.position)
  const beads=new T.InstancedBufferAttribute(new Float32Array(limit*4),4).setUsage(T.DynamicDrawUsage)
  const flows=new T.InstancedBufferAttribute(new Float32Array(limit*4),4).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('bead',beads);geo.setAttribute('flow',flows)
  const u={image:{value:null},near:{value:null},wide:{value:null},gain:{value:0},viewport:{value:new T.Vector2()},light:{value:1}}
  const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:u,transparent:true,
    depthTest:false,depthWrite:false,toneMapped:false,fog:false})
  const screen=new T.Mesh(geo,material);screen.frustumCulled=false;layer.add(screen)
  // Mist scatters light in a broad central patch. Reuse the bead refraction
  // texture and let the spray fall away rapidly when pulling out of the wake.
  const veilMaterial=new T.ShaderMaterial({
    transparent:true,depthTest:false,depthWrite:false,toneMapped:false,
    uniforms:{image:u.image,near:u.near,wide:u.wide,gain:u.gain,viewport:u.viewport,light:u.light,density:{value:0},time:{value:0},frost:{value:0},flow:{value:0}},
    vertexShader:`varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 v;
    uniform sampler2D image,near,wide;
    uniform vec2 viewport;
    uniform float gain,light,density,time,frost,flow;
    float crystal(vec2 p){
      vec2 id=floor(p);float h=fract(sin(dot(id,vec2(13.42,83.7)))*17363.);
      vec2 q=fract(p)-.5+.42*(vec2(h,fract(h*19.))-.5);
      float arm=abs(cos(3.*atan(q.y,q.x)+h*11.));
      return smoothstep(.64,.93,h)*(1.-smoothstep(.045,.18+.12*arm,length(q)));
    }
    void main(){
      vec2 p=(v-vec2(.5,.51))*vec2(1.4,2.2);
      float a=density*(1.-smoothstep(.14,.86,length(p)));
      float ice=0.;
      if(frost>.001){
        vec2 t=v*vec2(58.,34.);
        float flakes=crystal(t)+.78*crystal(t*.42-vec2(0.,flow));
        float edge=smoothstep(.52,1.15,length(p)+.14*sin(23.*v.x+19.*v.y));
        ice=clamp(frost*(edge*(.32+.22*flakes)+flakes*(.09+.18*frost)),0.,.72);
        a=min(.84,a+ice);
      }
      if(a<.004)discard;
      float wave=sin(86.*v.x+14.*v.y-time*3.)*cos(68.*v.y-5.*time);
      vec2 d=vec2(1.9+.74*wave,2.8-.48*wave)*min(viewport.x,viewport.y)/640./viewport;
      vec3 soft=(texture2D(image,v+d).rgb+texture2D(image,v-d).rgb+
        texture2D(image,v+vec2(d.x,-d.y)).rgb+texture2D(image,v+vec2(-d.x,d.y)).rgb)*.25;
      if(gain>0.)soft+=(texture2D(near,v).rgb*.2+texture2D(wide,v).rgb*.34)*gain;
      gl_FragColor=vec4(mix(soft,vec3(.79,.87,.97)*light,.41+.045*wave+ice*.59),a);
    }`
  })
  const veil=new T.Mesh(quad,veilMaterial)
  veil.frustumCulled=false;veil.renderOrder=-1;layer.add(veil)
  // Nearby beads alone can merge. Bins are wider than two maximum radii.
  const bins=new Int16Array(25*25),links=new Int16Array(maxBeads)
  const drops=Array.from({length:limit},()=>({r:0}))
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
  let frost=0,visible=false
  function clear(){
    frost=0;veil.visible=false
    if(active)for(const d of drops)d.r=0
    active=false;film=mist=0;geo.instanceCount=0
  }
  function update(env,dt,inside,cover,speed,lateral,reduced,wake=0,accel=0){
    visible=inside
    const air=reduced?0:clamp(Math.abs(speed)/97)
    const step=clamp(dt,0,.09)
    const snow=visorSnow(env.snowRate||0)*(1-cover)
    const target=clamp(snow*(.68+air*.21+env.wind*.13+wake*.27))
    frost+=(target-frost)*-Math.expm1(-step*(target>frost?.77:.29+air*.4+Math.max(0,env.airTemp||0)*.04))
    const rain=clamp(env.rain*(1-cover)+frost*.12)
    mist+=(clamp(wake)*(1-cover)-mist)*(1-Math.exp(-step*(wake>mist?13:5)))
    const water=clamp(rain+mist+frost*.35)
    if(!active&&water<.015)return
    clock+=step
    film=Math.max(water,film-step*(.54+air*.81))
    if(film<.008){clear();return}
    const intensity=clamp((rain-.23)/.77)
    const count=Math.round((166+86*air)*rain),total=count+Math.round(148*mist*(.24+.76*intensity))
    const haze=veilMaterial.uniforms
    haze.frost.value=frost
    if(!reduced)haze.flow.value+=step*frost*(.04+.32*air+.009*Math.max(0,accel))
    haze.density.value=(.12*intensity**2+mist*(.08+.66*intensity))*(reduced?.62:1)
    haze.time.value=reduced?0:clock
    veil.visible=haze.density.value>.015||frost>.012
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
    geo.instanceCount=n;beads.needsUpdate=flows.needsUpdate=true;active=true
  }
  const wet=()=>visible&&active&&(geo.instanceCount>0||veil.visible)
  function render(renderer,frame,near,wide,gain){
    const {width,height}=renderer.domElement
    aspect=width/height;u.viewport.value.set(width,height)
    u.image.value=frame;u.near.value=near;u.wide.value=wide;u.gain.value=gain
    const auto=renderer.autoClear
    renderer.autoClear=false;renderer.render(layer,camera);renderer.autoClear=auto
  }
  function dispose(){geo.dispose();quad.dispose();material.dispose();veilMaterial.dispose()}
  return {update,render,clear,dispose,get active(){return active},get wet(){return wet()}}
}
