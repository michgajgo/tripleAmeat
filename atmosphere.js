import * as THREE from 'three'
import {WEATHER} from './conditions.js'

// Sky dome: day/dusk/night gradient, sun glow, stars and two procedural
// cloud layers that drift with time and wind, blended by the current weather.
export function makeAtmosphere(scene,skyTexture){
  const elapsed=Math.random()*90
  const skyMat=new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,depthTest:false,fog:false,
    uniforms:{
      skyMap:{value:skyTexture},daylight:{value:1},dusk:{value:0},cloud:{value:.2},rain:{value:0},night:{value:0},
      uTime:{value:0},uWind:{value:.3},uDetail:{value:1}},
    vertexShader:`
      varying vec3 vDir;
      void main(){
        vDir=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      }`,
    fragmentShader:`
      precision highp float;
      uniform sampler2D skyMap;
      uniform float daylight,dusk,cloud,rain,night,uTime,uWind,uDetail;
      varying vec3 vDir;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise2(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      float fbm(vec2 p){
        float v=0.,a=.5;
        for(int i=0;i<4;i++){v+=a*noise2(p);p=mat2(.8,.6,-.6,.8)*p*2.03+vec2(1.7,9.2);a*=.5;}
        return v*1.0667;
      }
      float fbmLow(vec2 p){return (noise2(p)+.5*noise2(mat2(.8,.6,-.6,.8)*p*2.03+vec2(1.7,9.2)))*.6667;}
      void main(){
        vec3 dir=normalize(vDir);
        vec2 uv=vec2(atan(dir.x,-dir.z)*.15915+.5,dir.y*.5+.5);
        vec3 c=texture2D(skyMap,uv).rgb*(1.-cloud*.94);
        c*=mix(vec3(1.),vec3(.20,.27,.42),night*.75);
        c+=vec3(1.,.33,.12)*dusk*exp(-abs(dir.y)*7.5)*.4;
        float sdp=max(dot(dir,normalize(vec3(.38,.32,.24))),0.);
        c+=vec3(1.,.9,.68)*pow(sdp,220.)*2.4*daylight*(1.-cloud*.92)*(1.-rain*.85);
        c+=vec3(1.,.8,.6)*pow(sdp,12.)*.16*daylight*(1.-cloud*.6);
        if(dir.y>.004&&cloud>.01){
          vec2 cp=dir.xz/(dir.y+.19);
          float wind=elapsed*uWind;
          vec2 drift=vec2(wind*.021+sin(elapsed*.017)*.06,wind*.008+cos(elapsed*.013)*.05);
          float c1=uDetail>.5?fbm(cp*.52+drift):fbmLow(cp*.52+drift);
          float c2=uDetail>.5?fbm(cp*1.22-drift*.62+vec2(4.7,1.3)):fbmLow(cp*1.22-drift*.62+vec2(4.7,1.3));
          float shape=c1*.85+c2*.42;
          float edge=mix(1.13,.50,cloud);
          float dens=smoothstep(edge,edge+.24,shape);
          float lit=smoothstep(.42,.70,c1);
          vec3 base=mix(vec3(.22,.25,.31),vec3(1.),lit);
          base=mix(base,base*vec3(.55,.61,.72),rain*.85);
          base=mix(base,vec3(.96,.62,.44),dusk*.45*(1.-lit*.4));
          base=mix(base,base*vec3(.13,.15,.21),night*.72);
          base+=vec3(1.,.9,.68)*pow(sdp,6.)*.3*daylight*(1.-rain*.7);
          float fade=smoothstep(.004,.05,dir.y);
          c=mix(c,base,dens*fade*mix(.38,.95,cloud));
        }
        if(night>.01&&dir.y>.02){
          vec2 st=dir.xz/(dir.y+.35)*48.;
          vec2 id=floor(st),f=fract(st);
          float h=hash(id);
          vec2 o=.25+.5*vec2(fract(h*17.3),fract(h*29.1));
          float star=smoothstep(.075,0.,length(f-o))*step(.972,h);
          c+=vec3(.88,.93,1.)*star*night*(1.-cloud*.88)*smoothstep(.02,.25,dir.y)*1.1;
        }
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`})
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(900,32,16),skyMat)
  mesh.renderOrder=-1000;mesh.frustumCulled=false;scene.add(mesh)
  scene.fog=new THREE.FogExp2(0x9fb6c9,.00042)
  const bg=new THREE.Color()
  function update(env,cameraPosition,dt,visible=true,detail=1){
    elapsed+=dt
    const u=skyMat.uniforms
    u.uDetail.value=detail
    u.daylight.value=env.daylight;u.dusk.value=env.dusk;u.cloud.value=env.cloud;u.rain.value=env.rain;u.night.value=env.night
    u.uTime.value=elapsed
    mesh.visible=visible
    if(!visible)return
    mesh.position.copy(cameraPosition)
    const d=env.daylight,dk=env.dusk,n=env.night
    const day=bg.setRGB(.62,.72,.80),duskC=new THREE.Color(.95,.5,.32),nightC=new THREE.Color(.015,.022,.045)
    const fog=new THREE.Color().copy(nightC).lerp(day,Math.max(0,d)).lerp(duskC,dk*.5)
    fog.multiplyScalar(1-env.cloud*.28).lerp(new THREE.Color(.52,.56,.6),env.rain*.35)
    scene.fog.color.copy(fog)
    scene.fog.density=.00042+env.rain*.00095+env.cloud*.00018
  }
  return {update,mesh,material:skyMat}
}
