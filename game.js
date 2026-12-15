import * as T from 'three'
import {landscape} from './scenery.js'
import {at,clamp,ease,steeringCurve,pitX,wrap,pitStart,pitEntry,inboundX,exitPath,exitDistance} from './track.js'
import {makeCar} from './race-car.js'
import {advance,step,newCar,toggleDRS,requestPit,fitTyres} from './drive.js'
import {motor,quiet} from './engine.js'
import {makeGarage} from './garage.js'

export async function createGame(view,options,events){
  const renderer=new T.WebGLRenderer({antialias:options.quality==='high',powerPreference:'high-performance',canvas:view.canvas})
  const gl=renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info')
  const software=debug&&/SwiftShader|llvmpipe|software/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  const camera=new T.PerspectiveCamera(66,1,.08,810),scene=new T.Scene()
  const sun=new T.DirectionalLight(0xffedd5,2.02);sun.position.set(.55,.45,-.8)
  scene.add(new T.HemisphereLight(0xe8f1ff,0x877566,1.12),sun)
  let dirty=true,preview=false,serviceTime=0
  const chunks=await landscape(scene,software,()=>{dirty=true})
  const garage=makeGarage();scene.add(garage)
  const {mesh:car,animate:animateCar}=makeCar();scene.add(car)
  const drs=view.root.querySelector('#drs'), pitLimit=view.root.querySelector('#pitLimit')
  drs.onclick=()=>{if(running)toggleDRS(c)}
  const box=view.root.querySelector('#box')
  let c=newCar(),running=false,raf=0,previous=0,acc=0,frames=0,period=0,fps=0,res=1,gamepad,buttons=[],lastCamera
  box.onclick=()=>{if(running)requestPit(c)}
  const keys=new Set(),touches=new Map(),input={steer:0,gas:0,brake:0}
  const action={KeyA:'left',KeyD:'right',ArrowLeft:'left',ArrowRight:'right',ArrowUp:'gas',KeyW:'gas',ArrowDown:'brake',KeyS:'brake',Space:'brake'}
  const reset=()=>{keys.clear();touches.clear();view.root.querySelectorAll('.held').forEach(el=>el.classList.remove('held'))}
  function resize(){
    const w=view.canvas.clientWidth,h=view.canvas.clientHeight
    if(!w||!h)return
    const ratio=preview?clamp(Math.sqrt(2800000/(w*h)),1,2):options.quality==='auto'?Math.min(devicePixelRatio,1.65)*res:options.quality==='high'?Math.min(Math.max(devicePixelRatio,1.35),2):.79
    dirty=true
    renderer.setPixelRatio(ratio);renderer.setSize(w,h,false)
    camera.aspect=w/h;camera.far=options.quality==='low'?425:775;camera.updateProjectionMatrix()
    view.fps.hidden=!options.meter
    view.root.querySelector('#mini').hidden=!options.mini
    if(preview)draw()
  }
  function gamepadInput(){
    try{gamepad=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.connected)}catch{gamepad=null}
    if(!gamepad)return
    if(gamepad.buttons[9]?.pressed&&!buttons[9])events.pause()
    if(gamepad.buttons[3]?.pressed&&!buttons[3])events.camera()
    if(gamepad.buttons[5]?.pressed&&!buttons[5])toggleDRS(c)
    if(gamepad.buttons[4]?.pressed&&!buttons[4])requestPit(c)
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
    if(running&&e.code==='KeyE'&&!e.repeat)toggleDRS(c)
    if(running&&e.code==='KeyB'&&!e.repeat)requestPit(c)
    if(!running||!action[e.code])return
    e.preventDefault();keys.add(action[e.code])
  })
  window.addEventListener('keyup',e=>keys.delete(action[e.code]))
  // Don't change the drawing buffer during the browser's size notification pass.
  let sizing=0
  function scheduleResize(){
    cancelAnimationFrame(sizing)
    sizing=requestAnimationFrame(resize)
  }
  window.addEventListener('resize',scheduleResize)
  window.visualViewport?.addEventListener('resize',scheduleResize)
  document.addEventListener('fullscreenchange',scheduleResize)
  document.addEventListener('webkitfullscreenchange',scheduleResize)
  document.fonts.ready.then(scheduleResize)
  view.canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();if(running)events.pause()})
  view.canvas.addEventListener('webglcontextrestored',resize)
  for(const el of view.root.querySelectorAll('[data-input]')){
    el.onpointerdown=e=>{
      e.preventDefault();el.setPointerCapture(e.pointerId);touches.set(e.pointerId,el.dataset.input);el.classList.add('held')
    }
    el.onlostpointercapture=el.onpointerup=el.onpointercancel=e=>{touches.delete(e.pointerId);el.classList.remove('held')}
  }
  const side=new T.Vector3(),front=new T.Vector3(),up=new T.Vector3(0,1,0),basis=new T.Matrix4()
  const chaseOffset=new T.Vector3(),desiredOffset=new T.Vector3(),viewRotation=new T.Quaternion()
  let drivingView
  function draw(delta=0){
    const s=c.s,x=c.x,v=c.speed,follow=preview||options.camera==='chase'
    const shake=reduced?0:(Math.sin(s*3.35)+Math.sin(s*2.5))*(c.rough?.023:.002)*v/50+c.impact*.14*Math.sin(s*1.7)
    const exiting=c.launch&&c.exit<exitDistance
    // Keep the rear view on the same guide until it has cleared the garage turn.
    const exitProgress=c.exit+Math.max(0,s-pitStart-6)
    const guided=c.launch&&exitProgress<exitDistance+12
    const serviceApron=c.pit&&s>=pitStart&&s<pitStart+45&&!c.launch
    chunks(s,software&&options.quality!=='high'?2:options.quality==='low'?3:5,preview||guided||serviceApron)
    garage.visible=s>6750&&s<6900
    const shade=clamp((x-17)/4,0,1)
    sun.intensity=2.02-1.26*shade
    scene.environmentIntensity=1-.53*shade
    function pos(d,h=0){
      if(exiting){const a=exitPath(c.exit+d);return at(a.s,a.x,h)}
      if(c.inbound)return at(s+d,inboundX(s+d,c.origin),h)
      return at(s+d,c.pit&&!c.launch?pitX(wrap(s+d))+x-pitX(s):x,h)
    }
    const p=pos(0,.045), q=pos(exiting?.35:3), b=pos(exiting?-.35:-3)
    front.subVectors(q,b).normalize().applyAxisAngle(up,-c.yaw)
    side.crossVectors(front,up).normalize()
    car.visible=follow
    if(follow){
      car.position.copy(p);car.quaternion.setFromRotationMatrix(basis.makeBasis(side,new T.Vector3().crossVectors(side,front),front.clone().negate()))
      animateCar(c,delta)
      const distance=6.95+Math.max(0,1.52-camera.aspect)*2.52+v*.005
      if(preview){
        const wide=camera.aspect>2.7
        camera.position.copy(p).addScaledVector(front,-(c.service?4.5:3.35)).addScaledVector(side,c.service?-4.6:4.41)
        camera.position.y=p.y+(wide?1.12:1.54)
        const focus=p.clone().addScaledVector(front,.05);focus.y+=wide?.55:.63
        camera.lookAt(focus)
      }else if(guided){
        const behind=exitPath(exitProgress-6.8)
        const ahead=exitPath(exitProgress+5)
        const steerBlend=ease((exitProgress-exitDistance)/12)
        camera.position.copy(at(behind.s,behind.x,2.25+shake))
          .lerp(pos(-distance,2.21+shake).addScaledVector(side,-c.yaw*1.35),steerBlend)
        // Look over the car, not directly at the lane around the corner,
        // or the car can leave the frame while the camera is still in the bay.
        const target=p.clone().lerp(at(ahead.s,ahead.x,.045),.18).addScaledVector(up,1.17)
        camera.lookAt(target.lerp(pos(7,1.13).addScaledVector(side,c.yaw*2.3),steerBlend))
      }else{
        camera.position.copy(pos(-distance,2.21+shake)).addScaledVector(side,-c.yaw*1.35)
        camera.lookAt(pos(7,1.13).addScaledVector(side,c.yaw*2.3))
      }
      camera.rotateZ(clamp(steeringCurve[Math.floor(s)]*v*v*.00037,-.024,.024))
    }else{
      camera.position.copy(p);camera.position.y+=1.04+shake
      const focus=pos(9-4*(guided?1-ease((exitProgress-exitDistance)/12):0),1.02)
      focus.addScaledVector(side,Math.sin(c.yaw)*6)
      camera.lookAt(focus);camera.rotateX(-.047-c.brake*.015);camera.rotateZ(clamp(steeringCurve[Math.floor(s)]*v*v*.0006,-.043,.043))
    }
    // Smooth the rig relative to the car so it does not trail behind at high speed.
    // Keep the cockpit position attached to the seat; only its rotation eases.
    const mode=preview?null:options.camera
    const amount=-Math.expm1(-Math.min(delta,.08)/(follow?.17:.105))
    desiredOffset.subVectors(camera.position,p)
    const settle=mode!==null&&mode===drivingView&&delta>0
    const moving=settle&&(viewRotation.angleTo(camera.quaternion)>.001||
      follow&&chaseOffset.distanceToSquared(desiredOffset)>.0001)
    if(settle){
      viewRotation.slerp(camera.quaternion,amount)
      if(follow)camera.position.copy(p).add(chaseOffset.lerp(desiredOffset,amount))
      camera.quaternion.copy(viewRotation)
    }else{
      viewRotation.copy(camera.quaternion)
      chaseOffset.copy(desiredOffset)
    }
    drivingView=mode
    camera.fov=(follow?47:68)+v*.052+Math.max(0,1.25-camera.aspect)*24
    if(preview)camera.fov=2*Math.atan(Math.max(.24,.565/camera.aspect))*180/Math.PI
    camera.updateProjectionMatrix()
    if(dirty||moving||v>0||lastCamera!==options.camera||c.impact>0||Math.abs(c.yaw)>.001){
      renderer.render(scene,camera);dirty=false;lastCamera=options.camera
    }
    view.frame.hidden=follow;view.root.classList.toggle('cockpit',!follow)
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
    const lap=String(c.lap)
    if(view.lap.textContent!==lap)view.lap.textContent=lap
    view.hint.hidden=!c.pit||c.inbound||v>0
    box.hidden=c.pit
    const requestLabel=c.requested?(s>=pitEntry?'다음 랩 피트 · 취소':'피트 취소'):'피트 요청'
    if(box.textContent!==requestLabel)box.textContent=requestLabel
    if(box.getAttribute('aria-pressed')!==String(c.requested))box.setAttribute('aria-pressed',String(c.requested))
    pitLimit.hidden=!c.limiter;drs.hidden=!c.eligible
    if(drs.getAttribute('aria-pressed')!==String(c.drs))drs.setAttribute('aria-pressed',String(c.drs))
    const [mx,my]=events.project([p.x,p.z]);view.dot.setAttribute('cx',mx);view.dot.setAttribute('cy',my)
  }
  function tick(t){
    if(!running)return
    const delta=Math.max(0,(t-previous)/1000);previous=t
    readInput();if(!running)return
    acc+=Math.min(delta,.5)
    while(acc>=step){advance(c,input,options,events.lap,pulse);acc-=step}
    if(c.service){serviceTime=performance.now();events.service();return}
    if(c.rough&&c.speed>5)pulse(.31,30)
    motor(c,options.sound);draw(delta)
    if(!c.speed){if(view.fps.textContent)view.fps.textContent='';frames=0;period=0}
    else {frames++;period+=delta}
    if(period>=1.25){
      fps=Math.round(frames/period);view.fps.textContent=`${fps} FPS`;frames=0;period=0
      if(options.quality==='auto'){
        const next=clamp(res+(fps<50?-.1:fps>=116?.04:0),software?.66:.81,1)
        if(next!==res){res=next;resize()}
      }
    }
    raf=requestAnimationFrame(tick)
  }
  return {
    garage(tyre){
      preview=true
      if(tyre)c=newCar(tyre)
      resize()
    },
    previewTyre(tyre){if(preview&&c.tyre!==tyre){c.tyre=tyre;dirty=true;draw()}},
    start(fresh,tyre){
      if(running)return
      preview=false
      if(tyre&&c.service&&!fresh){fitTyres(c,tyre,(performance.now()-serviceTime)/1000);acc=0}
      if(fresh){c=newCar(tyre);acc=0;res=software?.92:1;view.fps.textContent=''}
      reset();resize();draw();previous=performance.now();running=true;period=0;frames=0;raf=requestAnimationFrame(tick)
    },
    stop(){running=false;cancelAnimationFrame(raf);reset();quiet()},
    get running(){return running}
  }
}
