import * as T from 'three'

// One small cube around the car holds the passing stands, trees, kerbs and
// sky. Its faces refresh in turn, so a frame never pays for more than one.
// Paint, carbon, mirrors and window panes all read the same picture.
const shared={liveCube:{value:null},liveOn:{value:0},liveGain:{value:1},liveLod:{value:7}}
const lookup=T.ShaderChunk.envmap_physical_pars_fragment.replace('return envMapColor.rgb * envMapIntensity;',`
  vec3 baked=envMapColor.rgb*envMapIntensity;
  float follow=liveOn*(1.-smoothstep(.5,.82,roughness));
  if(follow<=0.)return baked;
  vec3 live=textureLod(liveCube,reflectVec,liveLod*roughness*(1.7-.7*roughness)).rgb*liveGain;
  // Black lacquer reads neutral under a blue sky. Keep half of its colour.
  live=mix(vec3(dot(live,vec3(.2126,.7152,.0722))),live,.42);
  // Keep a little of the soft key light so dark carbon retains its shape.
  return mix(baked,live+baked*.42,follow);`)

const hooked=new WeakSet()
export function reflective(root){
  root.traverse(o=>{
    for(const m of [o.material].flat()){
      if(!m?.isMeshStandardMaterial||hooked.has(m))continue
      hooked.add(m)
      const before=m.onBeforeCompile,key='live|'+before.toString()
      m.onBeforeCompile=(shader,renderer)=>{
        before.call(m,shader,renderer)
        Object.assign(shader.uniforms,shared)
        shader.fragmentShader='uniform samplerCube liveCube;\nuniform float liveOn,liveGain,liveLod;\n'+
          shader.fragmentShader.replace('#include <envmap_physical_pars_fragment>',lookup)
      }
      m.customProgramCacheKey=()=>key
    }
  })
}

export function liveReflections(renderer,scene,uniforms,sky){
  let target,rig,size=0,face=0,last=-Infinity
  const at=new T.Vector3(Infinity,0,0),place=new T.Vector3()
  const float=renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float')
  sky.layers.enable(3)
  function off(){
    shared.liveOn.value=uniforms.cubeOn.value=0;at.x=Infinity
  }
  function allocate(next){
    target?.dispose();size=next
    target=new T.WebGLCubeRenderTarget(size,{type:float?T.HalfFloatType:T.UnsignedByteType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
    rig=new T.CubeCamera(.5,240,target)
    rig.coordinateSystem=renderer.coordinateSystem;rig.updateCoordinateSystem()
    rig.layers.set(1);rig.layers.enable(3)
    shared.liveLod.value=Math.log2(size)-1
    at.x=Infinity
  }
  // Quality 0 is off, 1 a compact cube a few times a second, 2 every frame.
  // A longer gap keeps the cube's size: resizing one draws six faces at once.
  function update(position,now,quality,night,gap=quality===2?7:30){
    if(!quality)return off(),false
    const wanted=quality===2?256:128
    if(size!==wanted)allocate(wanted)
    const jump=!(at.distanceToSquared(position)<2500)
    if(!jump&&now-last<gap)return false
    last=now
    rig.position.copy(position);rig.position.y+=.9;rig.updateMatrixWorld()
    const previous=renderer.getRenderTarget(),shadow=renderer.shadowMap.needsUpdate,mirror=uniforms.mirrorOn.value
    // Never sample the texture that is being drawn.
    shared.liveCube.value=uniforms.skyCube.value=null
    shared.liveOn.value=uniforms.cubeOn.value=uniforms.mirrorOn.value=0
    sky.material.uniforms.probe.value=1
    const visible=sky.visible;place.copy(sky.position)
    sky.position.copy(rig.position);sky.visible=true
    renderer.shadowMap.needsUpdate=false
    try{
      for(let i=jump?0:face;;i++){
        // Blur levels only follow a complete turn around the car.
        target.texture.generateMipmaps=i===5
        renderer.setRenderTarget(target,i);renderer.render(scene,rig.children[i])
        if(!jump||i===5)break
      }
    }finally{
      renderer.setRenderTarget(previous);renderer.shadowMap.needsUpdate=shadow
      uniforms.mirrorOn.value=mirror;sky.material.uniforms.probe.value=0
      sky.position.copy(place);sky.visible=visible
    }
    face=jump?0:(face+1)%6
    if(jump||!face)at.copy(position)
    shared.liveCube.value=uniforms.skyCube.value=target.texture
    shared.liveOn.value=uniforms.cubeOn.value=1
    shared.liveGain.value=.92+1.1*night
    return true
  }
  return {update,dispose(){target?.dispose()}}
}
