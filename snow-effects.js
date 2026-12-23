import * as T from 'three'

// Stationary world-space seeds wrap at the fringe of two camera-centred
// volumes. Only the vertex stage integrates the fall, gust and flutter.
export function snowfall(scene){
  const count=4608,xyz=new Float32Array(count*3),geometry=new T.BufferGeometry()
  let seed=753
  for(let i=0;i<xyz.length;i++)xyz[i]=(seed=seed*16807%2147483647)/2147483647
  geometry.setAttribute('position',new T.BufferAttribute(xyz,3))
  const u={eye:{value:new T.Vector3()},motion:{value:new T.Vector3()},sun:{value:1},rate:{value:0}}
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:u,
    vertexShader:`uniform vec3 eye,motion;uniform float rate;varying float opacity,spin;
    void main(){
      float size=position.z<.32?17.:52.;
      vec3 start=vec3(position.xy,fract(position.z*17.))*size;
      spin=start.z*9.+motion.x*(.6+position.y);
      vec3 travel=vec3(motion.y*(3.+position.x)+.42*cos(spin),-motion.x*(1.18+position.x*1.13),.23*sin(spin)+motion.y*.7);
      vec3 delta=mod(start+travel-eye+size*.5,size)-size*.5;
      vec4 view=viewMatrix*vec4(eye+delta,1.);
      gl_Position=projectionMatrix*view;
      gl_PointSize=clamp((8.+position.y*18.)/max(.3,-view.z),1.25,9.);
      opacity=rate*smoothstep(.55,1.65,-view.z)*(1.-smoothstep(.36,.5,length(delta)/size))*(.54+.35*position.x);
    }`,
    fragmentShader:`uniform float sun;uniform vec3 motion;varying float opacity,spin;
    void main(){
      vec2 p=gl_PointCoord-.5;float c=cos(spin),s=sin(spin);
      p=mat2(c,s,-s,c)*p;p.x*=1.+.57*abs(c)+motion.z*.003;
      float a=opacity*(1.-smoothstep(.17,.49,length(p)));
      gl_FragColor=vec4(vec3(.88,.94,1.)*sun,a);
    }`})
  const cloud=new T.Points(geometry,mat);cloud.frustumCulled=false;cloud.visible=false;cloud.renderOrder=6;scene.add(cloud)
  return (env,eye,cover,elapsed,drift,speed,detail)=>{
    const amount=env.snowRate*(1-cover)
    cloud.visible=amount>.005
    if(!cloud.visible)return
    geometry.setDrawRange(0,Math.round((detail===1?count:2304)*Math.sqrt(amount)))
    u.eye.value.copy(eye);u.motion.value.set(elapsed,drift,speed)
    u.sun.value=.67+.31*env.day;u.rate.value=.44+.56*amount
  }
}
