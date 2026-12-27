import * as T from 'three'

// Only static scenery enters the wet-road projection (layer 1). Reproject
// between captures using world coordinates, so the reflection doesn't stick
// to the windscreen. The tangent plane follows elevation through each bend.
export function wetReflection(scene,uniforms,clip){
  const camera=new T.PerspectiveCamera(),projection=new T.Matrix4()
  const dir=new T.Vector3(),aim=new T.Vector3(),plane=new T.Plane()
  // Layer 1 holds the circuit and lamps, layer 4 the player's own car.
  camera.layers.set(1);camera.layers.enable(4)
  const map={value:null},enabled={value:0},capture={value:0}
  Object.assign(uniforms,{reflectedScene:map,reflectionMatrix:{value:projection},mirrorOn:enabled,mirrorPass:capture})
  const lastEye=new T.Vector3(),lastRotation=new T.Quaternion()
  let target,last=-Infinity,lastWet=0,lastFov=0
  function update(renderer,eye,p,normal,now,quality,reset,gap=quality===2?12:25){
    if(!quality||uniforms.wet.value<.038){
      enabled.value=0;last=-Infinity
      return
    }
    // Refresh the projection immediately on cuts and sharp turns. Keep the
    // cheaper cadence for gentle motion on touch devices.
    const wet=uniforms.wet.value
    const stable=Math.abs(wet-lastWet)<.065&&Math.abs(lastFov-eye.fov)<.8
    if(!reset&&stable&&now-last<gap&&lastEye.distanceToSquared(eye.position)<2.25&&Math.abs(eye.quaternion.dot(lastRotation))>.99994)return
    lastWet=wet;lastFov=eye.fov
    lastEye.copy(eye.position);lastRotation.copy(eye.quaternion)
    last=now
    const width=quality===2?640:320
    if(!target)target=new T.WebGLRenderTarget(width,width/2)
    else if(target.width!==width)target.setSize(width,width/2)
    eye.updateMatrixWorld()
    plane.setFromNormalAndCoplanarPoint(normal,p)
    camera.position.copy(eye.position).addScaledVector(normal,-2*plane.distanceToPoint(eye.position))
    camera.up.set(0,1,0).applyQuaternion(eye.quaternion).reflect(normal)
    eye.getWorldDirection(dir).reflect(normal)
    camera.lookAt(aim.copy(camera.position).add(dir))
    camera.aspect=eye.aspect;camera.fov=eye.fov+6;camera.far=150
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const previous=renderer.getRenderTarget(),alpha=renderer.getClearAlpha(),shadow=renderer.shadowMap.needsUpdate
    map.value=null;enabled.value=0;capture.value=1;clip(true)
    try{
      renderer.shadowMap.needsUpdate=false
      renderer.setRenderTarget(target);renderer.setClearAlpha(0)
      renderer.render(scene,camera)
    }finally{
      renderer.setRenderTarget(previous);renderer.setClearAlpha(alpha)
      renderer.shadowMap.needsUpdate=shadow;capture.value=0;clip(false)
    }
    map.value=target.texture;enabled.value=1
  }
  return {update,dispose(){target?.dispose()}}
}
