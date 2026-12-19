import * as T from 'three'

const skyVert=`varying vec3 vDir;
void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}`

const skyFrag=`uniform vec3 sunDir,sunColor,fogColor;
uniform float daylight,dusk,cloud,rain,night,uTime,uWind,uDetail;
varying vec3 vDir;
float hash21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise2(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  float a=hash21(i),b=hash21(i+vec2(1.,0.)),c=hash21(i+vec2(0.,1.)),d=hash21(i+vec2(1.,1.));
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
float fbm(vec2 p){
  float v=0.,a=.5;
  for(int i=0;i<4;i++){v+=a*noise2(p);p=mat2(.8,.6,-.6,.8)*p*2.03+vec2(1.7,9.2);a*=.5;}
  return v*1.0667;
}
float fbmLow(vec2 p){return (noise2(p)+.5*noise2(mat2(.8,.6,-.6,.8)*p*2.03+vec2(1.7,9.2)))*.6667;}
void main(){
  vec3 dir=normalize(vDir);
  float h=clamp(dir.y,-1.,1.);
  float altitude=smoothstep(-.04,.84,h);
  vec3 day=mix(fogColor,vec3(.26,.55,.85),altitude);
  vec3 overcast=mix(fogColor,vec3(.41,.48,.58),altitude);
  day=mix(day,overcast,clamp(cloud*.84+rain*.25,0.,1.));
  vec3 nightCol=mix(vec3(.06,.085,.14),vec3(.022,.034,.064),clamp(h*1.6,0.,1.));
  float star=step(.9985,hash21(floor(dir.xz*210.)+floor(dir.y*210.)))*smoothstep(.02,.22,h)*night*(1.-cloud);
  nightCol+=star*vec3(.85,.9,1.);
  vec3 col=mix(nightCol,day,daylight);
  vec2 flatDir=normalize(vec2(dir.x,dir.z)+1e-5);
  vec2 sunFlat=normalize(vec2(sunDir.x,sunDir.z)+1e-5);
  float toward=max(0.,dot(flatDir,sunFlat));
  float horizon=pow(1.-max(h,0.),5.);
  col+=vec3(1.,.40,.11)*dusk*horizon*(.28+.6*toward)*(1.-cloud*.8);
  col+=vec3(.55,.18,.08)*dusk*horizon*.35*(1.-cloud*.6);
  float sd=max(dot(dir,sunDir),0.);
  float clear=1.-cloud*.93;
  col+=sunColor*(pow(sd,1800.)*4.+pow(sd,60.)*.32+pow(sd,8.)*.06)*clear*smoothstep(-.05,.06,sunDir.y);
  // Two soft cloud layers drift with the wind on a sky plane above the camera.
  if(dir.y>.004&&cloud>.01){
    vec2 cp=dir.xz/max(dir.y+.17,.05);
    vec2 drift=vec2(uTime*(.024+.052*uWind),uTime*.012*(1.+uWind));
    float c1=uDetail>.5?fbm(cp*.52+drift):fbmLow(cp*.52+drift);
    float c2=uDetail>.5?fbm(cp*1.22-drift*.62+vec2(4.7,1.3)):fbmLow(cp*1.22-drift*.62+vec2(4.7,1.3));
    float shape=c1*.85+c2*.42;
    float cover=smoothstep(.885-.42*cloud,1.19-.38*cloud,shape);
    float mask=cover*smoothstep(.0,.11,dir.y);
    vec3 lit=mix(vec3(.93,.95,1.),sunColor,clamp(dusk*.85,0.,1.));
    lit=mix(lit,vec3(.42,.48,.57),clamp(cloud*.5+rain*.5,0.,1.));
    vec3 shade=mix(vec3(.56,.63,.76),vec3(.14,.17,.24),clamp(cloud*.5+rain*.35,0.,1.));
    float sunSide=clamp(dot(normalize(vec3(cp*.35,1.)),sunDir)*.5+.55,0.,1.);
    vec3 cloudCol=mix(shade,lit,sunSide*.85+shape*.2);
    cloudCol=mix(vec3(.055,.072,.112),cloudCol,daylight);
    cloudCol=mix(cloudCol,fogColor,rain*.35);
    col=mix(col,cloudCol,mask*mix(.62,1.,cloud));
  }
  col=mix(col,fogColor,(1.-smoothstep(-.035,.14,dir.y))*(.30+rain*.48));
  gl_FragColor=vec4(col,1.);
}`

// Rain drops are live 3D streaks, not 1px lines. Every drop is a camera-facing
// ribbon with its own fall speed, wind drift, width, length and brightness,
// wrapped in a volume that follows the camera. Two layers (far fine rain and
// near heavy drops) give real depth, and depth testing lets the car, halo and
// terrain hide drops correctly.
const rainVert=`uniform float uTime,uRain,uWind,uNear,uBox,uWidth,uLen;
uniform vec3 uEye;
attribute vec2 aCorner;
attribute float aSeed;
varying vec2 vUv;
varying float vFade;
void main(){
  float seed=aSeed;
  float fall=mix(8.5,16.,uRain)*mix(.74,1.32,seed);
  float gust=uWind*(.62+.58*seed);
  vec2 drift=vec2(4.5*gust+sin(uTime*1.8+seed*39.)*(.32+.85*uWind),1.25*gust+cos(uTime*1.45+seed*23.)*(.2+.5*uWind));
  float H=26.;
  float span=uBox*2.;
  float t=uTime*mix(.92,1.08,seed);
  vec3 rel;
  rel.x=mod(position.x*span+drift.x*t-uEye.x+uBox,span)-uBox;
  rel.z=mod(position.z*span+drift.y*t-uEye.z+uBox,span)-uBox;
  rel.y=mod(position.y*H-fall*t,H)-3.4;
  vec3 head=uEye+rel;
  float len=mix(.36,1.22,uRain)*mix(.62,1.42,seed)*uLen;
  vec3 vel=vec3(drift.x,-fall,drift.y);
  vec3 tail=head-normalize(vel)*len;
  vec3 vHead=(viewMatrix*vec4(head,1.)).xyz;
  vec3 vTail=(viewMatrix*vec4(tail,1.)).xyz;
  vec3 axis=vTail-vHead;
  float al=max(length(axis),1e-4);
  axis/=al;
  vec3 normal=normalize(vHead);
  vec3 side=normalize(cross(axis,normal));
  float depth=max(.05,-vHead.z);
  float px=depth*.00115;
  float width=max(uWidth*mix(.55,1.4,seed),px*(uNear>.5?1.7:1.05));
  vec3 view=vHead+axis*(aCorner.y*al)+side*(aCorner.x*width*.5);
  gl_Position=projectionMatrix*vec4(view,1.);
  vUv=vec2(aCorner.x*.5+.5,aCorner.y);
  float nearFade=smoothstep(.55,2.2,depth);
  float farFade=1.-smoothstep(uBox*1.05,uBox*1.7,depth);
  float density=step(seed,mix(.42,1.,clamp(uRain*1.15,0.,1.)));
  vFade=nearFade*farFade*density*smoothstep(.02,.34,uRain)*mix(.5,1.,fract(seed*17.31));
}`
const rainFrag=`uniform vec3 uTint;
uniform float uAlpha,uNear;
varying vec2 vUv;
varying float vFade;
void main(){
  float x=abs(vUv.x*2.-1.);
  float across=pow(max(0.,1.-x*x),1.4);
  float along=clamp(vUv.y,0.,1.);
  float streak=pow(1.-along,1.7);
  float a=across*streak*vFade*uAlpha;
  if(a<.004)discard;
  vec3 col=uTint*(uNear>.5?1.06:1.);
  gl_FragColor=vec4(col,a);
}`

function makeRainLayer(scene,drops,{box,width,len,near,alpha},seed0){
  let seed=seed0
  const rand=()=>{seed=seed*16807%2147483647;return seed/2147483647}
  const pos=new Float32Array(drops*4*3),corner=new Float32Array(drops*4*2),seeds=new Float32Array(drops*4),index=new Uint32Array(drops*6)
  const cx=[-1,1,1,-1],cy=[0,0,1,1]
  for(let i=0;i<drops;i++){
    const ox=rand(),oy=rand(),oz=rand(),sd=rand()
    for(let k=0;k<4;k++){
      const v=i*4+k
      pos[v*3]=ox;pos[v*3+1]=oy;pos[v*3+2]=oz
      corner[v*2]=cx[k];corner[v*2+1]=cy[k];seeds[v]=sd
    }
    const b=i*4
    index.set([b,b+1,b+2,b,b+2,b+3],i*6)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(pos,3))
  geo.setAttribute('aCorner',new T.BufferAttribute(corner,2))
  geo.setAttribute('aSeed',new T.BufferAttribute(seeds,1))
  geo.setIndex(new T.BufferAttribute(index,1))
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,depthTest:true,fog:false,side:T.DoubleSide,
    uniforms:{uTime:{value:0},uRain:{value:0},uWind:{value:.3},uEye:{value:new T.Vector3()},uNear:{value:near?1:0},uBox:{value:box},uWidth:{value:width},uLen:{value:len},uAlpha:{value:alpha},uTint:{value:new T.Vector3(.8,.88,.97)}},
    vertexShader:rainVert,fragmentShader:rainFrag})
  const mesh=new T.Mesh(geo,mat);mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=near?41:40
  scene.add(mesh)
  return {mesh,mat}
}

// Lens droplets: a light 2D overlay of water beads that gather and slide on
// the visor, drawn on a capped-resolution canvas below all game controls.
function makeGlass(){
  if(typeof document==='undefined')return null
  const host=document.getElementById('race')||document.body
  const canvas=document.createElement('canvas')
  canvas.className='rain-glass';canvas.setAttribute('aria-hidden','true')
  host.appendChild(canvas)
  const ctx=canvas.getContext('2d')
  const sprite=document.createElement('canvas');sprite.width=sprite.height=64
  const sg=sprite.getContext('2d')
  const body=sg.createRadialGradient(26,22,2,32,32,30)
  body.addColorStop(0,'rgba(255,255,255,.58)')
  body.addColorStop(.3,'rgba(196,220,248,.22)')
  body.addColorStop(.78,'rgba(104,134,176,.36)')
  body.addColorStop(1,'rgba(72,98,136,0)')
  sg.fillStyle=body;sg.beginPath();sg.arc(32,32,30,0,Math.PI*2);sg.fill()
  const bounce=sg.createLinearGradient(12,44,50,20)
  bounce.addColorStop(0,'rgba(130,176,230,0)');bounce.addColorStop(.5,'rgba(190,222,255,.34)');bounce.addColorStop(1,'rgba(255,255,255,0)')
  sg.fillStyle=bounce;sg.beginPath();sg.arc(33,34,22,0,Math.PI*2);sg.fill()
  const glint=sg.createRadialGradient(23,19,0,23,19,9)
  glint.addColorStop(0,'rgba(255,255,255,.96)');glint.addColorStop(1,'rgba(255,255,255,0)')
  sg.fillStyle=glint;sg.fillRect(0,0,64,64)
  let seed=91,beads=[],trails=[],W=0,H=0,acc=0,time=0
  const rand=()=>{seed=seed*16807%2147483647;return seed/2147483647}
  const spawn=(initial=false)=>{
    const sliding=rand()<.42
    const r=(sliding?.006:.0025)+rand()*(sliding?.009:.005)
    return {x:rand(),y:initial?rand():-r*2-rand()*.15,r,vy:sliding?.04+rand()*.105:rand()*.004,vx:(rand()-.5)*(sliding?.03:.007),ph:rand()*6.283,wob:.6+rand()*1.5,life:initial?rand()*4:0,max:4+rand()*6,slide:sliding,leak:0}
  }
  const seedBeads=()=>{beads=Array.from({length:26},()=>spawn(true));trails=[]}
  const update=(env,dt,visible,amount=1)=>{
    const level=visible?Math.max(0,Math.min(1,(env.rain-.06)/.5))*.95*amount:0
    canvas.style.opacity=level.toFixed(3)
    if(level<=.01){
      if(W&&H){ctx.clearRect(0,0,W,H)}
      return
    }
    const cw=canvas.clientWidth,ch=canvas.clientHeight
    if(!cw||!ch)return
    const scale=Math.min(1,900/cw)
    const nw=Math.round(cw*scale),nh=Math.round(ch*scale)
    if(nw!==W||nh!==H){W=canvas.width=nw;H=canvas.height=nh;seedBeads()}
    acc+=dt
    if(acc<1/30)return
    const step=Math.min(.08,acc);acc=0;time+=step
    const minDim=Math.min(W,H),rate=.5+.8*level
    for(let i=0;i<beads.length;i++){
      const b=beads[i]
      b.life+=step
      b.y+=(b.vy*rate)*step
      b.x+=(b.vx+Math.sin(time*b.wob+b.ph)*.006)*step
      if(b.slide){
        b.leak+=b.vy*rate*step
        if(b.leak>.018&&trails.length<120){
          b.leak=0
          trails.push({x:b.x+(rand()-.5)*b.r*1.6,y:b.y-b.r*.6,r:b.r*(.16+rand()*.22),life:0,max:.5+rand()*.9})
        }
      }
      if(b.life>b.max||b.y>1.08||b.x<-.06||b.x>1.06)beads[i]=spawn()
    }
    for(let i=trails.length-1;i>=0;i--){trails[i].life+=step;if(trails[i].life>trails[i].max)trails.splice(i,1)}
    ctx.clearRect(0,0,W,H)
    ctx.globalAlpha=1
    for(const t of trails){
      const a=(1-t.life/t.max)*.42*level,size=t.r*minDim*2.4
      ctx.globalAlpha=a
      ctx.drawImage(sprite,t.x*W-size/2,t.y*H-size/2,size,size)
    }
    for(const b of beads){
      const fade=Math.min(1,b.life/.5)*Math.min(1,Math.max(0,(b.max-b.life)/.7))
      if(fade<=.01)continue
      const size=b.r*minDim*2.5
      ctx.globalAlpha=fade*.62*level
      ctx.drawImage(sprite,b.x*W-size/2,b.y*H-size/2,size,size)
    }
    ctx.globalAlpha=1
  }
  const clear=()=>{canvas.style.opacity='0';if(W&&H)ctx.clearRect(0,0,W,H)}
  return {update,clear}
}

// Sky dome, rain and visor droplets use the same condition values as the terrain shader and lights.
// Small, generated studio-like sky for car paint and metal. The visible sky
// is animated separately; this map never contains photographed scenery.
function skyLighting(){
  const w=128,h=64,bytes=new Uint8Array(w*h*4)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const az=((x+.5)/w-.5)*Math.PI*2,el=((y+.5)/h-.5)*Math.PI
    const up=Math.sin(el),side=Math.cos(el)*Math.cos(az+.8)
    const sky=Math.max(0,up),base=.11+.34*Math.max(0,1-Math.abs(up-.1)*2)
    const horizon=Math.exp(-((up-.055)**2)*240)
    const softbox=Math.max(0,side*.72+up*.69)**38*.51+.17*horizon
    const i=(y*w+x)*4
    bytes[i]=255*Math.min(1,base+sky*.13+softbox)
    bytes[i+1]=255*Math.min(1,base+sky*.23+softbox)
    bytes[i+2]=255*Math.min(1,base+sky*.4+softbox)
    bytes[i+3]=255
  }
  const map=new T.DataTexture(bytes,w,h)
  map.mapping=T.EquirectangularReflectionMapping
  map.minFilter=map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

export function makeAtmosphere(scene){
  scene.environment=skyLighting()
  const skyMat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,
    uniforms:{sunDir:{value:new T.Vector3(-.7,.65,.1)},sunColor:{value:new T.Vector3(1,.945,.867)},
      fogColor:{value:new T.Vector3(.74,.813,.87)},daylight:{value:1},dusk:{value:0},cloud:{value:0},rain:{value:0},night:{value:0},
      uTime:{value:0},uWind:{value:.3},uDetail:{value:1}},
    vertexShader:skyVert,fragmentShader:skyFrag})
  const sky=new T.Mesh(new T.SphereGeometry(1,24,12),skyMat)
  // Draw at far depth after opaque scenery, so hidden sky pixels cost no cloud shading.
  sky.scale.setScalar(320);sky.renderOrder=10000;sky.frustumCulled=false;scene.add(sky)

  const rainLayers=[
    makeRainLayer(scene,1500,{box:36,width:.021,len:.9,near:false,alpha:.62},1337),
    makeRainLayer(scene,520,{box:12.5,width:.055,len:1.05,near:true,alpha:.8},4243)
  ]
  const glass=makeGlass()
  const tint=new T.Vector3()
  let elapsed=0,glassAmount=1
  function update(env,cameraPosition,dt,visible=true,detail=1,visor=1,cover=0,reduced=false){
    elapsed+=dt
    const u=skyMat.uniforms
    u.uDetail.value=detail
    u.sunDir.value.set(env.sunDir[0],env.sunDir[1],env.sunDir[2])
    u.sunColor.value.set(env.sunColor[0],env.sunColor[1],env.sunColor[2])
    u.fogColor.value.set(env.fogColor[0],env.fogColor[1],env.fogColor[2])
    u.daylight.value=env.day;u.dusk.value=env.dusk;u.cloud.value=env.cloud;u.rain.value=env.rain;u.night.value=env.night
    u.uTime.value=reduced?0:elapsed;u.uWind.value=env.wind
    sky.position.copy(cameraPosition);sky.visible=visible
    // Rotate the one cached sky probe instead of rebuilding PMREM for daylight.
    scene.environmentRotation.y=.8+Math.atan2(env.sunDir[2],env.sunDir[0])
    const day=Math.max(0,Math.min(1,env.day))
    tint.set(.5+.38*day+env.lamp*.1,.6+.33*day+env.lamp*.07,.74+.25*day+env.lamp*.03)
    const rainfall=env.rain*(1-cover),show=visible&&rainfall>.02
    for(const layer of rainLayers){
      const r=layer.mat.uniforms
      r.uTime.value=elapsed;r.uRain.value=rainfall;r.uWind.value=env.wind;r.uEye.value.copy(cameraPosition);r.uTint.value.copy(tint)
      layer.mesh.visible=show
    }
    if(visor!==glassAmount)glassAmount=visor
    glass?.update(env,dt,show,glassAmount*(1-cover))
  }
  const clear=()=>glass?.clear()
  return {update,sky,rain:rainLayers[0].mesh,clear}
}
