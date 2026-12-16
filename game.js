import * as THREE from 'three'
import {keys,preview,options,loadOptions} from './input.js'
import {makeAtmosphere} from './atmosphere.js'
import {createConditions} from './conditions.js'
import {newCar,advance,step,toggleDRS,fitTyres} from './drive.js'
import {track,line,curvature} from './trajectory.js'
import {tyres} from './tyres.js'
import {makeScenery} from './scenery.js'
import {makeVehicle} from './vehicle.js'
import {makeDriver} from './driver.js'
import {makeAudio} from './audio.js'
import {createHud} from './hud.js'
import {createPads} from './pads.js'

const $=s=>document.querySelector(s)

// 3D circuit with a halo cockpit camera, chase camera and live timing HUD.
export function createGame(trackData,skyTexture,renderer){
  loadOptions()
  const scene=new THREE.Scene()
  const camera=new THREE.PerspectiveCamera(72,1,.1,1200)
  const gl=renderer.getContext()
  const software=/swiftshader|llvmpipe|software/i.test(gl.getParameter(gl.RENDERER)||'')
  const atmosphere=makeAtmosphere(scene,skyTexture)
  const scenery=makeScenery(scene,trackData,{software,quality:options.quality})
  const vehicle=makeVehicle(scene,trackData)
  const driver=makeDriver(scene)
  const audio=makeAudio()
  const conditions=createConditions()
  const env=conditions.advance(0)
  const car=newCar()
  const hud=createHud(trackData,conditions)
  const pads=createPads()
  const minimap=$('#minimap'),mini=$('#mini'),raceEl=$('#race')
  const weatherEl=$('#weather'),clockEl=$('#clock')
  const chase=options.camera==='chase'
  let running=false,runningSince=0,timedOut=true,rainAt=0,last=0,raf=0,pausedAt=0
  let cameraBank=0,cameraY=0,lastSpeed=0,shake=0,lightsOn=false

  renderer.toneMapping=THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.08
  renderer.outputColorSpace=THREE.SRGBColorSpace
  renderer.shadowMap.enabled=!(software||options.quality==='low')
  renderer.shadowMap.type=THREE.PCFSoftShadowMap

  const resize=()=>{
    const w=innerWidth,h=innerHeight
    const dpr=Math.min(devicePixelRatio||1,options.quality==='low'?1:1.75)
    renderer.setPixelRatio(dpr)
    renderer.setSize(w,h,false)
    camera.aspect=w/h;camera.updateProjectionMatrix()
    if(minimap)minimap.hidden=true
  }
  resize()
  addEventListener('resize',resize)
  const ro=new ResizeObserver(()=>{resize();if(!running)draw(0)})
  ro.observe(raceEl)

  // driving view and HUD
  function draw(time){
    const delta=Math.min(.05,(time-last)/1000||0);last=time
    const speed=car.speed
    if(running){
      advance(car,keys,{precision:true},time=>{hud.lap(time);if(car.pit)hud.service()},()=>{},env)
      conditions.advance(delta)
    }
    const e=conditions.env
    hud.update(car,e,conditions)
    if(minimap)minimap.hidden=false
    vehicle.update(car,e,conditions,delta)
    driver.update(car,camera,chase,delta)
    if(running){
      audio.update(car,e.rain,conditions.wet,delta)
      const wetness=conditions.wet
      scenery.setConditions(e,delta)
      const active=Math.abs(car.steer)>.05
      cameraBank+=(active?-car.steer*.05:0-cameraBank)*Math.min(1,delta*7)
      cameraY+=(car.speed*.00035-cameraY)*Math.min(1,delta*4)
      const bob=Math.sin(time*.001*Math.min(1,car.speed/30))*car.speed*.000018
      const shakeAmt=Math.min(1,car.speed/90)*(.05+wetness*.25)*(Math.abs(car.steer)*.6+.4)
      shake+=((Math.random()-.5)*shakeAmt-shake)*Math.min(1,delta*12)
      camera.position.set(car.x+shake*.06,1.12+cameraY+bob+shake*.03,car.z+shake*.05)
      camera.rotation.set(-.055-cameraY*.22+shake*.012,-car.yaw+cameraBank,car.steer*.02+cameraBank*.7,'YXZ')
    }
    if(camera.position.y<.2)camera.position.y=.2
    atmosphere.update(e,camera.position,delta,!preview,software||options.quality==='low'?0:1)
    if(scenery.weather)scenery.weather.update(e,camera.position,delta,!preview,software)
    if(!preview){
      if(e.rain>.02&&running)spawnRain(camera,e,delta)
      if(!running)updateIdle()
    }
    renderer.render(scene,camera)
    if(running&&!preview){raf=requestAnimationFrame(draw)}
  }
  function updateIdle(){
    const t=performance.now()*.0002
    if(!chase){camera.position.set(car.x,1.2,car.z);camera.rotation.set(-.06,-car.yaw,0,'YXZ')}
    else{camera.position.set(car.x-Math.sin(car.yaw)*9,3.2,car.z-Math.cos(car.yaw)*9);camera.lookAt(car.x,1.05,car.z)}
  }

  // rain streaks around the camera
  const rainGeo=new THREE.BufferGeometry()
  const drops=software?260:520
  const positions=new Float32Array(drops*6)
  for(let i=0;i<drops;i++){
    const x=(Math.random()-.5)*110,y=Math.random()*42-6,z=(Math.random()-.5)*110,len=.7+Math.random()*1.3
    positions.set([x,y,z,x-.22,y-len,z],i*6)
  }
  rainGeo.setAttribute('position',new THREE.BufferAttribute(positions,3))
  const rainMat=new THREE.LineBasicMaterial({color:0xb8d4ee,transparent:true,opacity:.5,depthWrite:false})
  const rain=new THREE.LineSegments(rainGeo,rainMat);rain.visible=false;rain.frustumCulled=false;scene.add(rain)
  function spawnRain(cam,e,delta){
    rain.visible=e.rain>.02
    if(!rain.visible)return
    const p=rainGeo.attributes.position.array,fall=delta*(26+e.rain*22)
    for(let i=0;i<drops;i++){
      p[i*6+1]-=fall;p[i*6+4]-=fall
      if(p[i*6+4]<-8){
        const y=34+Math.random()*10,x=(Math.random()-.5)*110,z=(Math.random()-.5)*110,len=.7+Math.random()*1.3
        p[i*6]=x;p[i*6+1]=y;p[i*6+2]=z;p[i*6+3]=x-.22;p[i*6+4]=y-len;p[i*6+5]=z
      }
    }
    rainGeo.attributes.position.needsUpdate=true
    rainMat.opacity=.3+e.rain*.35
    rain.position.set(cam.position.x,0,cam.position.z)
  }

  function showAgo(sel,ms){
    const el=$(sel);if(!el)return
    if(ms==null||!isFinite(ms)){el.hidden=true;return}
    el.hidden=false
    el.textContent='+'+(ms/1000).toFixed(3)
    el.dataset.sign=ms>=0?'minus':'plus'
  }
  function formatTime(ms){const s=ms/1000;return Math.floor(s/60)+':'+(s%60).toFixed(3).padStart(6,'0')}

  function updateHudClock(){
    const e=conditions.env
    hud.update(car,e,conditions)
    clockEl.textContent=e.clock
    weatherEl.textContent=e.label
    const w=$('#conditions');if(w)w.dataset.weather=e.weather
    const lapEl=$('#lap');if(lapEl)lapEl.hidden=!running
    const bestEl=$('#best');if(bestEl)bestEl.hidden=!(running&&conditions.best)
    const deltaEl=$('#delta');if(deltaEl)deltaEl.hidden=!running||!conditions.lastDelta
  }
  updateHudClock()

  const tap=(el,fn)=>{if(el)el.addEventListener('click',ev=>{ev.preventDefault();fn();if(running)draw(0)})}
  tap(clockEl,()=>conditions.randomizeTime())
  tap(weatherEl,()=>conditions.randomizeWeather())

  const lightBtn=$('#lights'),drsBtn=$('#drs'),camBtn=$('#camera'),pauseBtn=$('#pause')
  if(lightBtn)lightBtn.addEventListener('click',()=>{options.lights=!options.lights;lightBtn.classList.toggle('on',options.lights);draw(0)})
  if(drsBtn){drsBtn.disabled=!running;drsBtn.addEventListener('click',()=>{if(!drsBtn.disabled)toggleDRS(car);draw(0)})}
  if(camBtn)camBtn.addEventListener('click',()=>{options.camera=chase?'cockpit':'chase';saveOptions();location.reload()})
  if(pauseBtn)pauseBtn.addEventListener('click',()=>{if(window.pauseGame)window.pauseGame()})

  function start(){
    running=true;timedOut=false;runningSince=performance.now();last=0
    if(drsBtn)drsBtn.disabled=false
    updateHudClock()
    draw(0)
    last=performance.now()
    if(!preview)raf=requestAnimationFrame(draw)
  }
  function stop(){
    running=false;cancelAnimationFrame(raf)
    if(drsBtn)drsBtn.disabled=true
    updateHudClock()
    draw(0)
  }
  function reset(){
    cancelAnimationFrame(raf)
    restore(car)
    conditions.resetClock()
    updateHudClock()
  }
  function restore(car){
    const fresh=newCar()
    Object.assign(car,fresh,{tyre:fresh.tyre})
    car.tyre=fresh.tyre
    car.launch=true
  }
  window.__game={start,stop,reset,draw,conditions,car,env:()=>conditions.env}
  // expose pause hook
  window.gamePause=()=>{if(running){stop();if(window.onPause)window.onPause()}}
  window.gameResume=()=>{reset();running=false;if(window.onResume)window.onResume()}
  window.gameStart=()=>{start()}
  window.gameStop=()=>{stop()}
  // register atmospheric hooks for refresh
  window.__atmo=atmosphere
  function spawnRainFallback(){}
  if(!preview)draw(0)
  return {start,stop,reset,draw,conditions,car,updateHudClock,scene,camera,renderer}
}
