// Development only. Never build two graphics backends against the game canvas.
const status=document.querySelector('#status')
let renderer,device,closed=false
function fallback(){
  if(closed)return
  closed=true;renderer?.dispose();device?.destroy();location.replace('../?renderer=webgl2')
}
async function test(){
  if(!location.search.includes('webgpu=1')||!navigator.gpu)return fallback()
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'})
  if(!adapter||adapter.limits.maxTextureDimension2D<1024||!['rgba8unorm','bgra8unorm'].includes(navigator.gpu.getPreferredCanvasFormat()))return fallback()
  const [T,{uv,mix,vec3,wgslFn}]=await Promise.all([import('three/webgpu'),import('three/tsl')])
  device=await adapter.requestDevice();device.lost.then(fallback)
  renderer=new T.WebGPURenderer({device,antialias:true})
  await renderer.init()
  if(!renderer.backend.isWebGPUBackend)return fallback()
  renderer.setSize(768,432);document.body.append(renderer.domElement)
  const mask=wgslFn(`fn frost(p:vec2<f32>)->f32 {
    let d=abs(abs(p.x-0.5)-0.085);
    let grain=fract(sin(dot(floor(p*300.),vec2<f32>(91.2,37.1)))*4412.7);
    return smoothstep(0.01,0.06,d+grain*0.024)*(0.67+grain*0.25);
  }`)
  const mat=new T.MeshBasicNodeMaterial()
  mat.colorNode=mix(vec3(.035,.04,.046),vec3(.76,.83,.9),mask(uv()))
  const quad=new T.QuadMesh(mat)
  const start=performance.now();quad.render(renderer);await device.queue.onSubmittedWorkDone()
  status.textContent=`WebGPU · 눈길 재질 첫 프레임 ${(performance.now()-start).toFixed(1)} ms`
  window.addEventListener('pagehide',()=>{closed=true;mat.dispose();renderer.dispose();device.destroy()},{once:true})
}
test().catch(fallback)
