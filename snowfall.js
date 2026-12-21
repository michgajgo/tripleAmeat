import * as T from 'three'

// A world-anchored particle volume. One draw call, no per-flake CPU updates.
// Nearby clumps have a soft edge and fall faster than the distant powder.
export function snowfall(scene){
  const count=7800,positions=new Float32Array(count*3)
  let seed=7161
  for(let i=0;i<positions.length;i++){
    seed=seed*16807%2147483647;positions[i]=seed/2147483647
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(positions,3))
  const u={eye:{value:new T.Vector3()},seconds:{value:0},wind:{value:0},light:{value:1},strength:{value:0}}
  const mat=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,toneMapped:false,
    vertexShader:`uniform vec3 eye;
      uniform float seconds,wind,strength;
      varying float alpha,phase;
      void main(){
        float k=fract(position.y*57.3+position.x*37.5);
        float span=mix(26.,66.,step(.47,fract(k*15.73)));
        vec3 box=vec3(span,18.,span);
        vec3 p=position*box;
        phase=k*41.+seconds*(1.4+k);
        p+=vec3((.6+3.9*wind)*seconds+.52*sin(phase),-(.87+1.82*k)*seconds,
                wind*seconds*1.3+.4*cos(phase*.73));
        vec3 local=mod(p-eye+.5*box,box)-.5*box;
        vec4 view=viewMatrix*vec4(eye+local,1.);
        float z=max(.1,-view.z);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp((8.+23.*k*k)/z,1.32,12.);
        alpha=smoothstep(.42,1.5,z)*(1.-smoothstep(.33,.51,length(local.xz)/span))
             *(.5+.46*k)*(.77+.23*cos(phase))*smoothstep(.005,.19,strength);
      }`,
    fragmentShader:`uniform float light;
      varying float alpha,phase;
      void main(){
        vec2 q=gl_PointCoord-.5;
        float r=length(q)*2.;
        float a=(1.-smoothstep(.32,.99,r+.091*sin(phase+q.x*14.)*cos(q.y*13.)))*alpha;
        if(a<.018)discard;
        gl_FragColor=vec4(vec3(.89,.95,1.)*light,a);
      }`})
  const flakes=new T.Points(geo,mat)
  flakes.frustumCulled=false;flakes.renderOrder=40;flakes.visible=false;scene.add(flakes)
  return (env,eye,time,amount,detail,reduced)=>{
    flakes.visible=amount>.005
    if(!flakes.visible)return
    u.eye.value.copy(eye);u.strength.value=amount
    u.seconds.value=time*(reduced?.32:1);u.wind.value=env.wind
    u.light.value=.62+.38*env.day
    geo.setDrawRange(0,Math.round(count*amount*(detail?1:.78)))
  }
}
