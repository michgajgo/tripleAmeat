import {Matrix4,ShaderMaterial,Vector2,WebGLRenderTarget} from 'three'

// Resolve in display colour, before bloom, rain on the glass and the DOM HUD.
// Alpha carries logarithmic eye depth for rejecting newly uncovered pixels.
const vertexShader=`varying vec2 tc;
void main(){tc=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`
const fragmentShader=`
varying vec2 tc;
uniform sampler2D source,depthMap,history;
uniform vec2 invSize,jitter,clipRange;
uniform mat4 previousFromClip;
uniform float confidence,sharpness,blur;
float distanceAt(float depth){
  return clipRange.x*clipRange.y/max(.0001,clipRange.y-depth*(clipRange.y-clipRange.x));
}
void main(){
  vec2 uv=tc+jitter;
  float depth=texture2D(depthMap,uv).r;
  float z=distanceAt(depth);
  // Reconstruct homogeneous clip coordinates, not NDC. Otherwise prior.w
  // would be a depth ratio near 1, rejecting even stationary scenery.
  vec4 prior=previousFromClip*(vec4(uv*2.-1.,depth*2.-1.,1.)*z);
  vec2 back=.5+.5*prior.xy/max(.00001,prior.w);
  vec2 ix=vec2(invSize.x,0.),iy=vec2(0.,invSize.y);
  vec3 c=texture2D(source,uv).rgb;
  vec3 n=texture2D(source,uv+iy).rgb,s=texture2D(source,uv-iy).rgb;
  vec3 w=texture2D(source,uv-ix).rgb,e=texture2D(source,uv+ix).rgb;
  vec3 lo=min(c,min(min(n,s),min(w,e))),hi=max(c,max(max(n,s),max(w,e)));
  vec3 mean=(n+s+w+e)*.25;
  vec3 detail=clamp(c+(c-mean)*sharpness,lo-.016,hi+.016);
  float logFar=log2(1.+clipRange.y);
  if(confidence>0.&&prior.w>0.&&all(greaterThan(back,vec2(0.)))&&all(lessThan(back,vec2(1.)))){
    vec4 old=texture2D(history,back);
    float error=abs(old.a-log2(1.+prior.w)/logFar);
    vec3 clamped=clamp(old.rgb,lo,hi);
    float reject=smoothstep(.003,.015,error);
    float reactive=smoothstep(.09,.42,length(c-old.rgb));
    vec2 velocity=back-tc;
    float travel=length(velocity/invSize);
    // Camera-space surfaces (wheel and visor frame) and moving cars shouldn't
    // gather the scenery behind them. Prefer the current colour at edges.
    float trust=(1.-reject)*(1.-reactive)*smoothstep(1.25,4.,z)*(1.-smoothstep(16.,90.,travel));
    detail=mix(detail,clamped,confidence*trust);
    if(blur>0.&&travel>1.&&z>4.){
      vec2 stepUV=velocity*min(.12,2.4/travel);
      vec3 taps=texture2D(source,uv+stepUV).rgb+texture2D(source,uv-stepUV).rgb;
      detail=mix(detail,clamp(.5*taps,lo,hi),blur*.31*(1.-reject));
    }
  }
  gl_FragColor=vec4(detail,log2(z+1.)/logFar);
}`

function halton(i,base){
  let f=1,v=0
  while(i){f/=base;v+=f*(i%base);i=Math.floor(i/base)}
  return v-.5
}

export function temporalResolve(){
  const u={source:{value:null},depthMap:{value:null},history:{value:null},
    invSize:{value:new Vector2()},jitter:{value:new Vector2()},clipRange:{value:new Vector2()},
    previousFromClip:{value:new Matrix4()},confidence:{value:0},sharpness:{value:0},blur:{value:0}}
  const material=new ShaderMaterial({vertexShader,fragmentShader,uniforms:u,depthWrite:false,depthTest:false,toneMapped:false})
  const previous=new Matrix4(),projection=new Matrix4(),inverse=new Matrix4()
  const buffers=[0,1].map(()=>new WebGLRenderTarget(1,1,{depthBuffer:false}))
  let frame=0
  function draw(renderer,world,eye,target,mesh,scene,camera,settings){
    const {width,height}=renderer.domElement
    if(width!==buffers[0].width||height!==buffers[0].height||settings.cut){
      for(const b of buffers)b.setSize(width,height)
      frame=0
    }
    const index=frame%8+1,back=buffers[frame%2],out=buffers[(frame+1)%2]
    const offset=u.jitter.value.set(halton(index,2)/target.width,halton(index,3)/target.height)
    projection.copy(eye.projectionMatrix)
    eye.projectionMatrix.elements[8]-=2*offset.x;eye.projectionMatrix.elements[9]-=2*offset.y
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
    renderer.setRenderTarget(target)
    try{
      renderer.render(world,eye)
      inverse.multiplyMatrices(eye.matrixWorld,eye.projectionMatrixInverse)
      u.previousFromClip.value.multiplyMatrices(previous,inverse)
      previous.multiplyMatrices(projection,eye.matrixWorldInverse)
    }finally{
      eye.projectionMatrix.copy(projection);eye.projectionMatrixInverse.copy(projection).invert()
      renderer.setRenderTarget(null)
    }
    u.source.value=target.texture;u.depthMap.value=target.depthTexture;u.history.value=back.texture
    u.invSize.value.set(1/target.width,1/target.height);u.clipRange.value.set(eye.near,eye.far)
    u.confidence.value=frame ? .72-.43*settings.reactive : 0
    u.sharpness.value=settings.sharpness;u.blur.value=Number(settings.blur)
    mesh.material=material
    renderer.setRenderTarget(out)
    try{renderer.render(scene,camera)}finally{renderer.setRenderTarget(null)}
    frame++
    return out.texture
  }
  return {draw,dispose(){material.dispose();for(const b of buffers)b.dispose()}}
}
