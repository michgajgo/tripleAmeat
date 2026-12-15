import * as T from 'three'
import {landscape} from './scenery.js'
import {at,clamp,heading,pitX,wrap,pitStart,pitEntry,inboundX,timingLine} from './track.js'
import {makeCar} from './race-car.js'
import {advance,step,newCar,toggleDRS,requestPit,fitTyres} from './drive.js'
import {motor,quiet} from './engine.js'
import {makeGarage} from './garage.js'
import {bindPads} from './touch.js'

export async function createGame(view,options,events){
  const renderer=new T.WebGLRenderer({antialias:options.quality!=='low',powerPreference:'high-performance',canvas:view.canvas})
  const gl=renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info')
  const software=debug&&/SwiftShader|llvmpipe|software/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  const camera=new T.PerspectiveCamera(66,1,.08,810),scene=new T.Scene()
  const sun=new T.DirectionalLight(0xfff1dd,2.5),lightVector=new T.Vector3(-.94,1.05,.08).multiplyScalar(54)
  scene.add(new T.HemisphereLight(0xe0ecff,0x695e5a,.98),sun,sun.target)
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
  sun.castShadow=true
  const mapSize=software||matchMedia('(pointer:coarse)').matches&&options.quality!=='high'?1024:2048
  sun.shadow.mapSize.set(mapSize,mapSize)
  Object.assign(sun.shadow.camera,{near:1,far:150})
  sun.shadow.bias=-.00022;sun.shadow.normalBias=.015
  let dirty=true,preview=false,serviceTime=0
  const chunks=await landscape(scene,software,()=>{dirty=true;if(preview)requestAnimationFrame(()=>{if(preview&&dirty)draw()})},gl.getContextAttributes().antialias)
  const garage=makeGarage();scene.add(garage)
  const {mesh:car,animate:animateCar}=makeCar();scene.add(car)
  car.traverse(m=>{if(m.isMesh&&!m.material.transparent){m.castShadow=true;m.receiveShadow=true}})
  const drs=view.root.querySelector('#drs'), pitLimit=view.root.querySelector('#pitLimit')
  drs.onclick=()=>{if(running)toggleDRS(c)}
  const box=view.root.querySelector('#box')
  let c=newCar(),running=false,raf=0,previous=0,acc=0,frames=0,period=0,fps=0,res=1,gamepad,buttons=[],lastCamera
  box.onclick=()=>{if(running)requestPit(c)}
  const keys=new Set(),touches=bindPads(view.root,recordInput),input={steer:0,gas:0,brake:0}
  const changes=[]
  const action={KeyA:'left',KeyD:'right',ArrowLeft:'left',ArrowRight:'right',ArrowUp:'gas',KeyW:'gas',ArrowDown:'brake',KeyS:'brake',Space:'brake'}
  const reset=()=>{keys.clear();touches.clear();changes.length=0}
  function resize(){
    const w=view.canvas.clientWidth,h=view.canvas.clientHeight
    if(!w||!h)return
    const ratio=preview?clamp(Math.sqrt(2800000/(w*h)),1,2):options.quality==='auto'?Math.min(devicePixelRatio,1.65)*res:options.quality==='high'?Math.min(Math.max(devicePixelRatio,1.35),2):.79
    dirty=true
    renderer.setPixelRatio(ratio);renderer.setSize(w,h,false)
    camera.aspect=w/h;camera.far=options.quality==='low'?425:775;camera.updateProjectionMatrix()
    view.fps.hidden=!options.meter
    view.root.querySelector('#mini').toggleAttribute('hidden',!options.mini)
    renderer.shadowMap.enabled=preview||options.quality!=='low'
    const radius=preview?10:options.quality==='high'?38:25
    Object.assign(sun.shadow.camera,{left:-radius,right:radius,bottom:-radius,top:radius})
    sun.shadow.camera.updateProjectionMatrix()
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
  function readInput(target){
    function pressed(id){return Number(keys.has(id)||touches.pressed(id))}
    const axis=gamepad?.axes[0]??0
    target.steer=pressed('right')-pressed('left')||(Math.abs(axis)>.1?axis:0)
    target.gas=Math.max(pressed('gas'),gamepad?.buttons[7]?.value||0,gamepad?.buttons[0]?.value||0)
    target.brake=Math.max(pressed('brake'),gamepad?.buttons[6]?.value||0,gamepad?.buttons[1]?.value||0)
  }
  function recordInput(){
    if(!running)return
    const next={time:performance.now()};readInput(next);changes.push(next)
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
    e.preventDefault();keys.add(action[e.code]);if(!e.repeat)recordInput()
  })
  window.addEventListener('keyup',e=>{if(keys.delete(action[e.code]))recordInput()})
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
  const side=new T.Vector3(),front=new T.Vector3(),up=new T.Vector3(0,1,0),basis=new T.Matrix4()
  const bank=new T.Vector3(),aim=new T.Vector3(),lag=new T.Vector3(),direction=new T.Vector3(),focus=new T.Vector3()
  let drivingView,roll=0,zoom=0
  let mapS=-1,mapYaw=0
  function updateMap(s,x){
    const yaw=Math.atan2(direction.z,direction.x)
    if(Math.abs(mapS-s)<.22&&Math.abs(mapYaw-yaw)<.005)return
    mapS=s;mapYaw=yaw
    const center=at(s),dx=Math.cos(yaw),dz=Math.sin(yaw)
    const project=pt=>{
      const a=pt.x-center.x,b=pt.z-center.z
      return `${((b*dx-a*dz)*.405).toFixed(1)},${(-(a*dx+b*dz)*.405).toFixed(1)}`
    }
    let path='M'
    for(let d=-115;d<442;d+=6)path+=project(at(s+d))+' '
    view.route.setAttribute('d',path)
    const distance=wrap(timingLine-s+115)-115
    view.line.setAttribute('d',distance<442?`M${project(at(timingLine,-37))} L${project(at(timingLine,37))}`:'')
    view.dot.setAttribute('transform',`translate(${project(at(s,x))})`)
  }
  function draw(delta=0){
    const s=c.s,x=c.x,v=c.speed,follow=preview||options.camera==='chase'
    const shake=reduced?0:(Math.sin(s*3.35)+Math.sin(s*2.5))*(c.rough?.008:.0009)*v/50+c.impact*.026*Math.sin(s*1.7)
    const serviceApron=c.pit&&s>=pitStart&&s<pitStart+45
    chunks(s,options.quality==='low'||software&&options.quality!=='high'?3:5,preview||serviceApron||Math.abs(c.yaw)>.42,!c.timed&&c.release)
    garage.visible=s>6750&&s<6900
    const shade=clamp((x-17)/4,0,1)
    sun.intensity=2.5-1.26*shade
    scene.environmentIntensity=.9-.53*shade
    const p=at(s,x,.028),yaw=heading(s)+c.yaw
    const grade=(at(s+3).y-at(s-3).y)/6
    front.set(Math.cos(yaw),grade*Math.cos(c.yaw),Math.sin(yaw)).normalize()
    if(c.pit){
      const lane=d=>c.inbound?inboundX(s+d,c.origin):pitX(wrap(s+d))+c.pitOffset
      front.subVectors(at(s+1,lane(1)),at(s-1,lane(-1))).normalize().applyAxisAngle(up,-c.yaw)
    }
    side.crossVectors(front,up).normalize()
    sun.target.position.copy(p).addScaledVector(front,preview?0:9)
    sun.position.copy(sun.target.position).add(lightVector)
    // Two low-pass stages on a unit boom. Looking along the car's actual
    // heading rather than a point down the circuit prevents hairpin snaps.
    const mode=preview?null:options.camera
    const settle=mode!==null&&mode===drivingView
    const dt=Math.min(delta,.07),amount=settle?-Math.expm1(-dt/(follow?.099:.047)):1
    const lean=reduced?0:clamp(c.turnRate*v*.0007,-.024,.024)
    aim.copy(front)
    lag.lerp(aim,amount).normalize();direction.lerp(lag,amount).normalize()
    roll+=(lean-roll)*amount;zoom+=(v*.042-zoom)*amount
    const moving=direction.distanceToSquared(aim)>.000001||Math.abs(lean-roll)>.00015||Math.abs(zoom-v*.042)>.002
    drivingView=mode
    car.visible=follow
    if(follow){
      car.position.copy(p);car.quaternion.setFromRotationMatrix(basis.makeBasis(side,bank.crossVectors(side,front),aim.copy(front).negate()))
      animateCar(c,delta)
      const distance=7.12+Math.max(0,1.52-camera.aspect)*1.72+zoom*.16
      if(preview){
        const wide=camera.aspect>2.7
        camera.position.copy(p).addScaledVector(front,-(c.service?4.5:4.08)).addScaledVector(side,c.service?-4.6:4.65)
        camera.position.y=p.y+(wide?1.12:1.42)
        focus.copy(p).addScaledVector(front,.03);focus.y+=wide?.56:.63
        camera.lookAt(focus)
      }else{
        camera.position.copy(p).addScaledVector(direction,-distance).addScaledVector(up,2.32+shake)
        camera.lookAt(focus.copy(p).addScaledVector(direction,6.7).addScaledVector(up,1.13))
        camera.rotateZ(roll)
      }
    }else{
      camera.position.copy(p);camera.position.y+=1.04+shake
      camera.lookAt(focus.copy(camera.position).add(direction));camera.rotateX(-.047-c.brake*.015);camera.rotateZ(roll*1.3)
    }
    camera.fov=(follow?47:68)+zoom+Math.max(0,1.25-camera.aspect)*24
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
    view.hint.hidden=!c.release
    box.hidden=c.pit
    const requestLabel=c.requested?(s>=pitEntry?'다음 랩 피트 · 취소':'피트 취소'):'피트 요청'
    if(box.textContent!==requestLabel)box.textContent=requestLabel
    if(box.getAttribute('aria-pressed')!==String(c.requested))box.setAttribute('aria-pressed',String(c.requested))
    pitLimit.hidden=!c.limiter;drs.hidden=!c.eligible
    if(drs.getAttribute('aria-pressed')!==String(c.drs))drs.setAttribute('aria-pressed',String(c.drs))
    if(!preview&&options.mini)updateMap(s,x)
  }
  function simulate(duration){
    acc+=duration
    while(acc>=step){advance(c,input,options,events.lap,pulse);acc-=step}
  }
  function tick(){
    if(!running)return
    const t=performance.now(),delta=(t-previous)/1000
    gamepadInput();if(!running)return
    // Account for short steering taps even if both edges fall between frames.
    let cursor=Math.max(previous,t-85)
    for(const change of changes){
      const end=clamp(change.time,cursor,t)
      simulate((end-cursor)/1000);cursor=end
      input.steer=change.steer;input.gas=change.gas;input.brake=change.brake
    }
    changes.length=0;previous=t
    readInput(input);simulate((t-cursor)/1000)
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
      if(fresh){c=newCar(tyre);drivingView=null;acc=0;res=software?.92:1;view.fps.textContent=''}
      reset();readInput(input);resize();draw();previous=performance.now();running=true;period=0;frames=0;raf=requestAnimationFrame(tick)
    },
    stop(){running=false;cancelAnimationFrame(raf);reset();quiet()},
    get running(){return running}
  }
}
