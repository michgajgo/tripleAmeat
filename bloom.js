import * as T from 'three'

// Glow for floodlights, brake lamps and the sun on wet paint. It reads the
// finished frame at quarter size, so the main pass keeps native MSAA.
export function makeBloom(){
  const camera=new T.Camera(),scene=new T.Scene()
  const triangle=new T.BufferGeometry()
  triangle.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
  const mesh=new T.Mesh(triangle);mesh.frustumCulled=false;scene.add(mesh)
  const vertexShader='varying vec2 tc;void main(){tc=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}'
  const pass=(fragmentShader,uniforms,extra)=>new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,depthTest:false,depthWrite:false,toneMapped:false,...extra})
  const texel={value:new T.Vector2()},image={value:null}
  const bright=pass(`uniform sampler2D image;uniform vec2 texel;varying vec2 tc;
    vec3 pick(vec2 o){
      vec3 c=texture2D(image,tc+o*texel).rgb;
      float peak=max(c.r,max(c.g,c.b)),knee=smoothstep(.86,1.,peak);
      return c*knee;
    }
    void main(){gl_FragColor=vec4((pick(vec2(-1.,-1.))+pick(vec2(1.,-1.))+pick(vec2(-1.,1.))+pick(vec2(1.,1.)))*.25,1.);}`,{image,texel})
  const source={value:null},step={value:new T.Vector2()}
  const blur=pass(`uniform sampler2D source;uniform vec2 step_;varying vec2 tc;
    void main(){
      vec3 c=texture2D(source,tc).rgb*.227;
      c+=(texture2D(source,tc+step_*1.385).rgb+texture2D(source,tc-step_*1.385).rgb)*.316;
      c+=(texture2D(source,tc+step_*3.231).rgb+texture2D(source,tc-step_*3.231).rgb)*.0703;
      gl_FragColor=vec4(c,1.);
    }`,{source,step_:step})
  const near={value:null},wide={value:null},gain={value:1}
  const mix=pass(`uniform sampler2D near,wide;uniform float gain;varying vec2 tc;
    void main(){gl_FragColor=vec4((texture2D(near,tc).rgb*.2+texture2D(wide,tc).rgb*.34)*gain,1.);}`,{near,wide,gain},
    {blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,transparent:true})
  let targets,width=0,height=0
  function resize(w,h){
    release();width=w;height=h
    image.value=new T.FramebufferTexture(w,h)
    image.value.minFilter=image.value.magFilter=T.LinearFilter
    texel.value.set(1/w,1/h)
    const make=k=>new T.WebGLRenderTarget(Math.max(1,w>>k),Math.max(1,h>>k),{depthBuffer:false})
    targets=[make(2),make(2),make(3),make(3)]
  }
  function release(){
    image.value?.dispose();image.value=null
    for(const target of targets||[])target.dispose()
    targets=null;width=height=0
  }
  function draw(renderer,material,target){
    mesh.material=material;renderer.setRenderTarget(target);renderer.render(scene,camera)
  }
  function spread(renderer,from,a,b){
    source.value=from.texture;step.value.set(1/a.width,0);draw(renderer,blur,a)
    source.value=a.texture;step.value.set(0,1/a.height);draw(renderer,blur,b)
  }
  function render(renderer,strength){
    const {width:w,height:h}=renderer.domElement
    if(w!==width||h!==height)resize(w,h)
    const auto=renderer.autoClear
    renderer.copyFramebufferToTexture(image.value)
    renderer.autoClear=false
    draw(renderer,bright,targets[0])
    spread(renderer,targets[0],targets[1],targets[0])
    spread(renderer,targets[0],targets[2],targets[3])
    near.value=targets[0].texture;wide.value=targets[3].texture;gain.value=strength
    draw(renderer,mix,null)
    renderer.autoClear=auto
  }
  return {render,dispose(){release();triangle.dispose();for(const m of [bright,blur,mix])m.dispose()}}
}
