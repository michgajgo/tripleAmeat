import * as T from 'three'
import {landscape} from './scenery.js'
import {at,clamp,bend} from './track.js'
import {makeCar} from './car.js'
import {advance,step,newCar} from './drive.js'
import {motor,quiet} from './audio.js'

export async function createGame(view,options,events){
  const renderer=new T.WebGLRenderer({antialias:options.quality==='high',powerPreference:'high-performance',canvas:view.canvas})
  const gl=renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info')
  const software=debug&&/SwiftShader|llvmpipe|software/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  const camera=new T.PerspectiveCamera(66,1,.08,810),scene=new T.Scene()
  const sun=new T.DirectionalLight(0xffedd5,2.5);sun.position.set(.55,.45,-.8)
  scene.add(new T.HemisphereLight(0xe8f1ff,0x877566,1.5),sun)
  const worker=new Worker(new URL('./chunks.js',import.meta.url),{type:'module'})
  const chunks=await Promise.race([landscape(scene,worker,software),new Promise((_,reject)=>{worker.onerror=reject})])
  const car=makeCar();scene.add(car)
  let c=newCar(),running=false,raf=0,previous=0,acc=0,frames=0,period=0,fps=0,res=1,gamepad,buttons=[],dirty=true,lastCamera
  worker.addEventListener('message',()=>{dirty=true})
  const keys=new Set(),touches=new Map(),input={steer:0,gas:0,brake:0}
  const action={KeyA:'left',KeyD:'right',ArrowLeft:'left',ArrowRight:'right',ArrowUp:'gas',KeyW:'gas',ArrowDown:'brake',KeyS:'brake',Space:'brake'}
  const reset=()=>{keys.clear();touches.clear();view.root.querySelectorAll('.held').forEach(el=>el.classList.remove('held'))}
  function resize(){
    const w=innerWidth,h=innerHeight
    const ratio=options.quality==='auto'?Math.min(devicePixelRatio,1.4)*res:options.quality==='high'?Math.min(devicePixelRatio,2):.73
    dirty=true
    renderer.setPixelRatio(ratio);renderer.setSize(w,h,false)
    camera.aspect=w/h;camera.far=options.quality==='low'?425:775;camera.updateProjectionMatrix()
    view.fps.hidden=!options.meter
  }
  function gamepadInput(){
    try{gamepad=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.connected)}catch{gamepad=null}
    if(!gamepad)return
    if(gamepad.buttons[9]?.pressed&&!buttons[9])events.pause()
    if(gamepad.buttons[3]?.pressed&&!buttons[3])events.camera()
    buttons=gamepad.buttons.map(b=>b.pressed)
  }
  function readInput(){
    gamepadInput()
    function pressed(id){return Number(keys.has(id)||Array.from(touches.values()).includes(id))}
    const axis=gamepad?.axes[0]??0
    input.steer=pressed('right')-pressed('left')||(Math.abs(axis)>.1?axis:0)
    input.gas=Math.max(pressed('gas'),gamepad?.buttons[7]?.value||0,gamepad?.buttons[0]?.value||0)
    input.brake=Math.max(pressed('brake'),gamepad?.buttons[6]?.value||0,gamepad?.buttons[1]?.value||0)
  }
  let vibration=0
  function pulse(force,duration){
    if(!options.haptic||performance.now()<vibration&&force<.85)return
    vibration=performance.now()+duration+45
    try{
      const rumble=gamepad?.vibrationActuator
      if(rumble?.playEffect)rumble.playEffect('dual-rumble',{duration,strongMagnitude:force,weakMagnitude:force*.83}).catch(()=>{})
      else navigator.vibrate?.(duration)
    }catch{/* Some embedded browsers restrict vibration. */}
  }
  window.addEventListener('keydown',e=>{
    if(!running||!action[e.code])return
    e.preventDefault();keys.add(action[e.code])
  })
  window.addEventListener('keyup',e=>keys.delete(action[e.code]))
  window.addEventListener('resize',resize)
  for(const el of view.root.querySelectorAll('[data-input]')){
    el.onpointerdown=e=>{
      e.preventDefault();el.setPointerCapture(e.pointerId);touches.set(e.pointerId,el.dataset.input);el.classList.add('held')
    }
    el.onlostpointercapture=el.onpointerup=el.onpointercancel=e=>{touches.delete(e.pointerId);el.classList.remove('held')}
  }
  const side=new T.Vector3(),front=new T.Vector3(),up=new T.Vector3(0,1,0),basis=new T.Matrix4()
  function draw(){
    const s=c.s,x=c.x,v=c.speed,follow=options.camera==='chase'
    const shake=reduced?0:(Math.sin(s*3.35)+Math.sin(s*2.5))*(c.rough?.023:.002)*v/50+c.impact*.14*Math.sin(s*1.7)
    chunks(s,software&&options.quality!=='high'?2:options.quality==='low'?3:5)
    const p=at(s,x,.035), q=at(s+2,x), b=at(s-2,x)
    front.subVectors(q,b).normalize().applyAxisAngle(up,-c.yaw)
    side.crossVectors(front,up).normalize()
    car.visible=follow
    if(follow){
      car.position.copy(p);car.quaternion.setFromRotationMatrix(basis.makeBasis(side,new T.Vector3().crossVectors(side,front),front.clone().negate()))
      car.brake(c.braking)
      camera.position.copy(at(s-6.8,x,2.54+shake));camera.lookAt(at(s+6.3,x,1.06))
    }else{
      camera.position.copy(p);camera.position.y+=1.04+shake
      const focus=at(s+8,x,1.02)
      focus.addScaledVector(side,Math.sin(c.yaw)*6)
      camera.lookAt(focus);camera.rotateX(-.047+(c.braking?-.015:0));camera.rotateZ(clamp(bend[Math.floor(s)]*v*v*.00094,-.042,.042))
    }
    camera.fov=(follow?55:68)+v*.067+Math.max(0,1.35-camera.aspect)*21
    camera.updateProjectionMatrix()
    if(dirty||v>0||lastCamera!==options.camera||c.impact>0||Math.abs(c.yaw)>.001){
      renderer.render(scene,camera);dirty=false;lastCamera=options.camera
    }
    view.frame.hidden=follow;view.chase.hidden=!follow
    if(!follow){
      view.wheel.style.transform=`rotate(${c.steer*36}deg)`
      view.led.style.width=`${clamp((c.rpm-4800)/74,1,100)}%`
      view.frame.style.translate=`0 ${shake*34}px`
    }
    const speed=String(Math.round(v*3.6))
    for(const node of view.speeds)if(node.textContent!==speed)node.textContent=speed
    const gear=v<.3?'N':String(c.gear)
    for(const node of view.gears)if(node.textContent!==gear)node.textContent=gear
    if(v||c.elapsed||view.timer.textContent!=='00:00.000')view.timer.textContent=events.format(c.elapsed)
    const lap=`LAP ${String(c.lap).padStart(2,'0')}`
    if(view.lap.textContent!==lap)view.lap.textContent=lap
    view.hint.hidden=c.elapsed>0||v>0
    const [mx,my]=events.project([p.x,p.z]);view.dot.setAttribute('cx',mx);view.dot.setAttribute('cy',my)
  }
  function tick(t){
    if(!running)return
    const delta=Math.max(0,(t-previous)/1000);previous=t
    readInput();if(!running)return
    acc+=Math.min(delta,.5)
    while(acc>=step){advance(c,input,options.assist,events.lap,pulse);acc-=step}
    if(c.rough&&c.speed>5)pulse(.31,30)
    motor(c,options.sound);draw()
    if(!c.speed){if(view.fps.textContent)view.fps.textContent='';frames=0;period=0}
    else {frames++;period+=delta}
    if(period>=1.25){
      fps=Math.round(frames/period);view.fps.textContent=`${fps} FPS`;frames=0;period=0
      if(options.quality==='auto'){
        const next=clamp(res+(fps<50?-.14:fps>=116?.04:0),software?.42:.6,1)
        if(next!==res){res=next;resize()}
      }
    }
    raf=requestAnimationFrame(tick)
  }
  return {
    start(fresh){
      if(running)return
      if(fresh){c=newCar();acc=0;res=software?.7:1;view.fps.textContent=''}
      reset();resize();draw();previous=performance.now();running=true;period=0;frames=0;raf=requestAnimationFrame(tick)
    },
    stop(){running=false;cancelAnimationFrame(raf);reset();quiet()},
    get running(){return running}
  }
}
