import * as T from 'three'
import {makeVisor} from './visor.js'
import {snowfall} from './snow-effects.js'
import {cloudUniforms,cloudPattern,cloudHeight,cloudSpread} from './clouds.js'

const skyVert=`varying vec3 vDir;
void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}`

const skyFrag=`uniform vec3 sunDir,sunColor,fogColor;
uniform float daylight,dusk,cloud,rain,night,uDetail,probe,rose;
varying vec3 vDir;
${cloudPattern}
float hash21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise2(vec2 p){return cloudNoise(p+vec2(18.5,9.25));}
float fbm(vec2 p){
  float v=0.,a=.5;
  for(int i=0;i<4;i++){v+=a*noise2(p);p=mat2(.8,.6,-.6,.8)*p*2.03+vec2(1.7,9.2);a*=.5;}
  return v*1.0667;
}
float fbmLow(vec2 p){return (noise2(p)+.5*noise2(mat2(.8,.6,-.6,.8)*p*2.03+vec2(1.7,9.2)))*.6667;}
void main(){
  vec3 dir=normalize(vDir);
  float h=clamp(dir.y,-1.,1.);
  float altitude=1.-exp(-max(0.,h)*2.65);
  vec3 day=mix(fogColor,vec3(.207,.426,.691),altitude);
  vec3 overcast=mix(fogColor,vec3(.335,.406,.515),altitude);
  day=mix(day,overcast,clamp(cloud*.84+rain*.25,0.,1.));
  vec3 nightCol=mix(vec3(.06,.085,.14),vec3(.022,.034,.064),clamp(h*1.6,0.,1.));
  // Stereographic projection avoids a seam or giant square stars overhead.
  vec2 field=dir.xz*113./max(.5,1.+h);
  float seed=hash21(floor(field));
  vec2 starOffset=fract(field)-.18-.64*fract(vec2(seed*517.,seed*137.));
  float star=step(.984,seed)*exp(-dot(starOffset,starOffset)*174.);
  nightCol+=star*vec3(.68,.8,1.)*smoothstep(.045,.34,h)*night*night*(1.-cloud);
  // Twilight: warm horizon, a cooler band overhead and a moon opposite the sun.
  float moon=max(0.,dot(dir,-sunDir));
  nightCol+=vec3(.79,.87,1.)*(smoothstep(.99994,.999974,moon)+.19*pow(moon,245.))*(1.-cloud);
  vec3 col=mix(nightCol,day,daylight);
  vec2 flatDir=normalize(vec2(dir.x,dir.z)+1e-5);
  vec2 sunFlat=normalize(vec2(sunDir.x,sunDir.z)+1e-5);
  float toward=max(0.,dot(flatDir,sunFlat));
  float horizon=pow(1.-max(h,0.),5.);
  float twilight=dusk*(1.-cloud*.8);
  // Four bands from the horizon to the zenith. The sun's side holds the
  // warm light, and the far side keeps the pink arch over the earth's shadow.
  vec3 ember=mix(vec3(1.,.735,.33),vec3(1.,.735,.62),rose);
  vec3 glow=mix(vec3(1.,.627,.319),vec3(.985,.51,.555),rose);
  vec3 veilCol=mix(vec3(.599,.509,.512),vec3(.715,.45,.655),rose);
  vec3 zenith=mix(vec3(.164,.284,.436),vec3(.27,.255,.55),rose);
  float side=toward*toward;
  vec3 far=mix(mix(vec3(.40,.38,.53),vec3(.47,.40,.62),rose),mix(vec3(.72,.47,.50),vec3(.83,.55,.65),rose),smoothstep(-.02,.11,h));
  vec3 near=mix(ember,glow,smoothstep(.0,.115,h));
  vec3 evening=mix(mix(far,glow,.24+.2*rose),near,clamp(.12+.88*side,0.,1.));
  evening=mix(evening,veilCol,smoothstep(.05,mix(.24,.40,side),h));
  evening=mix(evening,zenith,smoothstep(.16,.72,h));
  evening*=mix(.60,1.,smoothstep(-.16,.09,sunDir.y));
  float lit=smoothstep(0.,.55,dusk)*(1.-cloud*.72)*(1.-.6*rain);
  col=mix(col,evening,lit*.94);
  float sd=max(dot(dir,sunDir),0.);
  float clear=1.-cloud*.93;
  float disk=smoothstep(.99994,.999975,sd);
  float glare=.64*pow(sd,520.)+.29*pow(sd,37.)+.11*pow(sd,5.);
  // Low-angle Mie haze gathers around the solar azimuth, including in
  // the strip of sky between the halo and the upper visor.
  col+=vec3(.30,.184,.063)*twilight*horizon*(.21+.79*side);
  col+=vec3(.22,.124,.068)*daylight*clear*pow(sd,12.)*horizon;
  col+=sunColor*(disk*3.2+glare)*clear*smoothstep(-.025,.038,sunDir.y);
  // Two soft cloud layers drift with the wind on a sky plane above the camera.
  if(dir.y>.004&&cloud>.01){
    // The lower layer is the one that shades the circuit.
    vec2 cp=dir.xz/(dir.y+.105)+cameraPosition.xz/${cloudHeight.toFixed(1)};
    vec2 base=cp*${cloudSpread}-cloudWind;
    float c1=cloudLow(base);
    if(uDetail>.5)c1=.8*c1+.2*fbmLow(base*4.12+3.1);
    vec2 detail=cp*2.5-cloudWind*2.8+vec2(4.7,1.3);
    float c2=uDetail>.5?fbm(detail):fbmLow(detail);
    // Wispy upper deck and denser low cloud. Use the same density thresholds
    // as the light on the circuit, with finer erosion at the silhouette.
    vec2 jet=mat2(.94,.34,-.34,.94)*cp;
    float cirrus=fbmLow(jet*vec2(.86,5.4)+c2*.56-cloudWind*.46);
    float filament=noise2(jet*vec2(4.2,24.5)+cirrus*3.-cloudWind*.72);
    float veil=smoothstep(.43,.86,cirrus+.17*(filament-.5))*smoothstep(.01,.32,h)*clear;
    vec3 ice=mix(vec3(.89,.95,1.),mix(vec3(1.,.55,.32),vec3(1.,.57,.63),rose),dusk);
    col=mix(col,ice,veil*(.47+.19*dusk)*daylight);
    float tuft=fbmLow(detail*5.6+vec2(c2,c1)*3.4);
    float wisp=noise2(detail*31.+tuft*4.);
    // Billows build upwards from a shared condensation level. The wind
    // stretches their tops as they move across the horizon.
    float band=smoothstep(.025,.086,h)*(1.-smoothstep(.115,.36,h));
    float ridge=fbmLow(flatDir*10.+vec2(0.,h*13.)-cloudWind*.5+tuft*.66);
    float haze=clamp(.5+(ridge-.5)*2.+(tuft-.5)*.87+(wisp-.5)*.27,0.,1.);
    float cumulus=band*smoothstep(.38,.84,haze)*(1.-rain);
    vec3 lowSun=mix(vec3(.97,.975,1.),mix(vec3(1.,.64,.33),vec3(1.,.60,.66),rose),dusk);
    vec3 under=mix(vec3(.60,.70,.82),mix(vec3(.36,.27,.40),vec3(.45,.33,.58),rose),dusk);
    float highLight=clamp(.33+(h-.10)*3.+.45*(tuft-.5)+.16*toward,0.,1.);
    vec3 bank=mix(under,lowSun,highLight)+lowSun*(1.-haze)*.23;
    col=mix(col,bank,cumulus*daylight*clear);
    float shape=c1*.84+c2*.34+(tuft-.5)*.23+(wisp-.5)*.064;
    float cover=smoothstep(cloudEdge.x,cloudEdge.y,shape);
    float mask=cover*smoothstep(.0,.095,dir.y);
    // Sample the sunward edge of the density field for a bright rim and
    // self-shadowing. This uses the same low-frequency layer on mobile.
    float incident=cloudLow(base+sunFlat*.125);
    float rimSlope=(c2-.5)*.47+(tuft-.5)*.44+(wisp-.5)*.15;
    float relief=clamp((c1-incident)*4.2+rimSlope,-.59,.62);
    float lining=4.*cover*(1.-cover)*pow(sd,7.)*clear;
    vec3 crest=mix(vec3(1.,.99,.98),mix(vec3(1.,.63,.33),vec3(1.,.62,.66),rose),clamp(dusk*.95,0.,1.));
    crest=mix(crest,vec3(.42,.48,.57),clamp(cloud*.5+rain*.5,0.,1.));
    vec3 shade=mix(mix(vec3(.393,.485,.614),mix(vec3(.205,.248,.339),vec3(.47,.34,.57),rose),dusk),vec3(.14,.17,.24),clamp(cloud*.5+rain*.35,0.,1.));
    float topLight=smoothstep(.035,.36,h)*(.23+.15*sunDir.y);
    float sunSide=clamp(.48+.19*dot(dir,sunDir)+topLight+relief-.41*cover+.21*c2,0.,1.);
    vec3 cloudCol=mix(shade,crest,sunSide);
    cloudCol=mix(vec3(.052,.069,.108)+sunSide*vec3(.04,.046,.055),cloudCol,daylight);
    cloudCol+=sunColor*((1.-cover)*.16+lining*.75)*daylight;
    cloudCol+=mix(vec3(.30,.10,.03),vec3(.27,.07,.12),rose)*twilight*(.18+.82*toward)*(.73+.54*relief);
    cloudCol+=mix(vec3(.42,.17,.04),vec3(.36,.12,.17),rose)*twilight*(1.-cover)*(.25+.75*toward);
    cloudCol=mix(cloudCol,fogColor,rain*.19+.36*(1.-smoothstep(.014,.15,h)));
    col=mix(col,cloudCol,mask*mix(.88,1.,cloud));
  }
  col=mix(col,fogColor,(1.-smoothstep(-.035,.14,dir.y))*(.30+rain*.48));
  if(probe>.5){
    // Captured for reflections in linear light, where the sun outshines white.
    col=sRGBTransferEOTF(vec4(max(col,vec3(0.)),1.)).rgb;
    col+=sunColor*sunColor*(5.*smoothstep(.9965,.9992,sd)+.5*pow(sd,60.))*clear*smoothstep(-.025,.06,sunDir.y);
  }
  gl_FragColor=vec4(col,1.);
}`

// Rain drops are live 3D streaks, not 1px lines. Every drop is a camera-facing
// ribbon with its own fall speed, wind drift, width, length and brightness,
// wrapped in a volume that follows the camera. Two layers (far fine rain and
// near heavy drops) give real depth, and depth testing lets the car, halo and
// terrain hide drops correctly.
const rainVert=`uniform float uTime,uRain,uWind,uNear,uBox,uWidth,uLen,uSpeed,uDrift,uFall;
uniform vec3 uEye;
attribute vec2 aCorner;
attribute float aSeed;
varying vec2 vUv;
varying float vFade;
void main(){
  float seed=aSeed;
  float rate=mix(.78,1.23,seed);
  float fall=mix(6.7,10.4,uRain)*rate;
  vec2 wind=vec2(4.5,1.25)*(.62+.58*seed);
  vec2 drift=wind*uWind;
  vec2 sway=vec2(sin(uTime*1.8+seed*39.),cos(uTime*1.45+seed*23.))*(.21+.39*uWind);
  float H=26.;
  float span=uBox*2.;
  vec3 rel;
  rel.xz=mod(position.xz*span+wind*uDrift+sway-uEye.xz+uBox,span)-uBox;
  rel.y=mod(position.y*H-uFall*rate-uEye.y,H)-3.4;
  vec3 head=uEye+rel;
  float len=mix(.17,.57,uRain)*mix(.62,1.42,seed)*uLen;
  vec3 vel=vec3(drift.x,-fall,drift.y);
  vec3 tail=head-normalize(vel)*len;
  vec3 vHead=(viewMatrix*vec4(head,1.)).xyz;
  vec3 vTail=(viewMatrix*vec4(tail,1.)).xyz;
  vec3 axis=vTail-vHead;
  axis.z-=uSpeed*(.004+.003*seed);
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
  float density=1.-smoothstep(.04,.145,fract(seed*87.1)-mix(.32,1.,uRain));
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
  float a=across*streak*vFade*uAlpha*(.68+.32*streak);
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
    uniforms:{uTime:{value:0},uDrift:{value:0},uFall:{value:0},uSpeed:{value:0},uRain:{value:0},uWind:{value:.3},uEye:{value:new T.Vector3()},uNear:{value:near?1:0},uBox:{value:box},uWidth:{value:width},uLen:{value:len},uAlpha:{value:alpha},uTint:{value:new T.Vector3(.8,.88,.97)}},
    vertexShader:rainVert,fragmentShader:rainFrag})
  const mesh=new T.Mesh(geo,mat);mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=near?41:40
  scene.add(mesh)
  return {mesh,mat}
}

// Sky dome, rain and visor droplets use the same condition values as the terrain shader and lights.
// Small, generated studio-like sky for car paint and metal. The visible sky
// is animated separately; this map never contains photographed scenery.
function skyLighting(){
  const w=256,h=128,bytes=new Uint16Array(w*h*4)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const az=((x+.5)/w-.5)*Math.PI*2,el=((y+.5)/h-.5)*Math.PI
    const up=Math.sin(el),side=Math.cos(el)*Math.cos(az+.8)
    const sky=Math.max(0,up),base=.11+.34*Math.max(0,1-Math.abs(up-.1)*2)
    const horizon=Math.exp(-((up-.055)**2)*240)
    // High dynamic range horizon strips and alternating dark silhouettes
    // of armco, stands and tree breaks remain sharp in the clear coat.
    const strip=Math.exp(-((up-.32)**2)*1100)*(.18+.82*Math.max(0,Math.cos(az*4.))**2)
    const stand=up<.13+.038*Math.sin(az*13.)+.02*Math.cos(az*31.)&&up>-.035?.18:1
    const key=Math.max(0,side*.72+up*.69)
    const radiance=key**44*.8+key**430*7+strip*.96+.36*horizon
    const i=(y*w+x)*4
    for(let c=0;c<3;c++)bytes[i+c]=T.DataUtils.toHalfFloat((base+sky*(c===2?.42:c===1?.24:.13)+radiance)*stand)
    bytes[i+3]=T.DataUtils.toHalfFloat(1)
  }
  const map=new T.DataTexture(bytes,w,h,T.RGBAFormat,T.HalfFloatType)
  map.mapping=T.EquirectangularReflectionMapping
  map.minFilter=map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

export function makeAtmosphere(scene){
  scene.environment=skyLighting()
  const skyMat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,
    uniforms:{sunDir:{value:new T.Vector3(-.7,.65,.1)},sunColor:{value:new T.Vector3(1,.945,.867)},
      fogColor:{value:new T.Vector3(.74,.813,.87)},daylight:{value:1},dusk:{value:0},cloud:{value:0},rain:{value:0},night:{value:0},rose:{value:0},
      uDetail:{value:1},probe:{value:0},...cloudUniforms},
    vertexShader:skyVert,fragmentShader:skyFrag})
  const sky=new T.Mesh(new T.SphereGeometry(1,24,12),skyMat)
  // Draw at far depth after opaque scenery, so hidden sky pixels cost no cloud shading.
  sky.scale.setScalar(320);sky.renderOrder=10000;sky.frustumCulled=false;scene.add(sky)

  const rainLayers=[
    makeRainLayer(scene,2200,{box:33,width:.016,len:.83,near:false,alpha:.62},1337),
    makeRainLayer(scene,840,{box:12.5,width:.026,len:.91,near:true,alpha:.66},4243)
  ]
  const glass=makeVisor()
  const snow=snowfall(scene)
  const tint=new T.Vector3()
  let elapsed=0,drift=0,fall=0
  function update(env,cameraPosition,dt,visible=true,detail=1,inside=true,cover=0,reduced=false,car,wake=0){
    elapsed+=dt
    // Integrate velocity, not elapsed time times the *current* wind. A late
    // weather transition must not reverse falling rain.
    drift+=dt*env.wind*(1+.12*Math.sin(elapsed*.63))
    fall+=dt*(6.7+3.7*env.rain)
    const u=skyMat.uniforms
    u.uDetail.value=detail
    u.sunDir.value.set(env.sunDir[0],env.sunDir[1],env.sunDir[2])
    u.sunColor.value.set(env.sunColor[0],env.sunColor[1],env.sunColor[2])
    u.fogColor.value.set(env.fogColor[0],env.fogColor[1],env.fogColor[2])
    u.daylight.value=env.day;u.dusk.value=env.dusk;u.cloud.value=env.cloud;u.rain.value=env.rain;u.night.value=env.night;u.rose.value=env.rose||0
    sky.position.copy(cameraPosition);sky.visible=visible
    // Rotate the one cached sky probe instead of rebuilding PMREM for daylight.
    scene.environmentRotation.y=.8+Math.atan2(env.sunDir[2],env.sunDir[0])
    const day=Math.max(0,Math.min(1,env.day))
    tint.set(.5+.38*day+env.lamp*.1,.6+.33*day+env.lamp*.07,.74+.25*day+env.lamp*.03)
    const rainfall=env.rain*(1-cover),show=visible&&rainfall>.02
    for(const layer of rainLayers){
      const r=layer.mat.uniforms
      r.uDrift.value=drift;r.uFall.value=fall
      r.uSpeed.value=reduced?0:Math.abs(car?.speed||0);r.uTime.value=elapsed;r.uRain.value=rainfall;r.uWind.value=env.wind;r.uEye.value.copy(cameraPosition);r.uTint.value.copy(tint)
      layer.mesh.visible=show
    }
    snow(env,cameraPosition,visible?cover:1,elapsed,drift,Math.abs(car?.speed||0),detail)
    glass.update(env,dt,visible&&inside,cover,car?.speed??0,car?.load??0,reduced,wake,car?.accel||0)
  }
  return {update,sky,rain:rainLayers[0].mesh,glass,clear(){glass.clear()}}
}
