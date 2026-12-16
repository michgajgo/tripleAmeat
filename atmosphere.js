import * as T from 'three'

const skyVert=`varying vec3 vDir;
void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`

const skyFrag=`uniform sampler2D sky;
uniform vec3 sunDir,sunColor;
uniform float daylight,dusk,cloud,rain,night;
varying vec3 vDir;
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
void main(){
  vec3 dir=normalize(vDir);
  float h=clamp(dir.y,-1.,1.);
  vec2 uv=vec2(atan(dir.z,dir.x)*.15915494+.5,asin(h)*.31830989+.5);
  vec3 day=pow(max(texture2D(sky,uv).rgb,0.),vec3(.4545));
  float gray=dot(day,vec3(.3,.59,.11));
  day=mix(day,gray*vec3(.82,.87,.94)+.04,cloud*.8);
  day=mix(day,vec3(.30,.35,.42)+.10*max(0.,h),rain*.35);
  vec3 nightCol=mix(vec3(.03,.045,.08),vec3(.008,.012,.03),clamp(h*1.6,0.,1.));
  float star=step(.9985,hash(floor(dir*420.)))*smoothstep(.02,.22,h)*night*(1.-cloud);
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
  col+=sunColor*(pow(sd,1800.)*4.+pow(sd,60.)*.32)*clear*smoothstep(-.05,.06,sunDir.y);
  gl_FragColor=vec4(col,1.);
}`

const rainVert=`attribute float aEnd;
uniform float uTime,uRain,uWind;
uniform vec3 uEye;
varying float vFade;
void main(){
  float y=mod(position.y-uTime*(1.1+uRain*.55),1.);
  float h=y*30.-3.;
  vec3 p=vec3(position.x+h*uWind*.34,h,position.z+h*uWind*.12);
  float len=.4+.85*uRain;
  p+=aEnd*vec3(-uWind*.34*len,len,-uWind*.12*len);
  vec3 world=uEye+p;
  vFade=smoothstep(0.,.06,y)*(1.-smoothstep(.86,1.,y))*uRain;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`
const rainFrag=`varying float vFade;
void main(){gl_FragColor=vec4(.72,.80,.92,vFade*.46);}`

// Sky dome and rain use the same condition values as the terrain shader and lights.
export function makeAtmosphere(scene,skyTexture){
  const skyMat=new T.ShaderMaterial({side:T.BackSide,depthTest:false,depthWrite:false,fog:false,
    uniforms:{sky:{value:skyTexture},sunDir:{value:new T.Vector3(-.7,.65,.1)},sunColor:{value:new T.Vector3(1,.945,.867)},
      daylight:{value:1},dusk:{value:0},cloud:{value:0},rain:{value:0},night:{value:0}},
    vertexShader:skyVert,fragmentShader:skyFrag})
  const sky=new T.Mesh(new T.SphereGeometry(1,48,24),skyMat)
  sky.scale.setScalar(320);sky.renderOrder=-1000;sky.frustumCulled=false;scene.add(sky)

  const drops=2200,pos=new Float32Array(drops*6),end=new Float32Array(drops*2)
  let seed=1337
  const rand=()=>{seed=seed*16807%2147483647;return seed/2147483647}
  for(let i=0;i<drops;i++){
    const x=(rand()-.5)*56,z=(rand()-.5)*56,y=rand()
    for(let k=0;k<2;k++){
      const v=i*2+k;pos[v*3]=x;pos[v*3+1]=y;pos[v*3+2]=z;end[v]=k
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(pos,3))
  geo.setAttribute('aEnd',new T.BufferAttribute(end,1))
  const rainMat=new T.ShaderMaterial({transparent:true,depthWrite:false,fog:false,
    uniforms:{uTime:{value:0},uRain:{value:0},uWind:{value:.3},uEye:{value:new T.Vector3()}},
    vertexShader:rainVert,fragmentShader:rainFrag})
  const rain=new T.LineSegments(geo,rainMat);rain.frustumCulled=false;rain.visible=false;rain.renderOrder=40;scene.add(rain)

  let elapsed=0
  function update(env,cameraPosition,dt,visible=true){
    elapsed+=dt
    const u=skyMat.uniforms
    u.sunDir.value.set(env.sunDir[0],env.sunDir[1],env.sunDir[2])
    u.sunColor.value.set(env.sunColor[0],env.sunColor[1],env.sunColor[2])
    u.daylight.value=env.day;u.dusk.value=env.dusk;u.cloud.value=env.cloud;u.rain.value=env.rain;u.night.value=env.night
    sky.position.copy(cameraPosition);sky.visible=visible
    const r=rainMat.uniforms
    r.uTime.value=elapsed;r.uRain.value=env.rain;r.uWind.value=env.wind;r.uEye.value.copy(cameraPosition)
    rain.visible=visible&&env.rain>.02
  }
  return {update,sky,rain}
}
