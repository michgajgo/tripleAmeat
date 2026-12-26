import * as T from 'three'
import {cloudUniforms,cloudPattern} from './clouds.js'

// Leave a dry opening below grade at the same coordinates as the quay cutout.
// This avoids discarding fragments across the whole open-water surface.
function seaPlane(cutout){
  if(!cutout)return new T.PlaneGeometry(2800,2800)
  const [x0,x1,z0,z1]=cutout,plane=new T.PlaneGeometry(2800,2800,3,3)
  const xs=[-1400,x0-380,x1-380,1400],ys=[1400,-z0,-z1,-1400]
  for(let i=0;i<16;i++)plane.attributes.position.setXYZ(i,xs[i%4],ys[i>>2],0)
  const indices=Array.from(plane.index.array)
  indices.splice(4*6,6)
  plane.setIndex(indices)
  return plane
}

// Three drifting wave layers bend one lookup of the sky.
// shore holds how close the nearest quay is, for the paler shallows.
export function makeSea(shared,noise,tint,height,shore,cutout){
  const pick=['fogColor','skyTint','sunDir','lightLevel','sunPower','uTime','uRain','haze','rainFog','skyCube','cubeOn','uLamp',...Object.keys(cloudUniforms)]
  const uniforms=Object.fromEntries(pick.map(key=>[key,shared[key]]))
  uniforms.tint={value:new T.Color(tint)};uniforms.shore={value:shore.texture};uniforms.reach={value:shore.reach}
  const mesh=new T.Mesh(seaPlane(cutout),new T.ShaderMaterial({uniforms,
    vertexShader:'varying vec3 world;void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}',
    fragmentShader:`
      uniform vec3 fogColor,skyTint,sunDir,tint;
      uniform float lightLevel,sunPower,uTime,uRain,haze,rainFog,cubeOn,uLamp;
      uniform sampler2D shore;uniform vec4 reach;
      uniform samplerCube skyCube;
      varying vec3 world;
      ${noise}
      ${cloudPattern}
      vec2 slope(vec2 p,float t){
        const float e=.35;
        float h=noise2(p+t);
        return vec2(noise2(p+t+vec2(e,0.))-h,noise2(p+t+vec2(0.,e))-h)/e;
      }
      void main(){
        vec3 eye=world-cameraPosition;float dist=length(eye);vec3 dir=eye/dist;
        vec2 p=world.xz;
        float calm=1./(1.+dist*.011);
        vec2 g=slope(p*.13,uTime*.21)*.55+slope(p.yx*.47+7.,-uTime*.44)*.36*calm+slope(p*1.7+3.,uTime*.83)*.24*calm*calm;
        vec3 n=normalize(vec3(-g.x*.34,1.,-g.y*.34));
        vec3 d=reflect(dir,n);d.y=abs(d.y)+.01;
        float fresnel=.025+.975*pow(1.-max(0.,dot(n,-dir)),5.);
        vec3 sky=mix(fogColor,vec3(.15,.39,.7)*skyTint*lightLevel,smoothstep(0.,.65,d.y));
        if(cubeOn>.5)sky=mix(sky,sRGBTransferOETF(vec4(min(textureLod(skyCube,d,2.2).rgb,vec3(1.)),1.)).rgb,.7);
        float shade=cloudShade(p),sun=sunPower*(1.-.86*shade);
        // The bed shows through where the quay wall is close and the view steep.
        float shallow=texture2D(shore,(p-reach.xy)*reach.zw).r*(1.-smoothstep(.1,.75,fresnel));
        vec3 deep=mix(tint,tint*1.5+vec3(.03,.12,.1),shallow)*skyTint*lightLevel*(.62+.55*noise2(p*.021+uTime*.01));
        deep*=mix(1.,.76,shade);
        // Light scattered through the steep faces of the small waves.
        deep+=vec3(.05,.2,.19)*lightLevel*clamp(dot(g,sunDir.xz)*.9+.1,0.,.5)*sun;
        vec3 col=mix(deep,sky,fresnel*.94);
        float glint=pow(max(0.,dot(d,sunDir)),340.)*1.9+pow(max(0.,dot(d,sunDir)),38.)*.17;
        col+=vec3(1.,.87,.66)*glint*sun;
        // Lamps and windows along the far quay. Waves tilt mostly toward the
        // eye, so each light is drawn out into one long, broken streak.
        if(uLamp>.02){
          vec2 from=p-vec2(380.,0.),way=normalize(dir.xz+g*.045);
          float along=dot(from,way),far=-along+sqrt(max(0.,along*along-dot(from,from)+640000.));
          float turn=atan(from.y+way.y*far,from.x+way.x*far)*46.,cell=floor(turn),lamp=hash21(vec2(cell,3.7));
          float across=abs(fract(turn)-.5+(lamp-.5)*.5),low=max(0.,-dir.y);
          float streak=exp(-across*across*190.)*step(.42,lamp)*smoothstep(.0,.006,low)*exp(-low*(5.+9.*lamp));
          float broken=smoothstep(.28,.72,noise2(vec2(cell*7.+turn*2.,dist*.16-uTime*1.1))+.8*g.y);
          col+=mix(vec3(1.,.72,.4),vec3(.78,.88,1.),step(.8,lamp))*streak*broken*uLamp*(.75-.5*smoothstep(.2,.8,lightLevel));
        }
        col+=vec3(.55,.62,.68)*uRain*step(.93,noise2(p*7.+uTime*3.))*calm*.35;
        float fog=1.-exp(-dist*dist*(haze*.35+rainFog*rainFog));
        col=mix(col,fogColor,fog);
        gl_FragColor=vec4(sRGBTransferEOTF(vec4(max(col,vec3(0.)),1.)).rgb,1.);
        #include <colorspace_fragment>
      }`}))
  mesh.rotation.x=-Math.PI/2;mesh.position.set(380,height,0)
  // Seen by the live reflection capture, never by the wet-road mirror.
  mesh.layers.enable(3)
  return mesh
}
