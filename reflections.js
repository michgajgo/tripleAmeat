import * as T from 'three'

// One small cube around the car holds the passing stands, trees, kerbs and
// sky. Refresh one or two faces per frame, even when entering a tunnel.
// Paint, carbon, mirrors and window panes all read the same picture.
const shared={liveCube:{value:null},liveOn:{value:0},liveGain:{value:1},liveLod:{value:7},
  liveCentre:{value:new T.Vector3()},liveRadius:{value:18}}
const lookup=T.ShaderChunk.envmap_physical_pars_fragment.replace('return envMapColor.rgb * envMapIntensity;',`
  vec3 baked=envMapColor.rgb*envMapIntensity*panelGain;
  float follow=liveOn*(1.-smoothstep(.32,.74,roughness));
  if(follow<=0.)return baked;
  // Nearby barriers slide across the nose and the sidepods at different
  // angles. Project onto a local sphere; sky and distant cars stay at infinity.
  vec3 local=cameraPosition-liveCentre-(vec4(vViewPosition,0.)*viewMatrix).xyz;
  float falloff=(1.-smoothstep(3.6,6.,length(local)))*(1.-smoothstep(.12,.72,abs(reflectVec.y)));
  float along=dot(local,reflectVec);
  float hit=sqrt(max(.01,liveRadius*liveRadius-dot(local,local)+along*along))-along;
  vec3 ray=mix(reflectVec,(local+reflectVec*hit)/liveRadius,falloff);
  // Leave the narrow clearcoat lobe sharp. The base paint and exposed
  // carbon sample softer levels of the same linear-light capture.
  float lod=liveLod*roughness*(1.+.45*smoothstep(.08,.4,roughness));
  vec3 live=textureLod(liveCube,ray,lod).rgb*liveGain*panelGain;
  float lum=dot(live,vec3(.2126,.7152,.0722));
  live=mix(vec3(lum),live,mix(.78,.46,smoothstep(.08,.48,roughness)));
  return mix(baked,live+baked*.24,follow);`)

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
        // With a scene environment Three supplies just the scene's gain.
        // Restore the per-panel response, including the changing film of water.
        shader.uniforms.panelGain={get value(){return m.envMap?1:m.envMapIntensity}}
        shader.fragmentShader='uniform samplerCube liveCube;\nuniform vec3 liveCentre;\nuniform float liveOn,liveGain,liveLod,liveRadius,panelGain;\n'+
          shader.fragmentShader.replace('#include <envmap_physical_pars_fragment>',lookup)
      }
      m.customProgramCacheKey=()=>key
    }
  })
}

export function liveReflections(renderer,scene,uniforms,sky){
  let target,rig,size=0,face=0,filled=0,last=-Infinity,cover=0,brightness=0
  const at=new T.Vector3(Infinity,0,0),place=new T.Vector3()
  const float=renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float')
  sky.layers.enable(3)
  function off(){
    shared.liveOn.value=uniforms.cubeOn.value=0
  }
  function allocate(next){
    target?.dispose();size=next
    target=new T.WebGLCubeRenderTarget(size,{type:float?T.HalfFloatType:T.UnsignedByteType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
    rig=new T.CubeCamera(.5,240,target)
    rig.coordinateSystem=renderer.coordinateSystem;rig.updateCoordinateSystem()
    rig.layers.set(1);rig.layers.enable(3)
    shared.liveLod.value=Math.log2(size)-1
    at.x=Infinity;filled=face=0
  }
  // The cube keeps its size during transient load. Publish filtered levels
  // after each batch so even rough paint responds to the current frame.
  const order=[0,1,4,5,2,3]
  function update(position,now,quality,night,gap=quality===2?7:15,tunnel=0,light=1,paused=false){
    if(!quality)return off(),false
    const wanted=quality===2?256:128
    if(size!==wanted)allocate(wanted)
    shared.liveCentre.value.copy(position);shared.liveCentre.value.y+=.9
    shared.liveRadius.value=18-12*tunnel
    const travel=at.distanceToSquared(position)
    const jump=!(travel<2500)
    const portal=(tunnel>=.5)!==(cover>=.5)
    const changed=Math.abs(light-brightness)>.18
    if(jump)face=filled=0
    // Never publish unfilled cube faces. A brief load spike freezes a
    // complete probe in place, without reallocating or invalidating it.
    if(paused){
      if(jump||portal||changed)off()
      return false
    }
    if(filled===6&&!portal&&!changed&&travel<2.25&&now-last<gap){
      shared.liveOn.value=uniforms.cubeOn.value=1
      return false
    }
    const count=quality===2&&(travel>.36||portal||changed||filled<6)?2:1
    cover=tunnel;brightness=light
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
      for(let i=0;i<count;i++){
        const side=order[(face+i)%6]
        target.texture.generateMipmaps=i===count-1
        renderer.setRenderTarget(target,side);renderer.render(scene,rig.children[side])
      }
    }finally{
      renderer.setRenderTarget(previous);renderer.shadowMap.needsUpdate=shadow
      uniforms.mirrorOn.value=mirror;sky.material.uniforms.probe.value=0
      sky.position.copy(place);sky.visible=visible
    }
    face=(face+count)%6
    filled=Math.min(6,filled+count)
    at.copy(position)
    shared.liveCube.value=uniforms.skyCube.value=target.texture
    shared.liveOn.value=uniforms.cubeOn.value=Number(filled===6)
    shared.liveGain.value=1.13+.88*night
    return true
  }
  return {update,dispose(){target?.dispose()}}
}
