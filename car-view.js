import * as T from 'three'
import {clamp,pitBox} from './track.js'
import {newCar} from './drive.js'
import {paintedTexture} from './apx-livery.js'
import {serviceStage} from './pit-crew.js'

// Use the race rig and its renderer while paused. Only the exhibition stand
// and camera are temporary. No second WebGL context, physics or network ticks.
export function openCarView(host,renderer,picture,car,animateCar,crew,tyre,limited){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(25,1,.1,100)
  const canvas=renderer.domElement,owner=canvas.parentNode,track=car.parent
  const {enabled,autoUpdate}=renderer.shadowMap,exposure=renderer.toneMappingExposure
  const state=newCar(),target=new T.Vector3(0,.49,-.22)
  state.x=(pitBox.left+pitBox.right)/2;state.tyre=tyre
  const backdrop=paintedTexture(512,256,g=>{
    g.fillStyle='#202024';g.fillRect(0,0,512,256)
    for(const [x,y,w,h] of [[12,53,98,12],[210,16,248,28],[127,86,54,34],[338,70,46,50],[400,115,112,6]]){
      g.fillStyle='#ffffff';g.fillRect(x,y,w,h)
    }
  })
  backdrop.mapping=T.EquirectangularReflectionMapping
  scene.environment=backdrop;scene.environmentIntensity=.78
  scene.background=new T.Color(0x242428)
  scene.fog=new T.Fog(0x242428,14,23)
  const floor=new T.Mesh(new T.PlaneGeometry(160,160),new T.MeshStandardMaterial({color:0x27262a,roughness:.94,envMapIntensity:.13}))
  floor.rotation.x=-Math.PI/2;floor.receiveShadow=true
  const key=new T.DirectionalLight(0xfff6e6,1.84),rim=new T.DirectionalLight(0xe0eaff,1.32)
  key.position.set(4.5,8,-4.5);rim.position.set(-3,2.4,3)
  key.castShadow=true;key.shadow.mapSize.setScalar(limited?1024:2048)
  Object.assign(key.shadow.camera,{left:-5,right:5,bottom:-5,top:5,near:.2,far:22})
  key.shadow.normalBias=.008;key.shadow.bias=-.00025;key.shadow.radius=3
  scene.add(key,rim,new T.HemisphereLight(0xfffaff,0x827971,1.08),floor,car,crew.group)
  car.quaternion.identity();car.position.set(0,0,0)
  renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true
  renderer.toneMappingExposure=.94
  const initialLabel=canvas.getAttribute('aria-label')
  host.append(canvas);canvas.setAttribute('aria-label','선택한 차량 · 끌기 또는 방향키로 회전, 두 손가락이나 더하기·빼기 키로 확대·축소');canvas.tabIndex=0

  const buttons=host.parentElement.querySelectorAll('[data-angle]'),play=host.parentElement.querySelector('#showService')
  const label=host.parentElement.querySelector('#serviceLabel'),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  const presets=[[.69,.59],[Math.PI/2,.19],[Math.PI-.22,.115]]
  const touches=new Map()
  let [yaw,tilt]=presets[0],frame=0,zoom=1,elapsed=0,last=0,selected=0,previous,autoDemo=false
  const abort=new AbortController(),on=(type,listener)=>canvas.addEventListener(type,listener,{signal:abort.signal})
  function render(now){
    frame=0
    if(state.service){
      // Do not skip the tyre exchange on a slow shader compile or tab switch.
      if(last)elapsed+=clamp(now-last,0,132)
      last=now
      if(elapsed>=6000)stopDemo()
    }
    car.position.y=0
    if(state.service){
      const time=elapsed/6000,stage=serviceStage(time)
      if(label.textContent!==stage)label.textContent=stage
      label.style.setProperty('--phase',String(time))
      crew.draw(state,time,car,reduced);car.position.y=state.lift
      renderer.shadowMap.needsUpdate=true
    }
    state.braking=Math.cos(yaw)<-.7&&!state.service
    animateCar(state,0,false,{wet:0,lamp:0})
    const x=Math.sin(yaw),z=-Math.cos(yaw),y=Math.sin(tilt),cos=Math.cos(tilt)
    const w=state.service?2.52:1.02,l=state.service?3.92:2.55,h=state.service?.79:.51
    // Fit a rotating footprint instead of using a fixed distance on phones.
    const halfW=Math.abs(z)*w+Math.abs(x)*l,depth=Math.abs(x)*w+Math.abs(z)*l
    const halfH=depth*y+h*cos
    const tall=camera.aspect<.82,short=camera.aspect>1.91
    const dist=Math.max(halfW/(camera.aspect*(tall?.85:.81)),halfH/(short?.68:.74))/Math.tan(camera.fov*Math.PI/360)
    const distance=(dist+depth*.32)*zoom
    scene.fog.near=distance+3;scene.fog.far=distance+19
    target.y=state.service?.59:.427
    target.z=state.service?-.23:-.22+Math.cos(yaw)*-.28
    camera.position.set(x*cos,y,z*cos).multiplyScalar(distance).add(target)
    camera.lookAt(target);picture.render(scene,camera)
    if(state.service)request()
  }
  function request(){if(!frame)frame=requestAnimationFrame(render)}
  function fit(){
    const portrait=camera.aspect<.8
    presets[0]=portrait?[.205,.87]:[.69,.59]
    if(autoDemo)[yaw,tilt]=portrait?[.16,.99]:[1.08,.57]
    else if(selected>=0)[yaw,tilt]=presets[selected]
  }
  function resize(){
    const w=host.clientWidth,h=host.clientHeight
    if(!(w&&h))return
    renderer.setDrawingBufferSize(w,h,Math.min(2,Math.max(1.25,devicePixelRatio),Math.sqrt((limited?1550000:4500000)/(w*h))))
    camera.aspect=w/h;camera.updateProjectionMatrix();fit();request()
  }
  function stopDemo(){
    state.service=false;state.lift=state.wheelOut=state.install=0;crew.hide();label.hidden=true
    if(previous){
      select(previous.selected)
      if(selected<0){yaw=previous.yaw;tilt=previous.tilt}
      zoom=previous.zoom;previous=null
    }
    play.setAttribute('aria-pressed','false');play.querySelector('span').textContent='정비 재생'
    renderer.shadowMap.needsUpdate=true;request()
  }
  function select(index){
    selected=index;autoDemo=false
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(index===i)))
    if(index>=0){[yaw,tilt]=presets[index];zoom=1}
    request()
  }
  buttons.forEach((button,i)=>button.onclick=()=>select(i))
  play.onclick=()=>{
    if(state.service){stopDemo();return}
    previous={selected,yaw,tilt,zoom};state.service=true;elapsed=last=0
    label.textContent=serviceStage(0);label.style.setProperty('--phase','0');label.hidden=false
    select(-1);autoDemo=true;fit();zoom=.91
    play.setAttribute('aria-pressed','true');play.querySelector('span').textContent='정비 종료'
  }
  function rotate(dx,dy){yaw=(yaw+dx+2*Math.PI)%(2*Math.PI);tilt=clamp(tilt+dy,.057,1.5);select(-1)}
  function magnify(factor){zoom=clamp(zoom*factor,.55,1.3);request()}
  on('pointerdown',e=>{
    if(touches.size>=2)return
    canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
  })
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    on(type,e=>touches.delete(e.pointerId))
  }
  on('pointermove',e=>{
    const drag=touches.get(e.pointerId)
    if(!drag)return
    if(touches.size===2){
      const [a,b]=touches.values(),other=a===drag?b:a
      const gap=(x,y)=>Math.max(10,Math.hypot(x-other.x,y-other.y))
      magnify(gap(drag.x,drag.y)/gap(e.clientX,e.clientY))
    }else rotate((e.clientX-drag.x)*.009,(e.clientY-drag.y)*.006)
    drag.x=e.clientX;drag.y=e.clientY
  })
  on('wheel',e=>{e.preventDefault();magnify(Math.exp(e.deltaY*.001))})
  on('keydown',e=>{
    const offset={ArrowLeft:[-.13,0],ArrowRight:[.13,0],ArrowUp:[0,.09],ArrowDown:[0,-.09]}[e.key]
    if(offset){e.preventDefault();rotate(...offset)}
    if(!e.ctrlKey&&!e.metaKey&&['+','=','-','_'].includes(e.key)){
      e.preventDefault();magnify((e.key==='+'||e.key==='=')?.89:1/.89)
    }
  })
  stopDemo();resize()
  return {resize,request,close(){
    cancelAnimationFrame(frame);abort.abort();crew.hide()
    track.add(car,crew.group);owner.prepend(canvas);canvas.removeAttribute('tabindex');canvas.setAttribute('aria-label',initialLabel)
    renderer.shadowMap.enabled=enabled;renderer.shadowMap.autoUpdate=autoUpdate;renderer.shadowMap.needsUpdate=true
    renderer.toneMappingExposure=exposure
    key.shadow.dispose();floor.geometry.dispose();floor.material.dispose();backdrop.dispose()
  }}
}
