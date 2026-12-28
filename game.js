import {circuitDiagram,driverPlate,arrangePlates,projectPlate} from './race-graphics.js'
import {line,speedPlan} from './trajectory.js'
import {roadProfile} from './road-profile.js'
import {spectators} from './spectators.js'
import {gridGap} from './standings.js'
import {updateRear} from './rear-signals.js'
import {localRace} from './local-race.js'
import {parked} from './race-control.js'
import {raceResponse,hoistHeight} from './race-response.js'
import {MotionBuffer} from './ghost-motion.js'
import {createContacts} from './contacts.js'
import * as T from 'three'
import {landmarks} from './landmarks.js'
import {suzuka,monaco,yas} from './circuit.js'
import {pitCover,galleryCover} from './track.js'
import {recenter,tiltAxis} from './tilt-input.js'
import {landscape,markerPlan} from './scenery.js'
import {at,trackside,clamp,heading,wrap,pitStart,pitGuidance,pitLimitKmh,teamBox,timingLine,length,lampSpacing,lampX,WIDEN} from './track.js'
import {makeCar} from './race-car.js'
import {loadSlicks} from './slicks.js'
import {makeLapDelta} from './steering-oled.js'
import {loadGlove} from './hand-shape.js'
import {makeCockpit} from './cockpit.js'
import {roadAttitude,viewHeading,mountDirection,cameraBank,labelClearance,cornerLook,helmetTravel,driverMotion,mountVibration,shiftMotion} from './onboard.js'
import {openCarView} from './car-view.js'
import {makeGuidance} from './guidance.js'
import {makeSmoke,trackFragments} from './effects.js'
import {makeSparks,plankContact} from './underbody.js'
import {heatDiscs} from './brakes.js'
import {makeSpray} from './spray.js'
import {rivalImpact,advance,step,newCar,toggleDRS,fitTyres,changeTyres,updateSurface,toggleBoost,boostAvailable,energyPercent,towToBox} from './drive.js'
import {packCondition,servicePlan,serviceClock,setDurability,limping} from './damage.js'
import {makeCrew,makeStall} from './pit-crew.js'
import {makeDebris} from './debris.js'
import {makeTelemetry} from './telemetry.js'
import {tyres} from './tyres.js'
import {audible,unlock,foamSound,motor,quiet,rival,pitSounds,signalSound} from './engine.js'
import {preparePowerUnit} from './power-unit.js'
import {makeGarage} from './garage.js'
import {bindPads} from './touch.js'
import {createConditions,WEATHER,MOMENTS} from './conditions.js'
import {makeAtmosphere} from './atmosphere.js'
import {moveClouds,cloudShade} from './clouds.js'
import {rainExposure} from './wet-grip.js'
import {wakeWater} from './visor.js'
import {RED_MS,GREEN_MS,raceRedTime,raceSignal,nextSignal,seatLoad,gridRev} from './launch.js'
import {createFrameRate,HIGH_FLOOR} from './frame-rate.js'
import {liveReflections,reflective} from './reflections.js'
import {makePicture} from './picture.js'
import {diagnostics} from './diagnostics.js'

// Three normally descends into hidden nodes even when they aren't drawn.
// These are visual branches only; physics and camera use their own poses.
function visibleMatrices(force){
  if(this.visible)T.Object3D.prototype.updateMatrixWorld.call(this,force)
}

export async function createGame(view,options,events){
  let contacts,chunks,crowd,atmosphere,live,meter,raf=0
  const coarse=matchMedia('(pointer:coarse)').matches
  const renderer=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance',canvas:view.canvas,stencil:false,alpha:false})
  const gl=renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info')
  const software=debug&&/SwiftShader|llvmpipe|software/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  const limited=software||(navigator.deviceMemory??8)<=4
  // On tiled phone GPUs, avoid a 4x colour/depth buffer and a second full
  // resolution resolve. Filter the displayed edges in a single final pass.
  const mobile=coarse||limited
  const picture=makePicture(renderer,options.quality!=='low'&&!mobile?4:0)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  const camera=new T.PerspectiveCamera(66,1,.08,810),scene=new T.Scene()
  window.addEventListener("pagehide",event=>{
    if(event.persisted)return
    cancelAnimationFrame(raf);contacts?.free();chunks?.dispose();crowd?.dispose()
    const assets=new Set()
    scene.traverse(o=>{
      if(o.geometry)assets.add(o.geometry)
      if(o.isInstancedMesh)assets.add(o)
      if(o.material)for(const m of [o.material].flat()){assets.add(m);for(const v of Object.values(m))if(v?.isTexture)assets.add(v)}
    })
    for(const item of assets)item.dispose()
    atmosphere?.glass.dispose();scene.environment?.dispose();live?.dispose();picture.dispose()
    meter?.dispose();renderer.dispose()
  })
  const sun=new T.DirectionalLight(0xfff1dd,2.5),lightVector=new T.Vector3(-.94,1.05,.08).multiplyScalar(54)
  const hemi=new T.HemisphereLight(0xe0ecff,0x695e5a,.98)
  scene.add(hemi,sun,sun.target)
  // Filmic tone mapping and a consistent colour pipeline add depth to the PBR
  // car, garage and kerbs without adding a post-processing pass.
  renderer.outputColorSpace=T.SRGBColorSpace
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=software||options.quality==='low'||(coarse&&options.quality!=='high')?T.PCFShadowMap:T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true
  sun.castShadow=true
  const mapSize=software?512:options.quality==='high'?2048:coarse||limited?768:1024
  sun.shadow.mapSize.set(mapSize,mapSize)
  Object.assign(sun.shadow.camera,{near:1,far:150})
  sun.shadow.bias=-.00022;sun.shadow.normalBias=.015
  let dirty=true
  let slicks
  const filtering=options.quality==='high'?16:coarse||limited?2:4
  ;[contacts,chunks,slicks]=await Promise.all([createContacts(step),landscape(scene,software,()=>{dirty=true},picture.samples>0,Math.min(filtering,renderer.capabilities.getMaxAnisotropy()),roadProfile(line,speedPlan(1)),renderer.capabilities.getMaxAnisotropy()),loadSlicks(),loadGlove()])
  const conditions=createConditions()
  conditions.setFixed({time:!!options.fixTime,weather:!!options.fixWeather})
  atmosphere=makeAtmosphere(scene)
  // Extra passes keep the same lights, so materials never switch programs.
  for(const light of [hemi,sun])light.layers.enableAll()
  live=liveReflections(renderer,scene,chunks.uniforms,atmosphere.sky)
  let env=conditions.advance(0)
  // Four pooled point lights cover the two nearest lamp stations on both
  // sides. Gaussian weights overlap between masts, so the light on the car
  // bodywork does not pop when the player passes a lamp.
  const lampLights=[0,1,2,3].map(()=>{const l=new T.PointLight(0xffe6c8,0,42,1.7);l.layers.enableAll();scene.add(l);return l})
  const garage=makeGarage();scene.add(garage)
  preparePowerUnit()
  const guide=makeGuidance(scene)
  crowd=spectators(scene,limited||options.quality==='low')
  const wheel=suzuka?landmarks(scene):null
  scene.fog=new T.FogExp2(0xffffff,0)
  const {mesh:car,animate:animateCar,setTeam,makeGhost,pieces,spares}=makeCar(options.team,slicks);scene.add(car)
  const dust=makeSmoke(scene,52,true),fragments=trackFragments(scene,coarse||software,dust)
  const debris=makeDebris(scene,pieces,markerPlan,undefined,fragments.scatter),stall=makeStall(scene),crew=makeCrew(scene,pieces,spares,options.team)
  let repair=null,inspection=null
  const telemetry=makeTelemetry(view.root),health=view.root.querySelector('#health')
  car.traverse(m=>{if(m.isMesh&&!m.material.transparent){m.castShadow=true;m.receiveShadow=true}})
  const sparks=makeSparks(scene,coarse||software)
  const tilt=new T.Quaternion(),mount=new T.Quaternion(),inverse=new T.Quaternion(),pivot=new T.Vector3(),flightAngles=new T.Euler()
  const smoke=makeSmoke(scene,software||options.quality==='low'?56:108)
  const spray=makeSpray(scene,software||coarse)
  const drs=view.root.querySelector('#drs'), pitLimit=view.root.querySelector('#pitLimit')
  const minimap=view.root.querySelector('#minimap')
  const mapRivals=minimap.querySelector('#mapRivals')
  const hazard=minimap.querySelector('#mapHazard'),pacer=minimap.querySelector('#mapPacer')
  const conditionsEl=view.root.querySelector('#conditions'),clockEl=view.root.querySelector('#clock'),weatherEl=view.root.querySelector('#weather')
  function pressDRS(){
    if(!running||c.service)return
    if(options.camera==='cockpit')cockpit?.press('drs')
    toggleDRS(c);dirty=true
  }
  drs.onclick=pressDRS
  const powerPair=view.root.querySelector('#powerPair'),boost=powerPair.querySelector('#boost'),charge=boost.querySelector('b')
  function pressBoost(){
    if(!running||(!c.boost&&!boostAvailable(c)))return
    if(options.camera==='cockpit')cockpit?.press('es')
    toggleBoost(c);dirty=true
  }
  boost.onclick=pressBoost
  let lastEnergy=''
  function energyHud(){
    const percent=energyPercent(c),available=boostAvailable(c)
    const key=`${percent}/${available}/${c.boost}/${c.pit}`
    if(lastEnergy===key)return
    lastEnergy=key;powerPair.hidden=c.pit
    boost.disabled=!available&&!c.boost;boost.setAttribute('aria-pressed',String(c.boost))
    const status=!percent?'피트박스에서 교체':!available?'사용 제한':c.boost?'켜짐':'꺼짐'
    boost.title=`배터리 부스트 (B) · ${status}`
    boost.setAttribute('aria-label',`배터리 부스트 ${percent}% ${status}`)
    boost.style.setProperty('--charge',percent+'%')
    charge.textContent=percent+'%'
  }
  const weatherMenu=document.createElement('div'),timeMenu=document.createElement('div')
  for(const [menu,id,label,opener] of [[weatherMenu,'weatherMenu','날씨 선택',weatherEl],[timeMenu,'timeMenu','시간 선택',clockEl]]){
    menu.id=id;menu.className='skyMenu';menu.hidden=true;menu.setAttribute('role','group');menu.setAttribute('aria-label',label)
    view.root.append(menu);opener.setAttribute('aria-controls',id)
  }
  const showTime=open=>{timeMenu.hidden=!open;clockEl.setAttribute('aria-expanded',String(open));if(open)timeMenu.firstChild.focus({preventScroll:true})}
  for(const [key,{label}] of [...Object.entries(MOMENTS),['random',{label:'무작위'}]]){
    const button=document.createElement('button');button.textContent=label;button.dataset.key=key
    button.onclick=()=>{
      showTime(false);clockEl.focus({preventScroll:true})
      if(options.fixTime||events.isGuest())return
      if(key==='random')conditions.randomizeTime();else conditions.setMoment(key)
      events.sendEnv(conditions.snapshot());dirty=true
      if(running)draw(0)
    }
    timeMenu.append(button)
  }
  clockEl.onclick=()=>{if(!options.fixTime&&!events.isGuest()){showWeather(false);showTime(timeMenu.hidden)}}
  const showWeather=open=>{
    weatherMenu.hidden=!open;weatherEl.setAttribute('aria-expanded',String(open))
    if(open){
      for(const b of weatherMenu.children)b.setAttribute('aria-pressed',String(b.dataset.key===conditions.env.weather))
      weatherMenu.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})
    }
  }
  for(const [key,preset] of Object.entries(WEATHER)){
    const button=document.createElement('button');button.textContent=preset.label;button.dataset.key=key
    button.onclick=()=>{
      showWeather(false);weatherEl.focus({preventScroll:true})
      if(options.fixWeather||events.isGuest())return
      conditions.changeWeather(key);events.sendEnv(conditions.snapshot());dirty=true
      if(running)draw(0)
    }
    weatherMenu.append(button)
  }
  weatherEl.onclick=()=>{if(!options.fixWeather&&!events.isGuest()){showTime(false);showWeather(weatherMenu.hidden)}}
  document.addEventListener('pointerdown',e=>{if(!weatherMenu.hidden&&!weatherMenu.contains(e.target)&&e.target!==weatherEl)showWeather(false);if(!timeMenu.hidden&&!timeMenu.contains(e.target)&&e.target!==clockEl)showTime(false)},true)
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!timeMenu.hidden){showTime(false);clockEl.focus();e.stopImmediatePropagation()}else if(e.key==='Escape'&&!weatherMenu.hidden){showWeather(false);weatherEl.focus();e.stopImmediatePropagation()}},true)
  pitLimit.textContent=`피트 ${pitLimitKmh} km/h`
  const pitHint=view.root.querySelector('#pitHint'),fitted=view.root.querySelector('#fitted'),reservation=view.root.querySelector('#tyreReservation'),brakeLabel=view.root.querySelector('#brakeLabel')
  const tyreCode=fitted.querySelector('#tyreCode')
  const frameRate=createFrameRate()
  meter=diagnostics(renderer,frameRate,()=>chunks?.streaming(),()=>pictureScale())
  // Begin the next race at the resolution this device settled on last time.
  // High quality also keeps how many of its steps were in use.
  let settled=1,settledHigh=[1,0],tuned=options.quality,glow=0
  try{
    settled=Number(localStorage.getItem('triple-scale'))||1
    const [share,steps]=(localStorage.getItem('triple-high')||'').split('/').map(Number)
    if(share>=HIGH_FLOOR&&share<=1&&steps>=0)settledHigh=[share,steps]
  }catch{}
  function restoreQuality(){
    tuned=options.quality
    if(tuned==='auto')frameRate.restore(settled)
    else if(tuned==='high')frameRate.restore(...settledHigh)
    else frameRate.restore(1)
  }
  let c,running=false,previous=0,acc=0,gamepad,buttons=[],lastCamera,awaitBrakeRelease=false
  let lastShadow=-Infinity,lastHud=-Infinity,smokeAcc=0,netClock=0,envClock=0,adjustResolution=false
  const keys=new Set(),touches=bindPads(view.root,recordInput),input={steer:0,gas:0,brake:0}
  const changes=[]
  // Start each grid silent, even if the previous race already unlocked audio.
  // The press and release are both user gestures on mobile browsers.
  let ignition=false,padGas=false
  function throttleAudio(gas){
    if(gas>.05)ignition=true
    if(ignition&&!audible()&&!document.hidden)unlock()
  }
  function syncDurability(){
    const enabled=options.durability!==false
    health.hidden=!enabled
    if(!c||enabled===c.durability)return
    setDurability(c,enabled);telemetry.reset();dirty=true;netClock=.04
  }
  const action={KeyA:'left',KeyD:'right',ArrowLeft:'left',ArrowRight:'right',ArrowUp:'gas',KeyW:'gas',ArrowDown:'brake',KeyS:'brake',Space:'brake'}
  function reset(){
    keys.clear()
    touches.clear();changes.length=0
  }
  const ratios={quality:.67,balanced:.58,speed:.50}
  const pictureScale=()=>Math.min(ratios[options.upscale]??1,options.quality==='auto'||options.quality==='high'?frameRate.scale:1)
  const timingPanel=view.root.querySelector('#raceTower'),tagPosition=new T.Vector3()
  let towerRect,canvasRect
  if(window.ResizeObserver)new ResizeObserver(()=>{towerRect=null}).observe(timingPanel)
  function resize(){
    towerRect=null
    if(inspection)return inspection.resize()
    minimap.toggleAttribute('hidden',!options.mini)
    const w=view.canvas.clientWidth,h=view.canvas.clientHeight
    if(!w||!h)return
    const dpr=devicePixelRatio||1
    const autoPixels=software?320000:limited?(coarse?760000:1150000):coarse?1500000:3300000
    const highPixels=limited?2500000:coarse?4200000:8294400
    const ratio=options.quality==='auto'?Math.min(Math.max(dpr,coarse?1:1.25),2,Math.sqrt(autoPixels/(w*h))):options.quality==='high'?Math.min(Math.max(dpr,1.65),2,Math.sqrt(highPixels/(w*h))):options.quality==='medium'?Math.min(dpr,1.5):Math.min(.85,Math.sqrt(600000/(w*h)))
    dirty=true
    const scale=Math.min(renderer.capabilities.maxTextureSize/Math.max(w,h),Math.max(.15,ratio))
    if(view.canvas.width!==Math.floor(w*scale)||view.canvas.height!==Math.floor(h*scale))renderer.setDrawingBufferSize(w,h,scale)
    const lean=options.quality==='low'||options.quality==='auto'&&(software||frameRate.scale<.8)
    chunks.detail(options.quality==='high'&&renderer.capabilities.maxTextureSize>=2048)
    camera.aspect=w/h;camera.far=lean?425:775;camera.updateProjectionMatrix()
    view.fps.hidden=!options.meter
    // Keep the shader variant stable on resolution changes. At low detail
    // turn down the existing shadow sampler and stop rendering its pass.
    renderer.shadowMap.enabled=options.quality==='high'||(!software&&options.quality!=='low'&&!(coarse&&options.quality==='auto'))
    sun.shadow.intensity=lean?0:1
    const radius=options.quality==='high'?38:25
    Object.assign(sun.shadow.camera,{left:-radius,right:radius,bottom:-radius,top:radius})
    sun.shadow.camera.updateProjectionMatrix()
  }
  function gamepadInput(){
    gamepad=null
    try{
      const pads=navigator.getGamepads?.()
      if(pads)for(let i=0;i<pads.length;i++)if(pads[i]?.connected){gamepad=pads[i];break}
    }catch{}
    const pressed=Math.max(gamepad?.buttons[7]?.value||0,gamepad?.buttons[0]?.value||0)>.05
    if(pressed!==padGas){padGas=pressed;throttleAudio(+pressed)}
    if(!gamepad)return
    if(gamepad.buttons[9]?.pressed&&!buttons[9])events.pause()
    if(gamepad.buttons[3]?.pressed&&!buttons[3])events.camera()
    if(gamepad.buttons[5]?.pressed&&!buttons[5])pressDRS()
    if(gamepad.buttons[4]?.pressed&&!buttons[4])pressBoost()
    for(let i=0;i<gamepad.buttons.length;i++)buttons[i]=gamepad.buttons[i].pressed
  }
  function readInput(target){
    function pressed(id){return Number(keys.has(id)||touches.pressed(id))}
    const axis=gamepad?.axes[0]||0,rawSens=clamp(Number(options.sensitivity)||1,.5,2)
    const btnSteer=pressed('right')-pressed('left')
    const d=options.deadzone,u=clamp((Math.abs(axis)-d)/(1-d),0,1)
    const padSteer=Math.sign(axis)*Math.pow(u*(1-options.curve+options.curve*u*u),1/rawSens)
    target.steer=btnSteer||padSteer||(options.tilt?tiltAxis():0)
    target.gas=Math.max(pressed('gas'),gamepad?.buttons[7]?.value||0,gamepad?.buttons[0]?.value||0)
    target.brake=Math.max(pressed('brake'),gamepad?.buttons[6]?.value||0,gamepad?.buttons[1]?.value||0)
    if(awaitBrakeRelease){
      awaitBrakeRelease=target.brake>.05
      target.brake=0
    }
  }
  function recordInput(){
    if(!running)return
    const next={time:performance.now()};meter?.input(next.time);readInput(next);changes.push(next)
    throttleAudio(next.gas)
  }
  let vibration=0,priority=0
  function pulse(force,duration){
    const now=performance.now()
    if(!options.haptic||now<vibration&&force<=priority)return
    vibration=now+duration+48;priority=force
    try{
      const rumble=gamepad?.vibrationActuator
      if(rumble?.playEffect)rumble.playEffect('dual-rumble',{duration,strongMagnitude:force*force,weakMagnitude:force}).catch(()=>{})
      else navigator.vibrate?.(duration)
    }catch{/* Some embedded browsers restrict vibration. */}
  }
  function surfaceFeedback(){
    const v=Math.abs(c.speed)
    if(!options.haptic||c.service||gridLocked)return
    if(Math.abs(c.steer)>.96&&Math.abs(input.steer)>.94){
      // End-stop pulses have priority over the normal rolling sensation.
      pulse(.72,29)
      return
    }
    if(v<4||performance.now()<vibration)return
    if(c.kerb)pulse(.61,Math.round(clamp(1600/v,13,42)))
    else if(c.rough)pulse(.5,35)
    else if(c.skid>.32||c.brake>.66)pulse(.26+.26*Math.max(c.brake,c.skid),21)
    else if(v>47){
      const load=Math.min(1,Math.abs(c.load))
      pulse(.09+.15*load+v*.0007,Math.round(9+load*9))
      vibration+=Math.max(40,245-v*1.4-load*74)
    }
  }
  window.addEventListener('keydown',e=>{
    if(e.code==='KeyE'&&!e.repeat)pressDRS()
    if(e.code==='KeyB'&&!e.repeat&&!e.ctrlKey&&!e.metaKey)pressBoost()
    if(!running||!action[e.code])return
    if(e.code==='Space'&&e.target.closest('button'))return
    e.preventDefault()
    if(e.repeat)return
    keys.add(action[e.code]);recordInput()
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
  const bank=new T.Vector3(),aim=new T.Vector3(),direction=new T.Vector3(),focus=new T.Vector3()
  const cockpit=makeCockpit(options.team)
  const roadPose={grade:0,preview:0}
  car.add(cockpit.mesh);reflective(car)
  car.traverse(o=>{
    if(o.isLight)o.layers.enableAll()
    else if(o.isMesh&&!o.material.transparent)o.layers.enable(4)
  })
  for(const obj of [garage,crew.group,...car.children])obj.updateMatrixWorld=visibleMatrices
  const helmet={x:0,z:0},rig={bank:0,rate:0,brake:0,pulse:0,phase:0}
  let lastProbe=-Infinity,drivingView,gaze=0,roll=0,zoom=0,pull=0,seat=0,lights=-1,lastSteer=0
  let redMs=RED_MS
  let gridEpoch=0,pausedAt=0,sharedGrid=false,gridLocked=true,warming=true,lastPaint=0,signalTimer
  const gridSignal=view.root.querySelector('#gridSignal')
  // The DOM signal also runs between animation frames. A slow GPU or a
  // background frame cap must not make the multiplayer start clock drift.
  function updateSignal(){
    const elapsed=performance.now()-gridEpoch
    const next=warming?1:raceSignal(elapsed,redMs)
    if(next!==lights){
      if(!warming&&running&&next>0&&next>lights)signalSound(next,options)
      dirty=true;lights=next
      gridSignal.hidden=!lights
      for(let i=0;i<5;i++)gridSignal.children[i].className=lights===6?'go':i<lights?'red':''
    }
    return elapsed
  }
  function scheduleSignal(){
    clearTimeout(signalTimer)
    if(!running)return
    const elapsed=updateSignal()
    if(elapsed<redMs+GREEN_MS){
      const boundary=nextSignal(elapsed,redMs)
      signalTimer=setTimeout(scheduleSignal,Math.max(1,boundary-elapsed))
    }
  }
  const mapCenter=new T.Vector3(),samplePoint=new T.Vector3(),carPoint=new T.Vector3()
  const {project:fullPoint,route:fullPath,sectors,finish,angle}=circuitDiagram()
  const mapPlot=minimap.querySelector('#mapPlot'),marks=minimap.querySelector('#sectorMarks')
  marks.querySelectorAll('text').forEach((node,i)=>node.setAttribute('transform','translate('+sectors[i]+')'))
  marks.querySelector('#mapFinish').setAttribute('transform','translate('+finish+') rotate('+angle+')')
  let shownPlace,shownLaps,shownTime=''
  let mapS=-1,mapYaw=0,lastEnv='',fullMap=false,lastMapUpdate=-Infinity
  function updateMap(s,x){
    const raceMap=!!local||ghosts.size>0||sharedGrid
    const full=raceMap&&options.fullRaceMap
    if(fullMap!==full){
      fullMap=full;mapS=-1;lastMapUpdate=-Infinity
      hazard.setAttribute('hidden','');pacer.setAttribute('hidden','')
      minimap.classList.toggle('fullCourse',full)
      marks.toggleAttribute('hidden',!full)
      if(full)mapPlot.removeAttribute('mask')
      else mapPlot.setAttribute('mask','url(#mapFade)')
      minimap.querySelector('svg').setAttribute('viewBox',full?'-130 -90 260 180':'-94 -175 188 221')
      minimap.setAttribute('aria-label',full?'전체 코스와 상대 차량 위치':'진행 방향과 다음 코너')
      if(full){minimap.querySelector('#routeBase').setAttribute('d',fullPath);view.route.setAttribute('d',fullPath);view.line.setAttribute('d','')}
    }
    const now=performance.now()
    if(now-lastMapUpdate<42)return
    lastMapUpdate=now
    const yaw=Math.atan2(direction.z,direction.x)
    const center=at(s,0,0,mapCenter),dx=Math.cos(yaw),dz=Math.sin(yaw)
    const project=full?fullPoint:pt=>{
      const a=pt.x-center.x,b=pt.z-center.z
      return `${((b*dx-a*dz)*.405).toFixed(1)},${(-(a*dx+b*dz)*.405).toFixed(1)}`
    }
    if(raceMap){
      for(const g of ghosts.values()){
        const p=g.bot?g.bot.pose:g.motion,visible=g.mapActive
        g.marker.toggleAttribute('hidden',!visible)
        if(visible)g.marker.setAttribute('transform',`translate(${project(at(p.s,p.x,0,samplePoint))})`)
      }
      const flags=local?.flags||remote
      const job=flags?.job,sc=flags?.level===4&&flags.sc
      hazard.toggleAttribute('hidden',!job);pacer.toggleAttribute('hidden',!sc)
      if(job)hazard.setAttribute('transform',`translate(${project(at(job.s,0,0,samplePoint))})`)
      if(sc){
        pacer.setAttribute('transform',`translate(${project(at(sc.s,sc.x,0,samplePoint))})`)
        pacer.setAttribute('fill',sc.signal==='green'?'#52ff90':'#ffe435')
      }
    }else{hazard.setAttribute('hidden','');pacer.setAttribute('hidden','')}
    view.dot.setAttribute('transform',`translate(${project(at(s,x,0,samplePoint))})`)
    if(full)return
    if(Math.abs(mapS-s)<.5&&Math.abs(mapYaw-yaw)<.008)return
    mapS=s;mapYaw=yaw
    let path='M'
    for(let d=-115;d<442;d+=8)path+=project(at(s+d,0,0,samplePoint))+' '
    view.route.setAttribute('d',path)
    const distance=wrap(timingLine-s+115)-115
    view.line.setAttribute('d',distance<442?`M${project(at(timingLine,-37,0,samplePoint))} L${project(at(timingLine,37,0,samplePoint))}`:'')
  }
  const ghosts=new Map(),ghostUp=new T.Vector3(0,1,0),ghostFront=new T.Vector3(),ghostSide=new T.Vector3(),ghostBank=new T.Vector3(),ghostBasis=new T.Matrix4(),ghostNeg=new T.Vector3(),ghostAt=new T.Vector3()
  let ghostRoster=[],ownId=null,solid=false,gridSlot=0,local=null
  const respond=raceResponse(scene,view.root.querySelector('#flagNotice'),()=>{dirty=true},reduced)
  let remote=null,sharedFlags=false,cleared=new Set(),receivedAt=0
  function setFlags(enabled){
    local?.setFlags(enabled);sharedFlags=sharedGrid&&enabled
    remote=sharedFlags?{sc:parked(),level:0}:null
    if(c)c.control=c.hazards=null
    cleared.clear();dirty=true
  }
  function control(state,rule){
    if(!sharedFlags||!c||local)return
    receivedAt=performance.now();remote=state
    c.control=c.service||c.pit?null:rule
  }
  const plates=[]
  function dropGhost(id){
    const g=ghosts.get(id);if(!g)return
    g.marker.remove()
    debris.drop(g.rig.pieces)
    scene.remove(g.rig.group);g.rig.dispose();g.label.material.map?.dispose();g.label.material.dispose();ghosts.delete(id)
  }
  function paintGhost(g,player){
    g.shownRank=null;g.name=player.name||'게스트';g.color=player.color||'#ffb923';g.slot=player.slot??0
    g.label.material.map?.dispose();g.label.material.map=driverPlate(g.name,g.color,g.rank);g.label.material.needsUpdate=true
    g.rig.material.color.set(g.color);if(!solid)g.rig.material.emissive.set(g.color)
    g.marker.setAttribute('fill',g.color)
  }
  function setGhosts(players=[],selfId=null,physical=false){
    ownId=selfId
    if(c&&!local&&selfId==null)c.rank=null
    gridSlot=players.find(p=>p.id===selfId)?.slot??0
    if(solid!==physical){
      for(const id of ghosts.keys())dropGhost(id)
      solid=physical
    }
    ghostRoster=Array.isArray(players)?players:[]
    const keep=new Map()
    for(const p of ghostRoster)if(p&&p.id!==selfId)keep.set(p.id,p)
    for(const id of [...ghosts.keys()])if(!keep.has(id))dropGhost(id)
    for(const [id,p] of keep){
      let g=ghosts.get(id)
      if(!g){
        if(!makeGhost)continue
        const rig=makeGhost(p.color||'#ffb923',solid)
        rig.group.updateMatrixWorld=visibleMatrices
        if(solid)reflective(rig.group)
        for(const child of rig.group.children)if(child.isGroup)child.updateMatrixWorld=visibleMatrices
        const label=new T.Sprite(new T.SpriteMaterial({transparent:true,depthWrite:false,depthTest:true,toneMapped:false}))
        label.position.set(0,1.92,0);label.scale.set(2.05,.52,1);label.renderOrder=9;rig.group.add(label)
        rig.group.visible=false;scene.add(rig.group)
        const marker=document.createElementNS('http://www.w3.org/2000/svg','circle')
        marker.setAttribute('r','4.6');marker.setAttribute('hidden','');mapRivals.append(marker)
        g={rig,label,plate:{label},marker,motion:new MotionBuffer(length)};ghosts.set(id,g)
      }
      if(g.name!==p.name||g.color!==p.color||g.slot!==p.slot)paintGhost(g,p)
    }
  }
  function peerState(id,state,stamp){
    const g=ghosts.get(id)
    if(!g||!state||!Number.isFinite(state.s)||!Number.isFinite(state.x))return
    g.motion.push(state,performance.now(),stamp)
  }
  const cameraForward=new T.Vector3(),relative=new T.Vector3()
  function updateGhosts(now,delta,economical){
    camera.getWorldDirection(cameraForward)
    if(timingPanel.hidden||!options.leaderboard)towerRect=null
    else if(!towerRect&&ghosts.size){
      // Invalidate on a layout change, not on every frame or telemetry update.
      towerRect=timingPanel.getBoundingClientRect()
      canvasRect=view.canvas.getBoundingClientRect()
    }
    let changed=false
    const tangent=Math.tan(camera.fov*Math.PI/360),cone=1/Math.sqrt(1+tangent*tangent*(1+camera.aspect**2))
    const plateHeight=clamp(16/(canvasRect?.height||window.innerHeight),.023,.038)
    const pixels=Math.min(options.quality==='high'?Infinity:900,renderer.domElement.height)
    const projectionScale=1440*tangent/Math.max(1,pixels)*(economical?1.75:options.quality==='auto'?1.25:1)
    let nearest=70,across=0,along=70,speed=0,wake=0
    for(const g of ghosts.values()){
      g.mapActive=g.bot?!g.bot.retired:running&&g.motion.sample(now,delta,solid)
      if(!g.mapActive){
        if(g.rig.group.visible)dirty=true
        g.rig.group.visible=false;continue
      }
      const motion=g.bot||g.motion
      const {s,x,yaw,st:steer,v}=g.bot?local.sample(g.bot):motion
      const brake=motion.br
      if(gridLocked&&g.bot)updateRear(motion.rear,delta,0,false,false,0,0,c.raining)
      // Cars share a grid spot. Fade a ghost over the last few metres so it
      // cannot fill the driver's view at the start or during an overtake.
      const ds=Math.abs(s-c.s),gap=Math.hypot(Math.min(ds,length-ds),x-c.x)
      const {damage,lift,out,service}=motion
      const detached=damage&~(g.lastDamage??damage)&63
      const elevation=motion.air?.height||motion.height||hoistHeight(motion.control?.hoist)
      if(!elevation&&!service&&sharedGrid)chunks.field.wheels(g,s-1.58,x,v,delta,env)
      if(solid&&gap<105&&!service){
        if(!elevation&&!motion.pit)fragments.gravel(g.bot||g,delta,s,x,yaw,v,damage,env.wet,0,motion.travel??yaw,.52)
        if(Math.abs(x)>4&&Math.abs(v)>1){
          const rivalCar={s,x,yaw,speed:v,travel:motion.travel,height:elevation,pit:motion.pit}
          if(debris.hit(rivalCar,g.bot??null)){
            if(gap<30)foamSound({...rivalCar.foam,speed:Math.abs(v)*(1-gap/30)})
          }
        }
        if(!g.bot&&detached)for(let i=0;i<6;i++)if(detached&(1<<i)){
          const force=clamp(18+Math.abs((g.lastSpeed??v)-v)*.84,18,65)
          debris.release(motion,{index:i,side:i<4?i%2?1:-1:Math.sign(x-(g.lastX??x))||1,normal:force,speed:g.lastSpeed??v},g.rig.pieces,null)
        }
      }
      // Local opponents can leave debris beyond the drawing distance.
      // Remote drivers report their own landings to the room owner.
      if(g.bot?.condition.fragments.length){
        for(const event of g.bot.condition.fragments)debris.release(g.bot,event,g.rig.pieces)
        g.bot.condition.fragments.length=0
      }
      g.lastX=x
      if(g.lastDamage!==damage||service||g.servicing)dirty=true
      g.lastDamage=damage;g.lastSpeed=v;g.servicing=service
      if(gap<nearest){
        nearest=gap;across=x-c.x;along=wrap(s-c.s+length/2)-length/2;speed=v
      }
      if((!solid&&gap<1.9)||gap>350){
        if(g.rig.group.visible)dirty=true
        g.rig.group.visible=false;continue
      }
      at(s,x,.028,ghostAt)
      // Skip rig, label and material work behind the camera. Keep nearby
      // spray, contacts, sound and map samples even outside the view.
      relative.subVectors(ghostAt,camera.position)
      const distance=relative.length()
      if(relative.dot(cameraForward)<distance*cone-5-elevation&&!(gap<64&&Math.max(env.wet,env.snowCover)>.012)){
        if(g.rig.group.visible)changed=true
        g.rig.group.visible=false;continue
      }
      if(g.bot)g.rank=g.bot.rank
      g.label.visible=options.driverTags&&gap>3&&gap<105&&distance>3
      if(g.label.visible&&g.rank!==g.shownRank){
        driverPlate(g.name,g.color,g.rank,g.label.material.map)
        g.shownRank=g.rank
      }
      const fade=clamp((gap-1.9)/2.9,0,1)
      g.rig.material.opacity=solid?1:.46*fade;g.label.material.opacity=clamp((gap-3)/2,0,1)*clamp((105-gap)/27,0,1)*Math.exp(-((gap*env.rainFog)**2))
      if(!g.rig.group.visible||g.rig.group.position.distanceToSquared(ghostAt)>.000001)changed=true
      const hd=heading(s)+yaw
      ghostFront.set(Math.cos(hd),(at(s+2,0,0,samplePoint).y-at(s-2,0,0,samplePoint).y)*.25,Math.sin(hd)).normalize()
      ghostSide.crossVectors(ghostFront,ghostUp).normalize()
      ghostBank.crossVectors(ghostSide,ghostFront)
      ghostNeg.copy(ghostFront).negate()
      g.rig.group.position.copy(ghostAt)
      g.rig.group.quaternion.setFromRotationMatrix(ghostBasis.makeBasis(ghostSide,ghostBank,ghostNeg))
      if(motion.rear)motion.rear.height=elevation
      if(elevation){
        g.rig.group.translateY(.36)
        g.rig.group.rotateX(motion.air?.pitch||motion.airPitch||0)
        g.rig.group.rotateZ(motion.air?.roll||motion.airRoll||0)
        g.rig.group.translateY(-.36);g.rig.group.position.y+=elevation
      }
      if(g.label.visible){
        tagPosition.copy(g.label.position).applyQuaternion(g.rig.group.quaternion).add(g.rig.group.position)
        tagPosition.applyMatrix4(camera.matrixWorldInverse)
        const rect=g.plate,depth=-tagPosition.z
        if(depth<=1)g.label.visible=false
        else{
          rect.h=plateHeight*clamp(1.22-gap*.004,.8,1.18)
          rect.w=rect.h*g.label.material.map.image.width/56
          const scale=2*depth*tangent
          projectPlate(rect,tagPosition.x/scale,tagPosition.y/scale,depth,drivingView,now,delta)
          tagPosition.x=rect.x*scale;tagPosition.y=rect.y*scale
          g.label.scale.set(rect.w*depth*2*tangent,rect.h*depth*2*tangent,1)
          if(towerRect)g.label.material.opacity*=labelClearance(tagPosition,g.label.scale,tangent,canvasRect,towerRect)
          if(g.label.material.opacity>.05&&Math.abs(rect.x)<camera.aspect*.5&&Math.abs(rect.y)<.49)plates.push(rect)
          else g.label.visible=false
        }
      }
      g.rig.group.visible=true
      g.rig.animate(delta,v,steer,brake,distance*projectionScale,tyres[motion.tyre],motion.drs,motion.rear||motion,damage,lift,out,g.bot?.discs)
      if(!elevation&&!service&&!motion.pit&&gap<150)sparks.scrape(g,delta,ghostAt,ghostSide,ghostFront,v,plankContact(s,v,false,env.wet))
      if(!elevation&&gap<64&&Math.max(env.wet,env.snowCover)>.012){
        const wet=Math.max(chunks.field.film(s,x,env.wet),env.snowCover*.78)*rainExposure(s,x)
        if(!service)wake+=fade*wakeWater(wrap(s-c.s+length/2)-length/2,x-c.x,v,wet)
        spray.emit(ghostAt,ghostFront,s,x,yaw,v,steer,wet,env.rain,fade*(1-gap/64)*(.38+1.17*env.rain+.59*env.snowCover),economical,true,env.snowCover)
      }
    }
    rival(across,along,speed,speed-c.speed)
    arrangePlates(plates,delta)
    return {wake,changed}
  }
  function tunnelDepth(s){return monaco?galleryCover(s):pitCover(s,c.x)}
  function draw(delta=0){
    env=conditions.advance(delta,events.isGuest())
    chunks.field.advance(delta,env.snowRate,env.rain)
    if(!sharedGrid)env.field=chunks.field
    else chunks.field.wheels(c,c.s-1.58,c.x,c.speed,delta,env)
    updateSurface(c,env)
    if(minimap.hidden===options.mini)minimap.hidden=!options.mini
    const viewMode=reduced&&c.air?'chase':options.camera,inside=viewMode==='cockpit'
    // Interpolate the constrained pose across both the lap seam and yaw wrap.
    const blend=gridLocked||!c.speed?0:1-acc/step
    const s=wrap(c.s+blend*(wrap(prevS-c.s+length/2)-length/2)),x=c.x+(prevX-c.x)*blend,v=Math.abs(c.speed)
    const yaw=viewHeading(c.s,c.yaw+(c.condition.rotation||0),prevS,prevYaw,blend)
    const relative=yaw-heading(s),headingOffset=Math.atan2(Math.sin(relative),Math.cos(relative))
    const motion=reduced?0:Math.min(1,v/22)
    const settle=viewMode===drivingView,dt=repair?0:Math.min(delta,.09)
    const head=reduced?0:options.headMotion
    const liveHead=head>0&&!gridLocked&&!repair&&settle
    driverMotion(rig,c,dt,viewMode,liveHead)
    const road=liveHead&&!c.air&&!c.pit?mountVibration(rig,s,v):0
    const shake=head*(road*(1+c.skid*.65)+(c.impact*.039+c.condition.shake*.028)*Math.sin(c.impact*82)+(c.condition.flat?.011*Math.sin(c.spin)*motion:0))
    const jolt=head*shiftMotion(c.shift)
    const serviceApron=c.pit&&s>=pitStart&&s<pitStart+45
    const now=performance.now()
    // A suspended tab or a late join can miss the entire green phase. Show
    // green locally before releasing the car, without a second countdown.
    // Closing the viewer repaints the paused track, not the race clock.
    if(!pausedAt){
      if(gridLocked&&!warming&&now>=gridEpoch+redMs+GREEN_MS)gridEpoch=now-redMs
      if(gridLocked||lights!==0||now<gridEpoch+redMs)updateSignal()
    }
    const busy=options.quality==='auto'&&frameRate.pressure>0
    const economical=options.quality==='low'||options.quality==='auto'&&(software||frameRate.scale<.8)
    const eased=options.quality==='high'?frameRate.level:0
    crowd(s,economical||busy||eased>1||options.quality==='auto'&&(coarse||ghosts.size>5||frameRate.scale<.95),c,env,delta,lights===6,reduced)
    chunks(s,economical?3:5,serviceApron||c.speed<-.1||Math.abs(headingOffset)>.42,lights===6?0:lights,lights===6?5:0,c.speed)
    guide(c,!repair&&options.line)
    garage.visible=s>pitStart-108&&s<pitStart+42
    const shade=clamp((x-(17+WIDEN))/4,0,1)
    lightVector.set(env.sunDir[0],Math.max(env.sunDir[1],.18),env.sunDir[2]).multiplyScalar(54)
    sun.color.setRGB(env.sunColor[0],env.sunColor[1],env.sunColor[2],T.SRGBColorSpace)
    hemi.color.setRGB(env.hemiSky[0],env.hemiSky[1],env.hemiSky[2],T.SRGBColorSpace)
    hemi.groundColor.setRGB(env.hemiGround[0],env.hemiGround[1],env.hemiGround[2],T.SRGBColorSpace)
    const tunnel=tunnelDepth(s)
    // Gradual eye adaptation confined to the physical scene, never the HUD.
    // Pupils open slowly in the dark and close fast, so daylight at the exit
    // glares for a moment before the picture settles.
    const openExposure=1.008+.095*env.night+.04*env.cloud
    const exposure=openExposure+tunnel*(.17+.4*env.day*(1-.5*env.cloud))
    const adapt=exposure>renderer.toneMappingExposure?1.7:3.4
    renderer.toneMappingExposure+=(exposure-renderer.toneMappingExposure)*(delta?-Math.expm1(-delta*adapt):1)
    const exitLight=monaco&&!reduced?clamp(renderer.toneMappingExposure-exposure,-.33,.48)*env.day*(1-.6*env.rain):0
    const p=at(s,x,.028,carPoint)
    // The cloud over the road is over the car too: less sun, nearly the same sky.
    moveClouds(env,delta,reduced)
    const overhead=cloudShade(p.x,p.z)
    sun.intensity=env.sunIntensity*(1-.504*shade)*(1-.97*tunnel)*(1-.72*overhead)
    hemi.intensity=env.hemiIntensity*(1-.45*shade)*(1-.7*tunnel)*(1-.1*overhead)+.92*tunnel
    scene.environmentIntensity=env.envIntensity*(1-.589*shade)*(1-.79*tunnel)*(1-.14*overhead)
    roadAttitude(s,x,headingOffset,reduced||c.air?0:c.speed,roadPose)
    front.set(Math.cos(yaw),roadPose.grade,Math.sin(yaw)).normalize()
    side.crossVectors(front,up).normalize()
    sun.target.position.copy(p).addScaledVector(front,9)
    sun.position.copy(sun.target.position).add(lightVector)
    // Reuse the four light slots for the two closest ceiling fixtures.
    // Their reach fades at each end of the interval so a moving car never
    // catches a reflection jumping from the rail behind it to the one ahead.
    const hotel=yas&&Math.abs(s-4221)<68
    const gallery=tunnel>0||hotel,interval=gallery?6:lampSpacing
    const lampBase=gallery?Math.floor((s-3)/6)*6+3:Math.floor(wrap(s)/lampSpacing)*lampSpacing
    const rainSoftness=1-.25*clamp(env.rain/.55,0,1)
    const lampGain=(env.lamp*rainSoftness*(1-tunnel)+tunnel)*(options.quality==='low'?0:1)*(coarse?42:60)
    if(!lampGain)for(const lamp of lampLights)lamp.intensity=0
    else for(let k=0;k<2;k++){
      const station=lampBase+k*interval>=length?0:lampBase+k*interval
      const along=wrap(s-station+length*.5)-length*.5
      const falloff=gallery?Math.max(0,1-(along/6)**2):Math.exp(-.5*(along/24)**2)
      for(let side=0;side<2;side++){
        const light=lampLights[k*2+side]
        if(monaco)light.color.setHex(gallery?(station%12<6?0xffd298:0xc1dfff):0xffe6c8)
        if(yas)light.color.setHex(hotel?(side?0x51deff:0xac63ff):gallery?0xc9f6ff:0xffe6c8)
        if(yas&&tunnel>0)trackside(station,side?16.9:10.96,-.72,light.position)
        else trackside(station,(side?1:-1)*(gallery?2.91:lampX-5),hotel?7.52:gallery?5.54:11.2,light.position)
        light.intensity=lampGain*falloff
      }
    }
    const amount=settle?-Math.expm1(-dt/.064):1
    const lean=head*cameraBank(c.load,c.bodyRoll,viewMode,c.speed)
    gaze=cornerLook(gaze,c,dt,(inside||viewMode==='tcam')&&settle&&head>0&&!gridLocked&&!repair)
    const flyingChase=c.air&&viewMode==='chase'
    if(flyingChase)roadAttitude(s,x,c.yaw,0,roadPose)
    mountDirection(direction,flyingChase?heading(s)+c.yaw:yaw,roadPose.grade,roadPose.preview,viewMode,dt,settle)
    roll+=(lean-roll)*amount
    const spread=head*7.6*Math.pow(clamp(v/105,0,1),1.32)
    zoom+=(spread-zoom)*(settle?-Math.expm1(-dt/(spread>zoom?.38:.32)):1)
    const thrust=(!repair&&!c.pit&&!gridLocked?head:0)*clamp(c.accel/12,0,1)*clamp(v/6,0,1)
    pull+=(thrust-pull)*(settle?-Math.expm1(-dt/(thrust>pull?.22:.34)):1)
    seat=inside&&liveHead&&!c.pit?seatLoad(seat,c,repair?0:Math.min(delta,.15)):0
    const pushBack=seat*head
    helmetTravel(helmet,c,dt,inside&&settle&&head>0&&!repair&&!gridLocked)
    const moving=Math.abs(rig.bank)+Math.abs(rig.rate)+rig.brake>.0002||Math.abs(helmet.x)+helmet.z>.0001||gaze!==0||Math.abs(direction.y-front.y)>.0004||Math.abs(lean-roll)>.00015||Math.abs(zoom-spread)>.002||Math.abs(pull-thrust)>.001||seat>.0005
    drivingView=viewMode
    car.position.copy(p);car.quaternion.setFromRotationMatrix(basis.makeBasis(side,bank.crossVectors(side,front),aim.copy(front).negate()))
    const hoist=hoistHeight(c.control?.hoist)
    car.position.y+=hoist
    if(c.air){
      const f=c.air
      pivot.copy(p).addScaledVector(bank,.36)
      tilt.setFromEuler(flightAngles.set(f.pitch,0,f.roll,'YXZ'))
      mount.copy(car.quaternion).multiply(tilt).multiply(inverse.copy(car.quaternion).invert())
      car.quaternion.multiply(tilt)
      car.position.sub(pivot).applyQuaternion(mount).add(pivot);car.position.y+=f.height
    }
    if(repair){
      crew.draw(c,repair.phase,car,reduced)
      // The driver's eye stays fixed. Only the external chassis rises on the jacks.
      if(!inside)car.position.y+=c.lift
    }
    const flags=local?.flags||remote
    for(const done of flags?.cleared??[])if(!cleared.has(done.id)){
      cleared.add(done.id);debris.sweep(done.s);dirty=true
    }
    if(respond(flags,c,delta))dirty=true
    if(debris.update(c,delta))dirty=true
    if(fragments.update(c,delta))dirty=true
    const gear=c.gear<0?'R':Math.abs(v)<.3?'N':String(c.gear)
    const suspension=motion&&!c.air?head*motion*c.pitch:0
    if(wheel&&!reduced)wheel.rotation.z=performance.now()*.000014
    // The powertrain is paused on the grid and on jacks, rain lights aren't.
    if(gridLocked||repair||c.release)updateRear(c.rear,delta,0,false,false,0,0,c.raining)
    animateCar(c,delta,inside,env)
    lapDelta.sample(c,repair?.elapsed||0)
    cockpit.mesh.visible=inside
    if(inside){
      if(cockpit.animate(c,gear,Math.min(delta,.085),camera.aspect,reduced,lapDelta)&&!v)dirty=true
      camera.position.copy(p).addScaledVector(front,-.156-pushBack*.042+head*helmet.z).addScaledVector(side,head*(helmet.x+rig.bank*.076)+shake*.31).addScaledVector(bank,.927+shake*.53-pushBack*.009+head*motion*c.heave*.25)
      camera.lookAt(focus.copy(camera.position).add(direction))
      // A slight downward pitch keeps both the apex and the complete LCD in view.
      // In landscape, frame the opening between the halo and the cowl. The
      // top of the wheel stays visible without filling the middle of the view.
      const eyePitch=-.104+.026*clamp((camera.aspect-1.12)/.61,0,1)
      camera.rotateY(head*(-gaze*1.14+rig.bank*.37)+shake*.23)
      camera.rotateX(eyePitch+roadPose.preview*.62+suspension*.52+jolt*.53+shake*.43-head*(helmet.z*.28+rig.brake*.013));camera.rotateZ(roll+head*rig.bank+shake*.28)
    }else if(viewMode==='tcam'){
      camera.position.copy(p).addScaledVector(front,-.184-.029*pull+.014*head*rig.brake).addScaledVector(bank,1.189+shake*.51+jolt*.54+head*motion*c.heave*.22)
      camera.lookAt(focus.copy(camera.position).addScaledVector(direction,22).addScaledVector(up,-.39))
      camera.rotateY(-head*gaze*.45)
      camera.rotateZ(roll*.55+head*rig.bank);camera.rotateX(-.143+roadPose.preview*.4+jolt*.54+shake*.39+suspension*.76)
    }else if(viewMode==='hood'){
      // Mount the front-nose camera at the tip of the nose, above the front
      // wing and clear of the halo and bodywork.
      camera.position.copy(p).addScaledVector(front,2.5-.14*pull).addScaledVector(bank,.6+shake*.5+jolt*.45+2.5*suspension)
      camera.lookAt(focus.copy(camera.position).addScaledVector(direction,21.5).addScaledVector(up,-.08))
      camera.rotateZ(roll*.36);camera.rotateX(jolt*.6+shake*.08+suspension)
    }else{
      const distance=8.65+Math.max(0,1.52-camera.aspect)*1.72+zoom*.087+pull*.84
      camera.position.copy(p).addScaledVector(direction,-distance).addScaledVector(up,2.68+shake*1.7+jolt)
      camera.lookAt(focus.copy(p).addScaledVector(direction,6.7).addScaledVector(up,1.13))
      camera.rotateZ(roll);camera.rotateX(jolt+shake*.12)
    }
    camera.position.y+=hoist*(viewMode==='chase'?.5:1)
    if(c.air){
      if(viewMode==='chase'){
        camera.position.y+=c.air.height*.52;camera.rotateX(c.air.height*.026)
      }else{
        camera.position.sub(pivot).applyQuaternion(mount).add(pivot);camera.position.y+=c.air.height
        camera.quaternion.premultiply(mount)
      }
      dirty=true
    }
    const fov=inside?2*Math.atan(clamp(1.24/camera.aspect,.555,1.44))*180/Math.PI+zoom*.55+pushBack*3.2-head*rig.brake*1.55:
      viewMode==='tcam'?57.2+zoom*.52+pull*1.1-head*rig.brake*1.15+Math.max(0,1.25-camera.aspect)*20:
      viewMode==='hood'?64+zoom*.9+Math.max(0,1.25-camera.aspect)*20:47+zoom+Math.max(0,1.25-camera.aspect)*24
    if(Math.abs(camera.fov-fov)>.01){camera.fov=fov;camera.updateProjectionMatrix()}
    const glassWasActive=atmosphere.glass.active
    scene.fog.color.setRGB(...env.fogColor,T.SRGBColorSpace)
    scene.fog.density=env.rainFog*(1-.93*tunnel)
    chunks.setConditions(env,delta,exitLight,c,flags)
    const wet=chunks.field.film(s,x,env.wet)*rainExposure(s,x)
    spray.update(delta,env,front,c.speed)
    if(running&&!c.air){
      spray.emit(p,front,s,x,c.yaw,c.speed,c.wheelAngle,Math.max(wet,(c.powder||0)*.78),env.rain,1+.2*c.skid,economical,false,c.powder||0)
    }
    // Lock-up smoke follows the near-ground tyre contact, then drifts off
    // the line. The first paired burst doesn't depend on display frame rate.
    const slide=Math.max(c.condition.slide||0,clamp((c.skid-.52)*1.8,0,1))*clamp((v-8)/16,0,1)*Math.max(0,1-3*wet)
    const smokeLevel=c.air&&!c.air.settling||c.speed<0||repair||c.raining||wet>.33?0:Math.max(c.lockSmoke,slide)
    if(smokeLevel>.01&&running){
      smokeAcc=Math.min(7,smokeAcc+Math.sqrt(smokeLevel)*delta*(economical?50:77))
      while(smokeAcc>=1&&delta>0){
        smokeAcc-=1
        const axle=slide>c.lockSmoke&&Math.random()<.58?-1.58:1.54
        // The batch advances by delta below. Offset newborn particles by
        // their own first step, so even a slow frame starts at the tyre.
        const contact=axle-v*delta*(.16+Math.random()*.78)
        for(let sign=-1;sign<=1;sign+=2){
          const i=(axle<0?2:0)+(sign>0?1:0)
          if(c.condition.broken&(1<<i))continue
          const shoulder=sign*(.85+Math.random()*.13),drift=sign*(.46+Math.random()*1.2)+env.wind*.52
          const load=clamp(1-c.load*sign*.49,.42,1.46),density=(.28+.91*smokeLevel)*load
          // Flat, dense wake laid down at the contact patch. The thinner
          // second layer rolls up the outer sidewall in the wheel vortex.
          smoke.spawn(p.x+side.x*shoulder+front.x*contact,p.y+front.y*contact+.064,p.z+side.z*shoulder+front.z*contact,
            front.x*v*.16+side.x*drift,.44+Math.random()*.91+front.y*v*.16,front.z*v*.16+side.z*drift,
            1.04+Math.random()*.68,.42+Math.random()*.24,density)
          if(axle>0&&c.lockSmoke>.13){
            const ribbon=sign*(1.04+.063*Math.random()),ahead=1.47+Math.random()*.27-v*delta*.63
            smoke.spawn(p.x+side.x*ribbon+front.x*ahead,p.y+front.y*ahead+.53+Math.random()*.19,p.z+side.z*ribbon+front.z*ahead,
              front.x*v*.63+side.x*drift,2.2+Math.random()*1.62+front.y*v*.63,front.z*v*.63+side.z*drift,
              .55+Math.random()*.39,.51+Math.random()*.27,density*.68)
          }
        }
      }
    }else smokeAcc=1
    dust.update(delta,.35+.65*env.lightLevel)
    const grounded=running&&!c.pit&&!repair&&!c.release&&(!c.air||c.air.settling)
    sparks.scrape(c,delta,p,side,front,v,grounded?plankContact(s,v,c.kerb,wet):0)
    if(c.spark)sparks.strike(p,side,front,c)
    const smokeWasActive=smoke.active
    smoke.update(delta,.3+.68*clamp(env.lightLevel,0,1)+.09*env.lamp)
    const envKey=`${env.lamp>.04?Math.floor(performance.now()/1000):0}/${Math.round(env.time*4800)}/${env.weather}/${Math.round(env.cloud*40)}/${Math.round(env.rain*40)}/${Math.round(env.wet*40)}/${Math.round(env.lamp*20)}/${env.fixedTime?1:0}/${env.fixedWeather?1:0}`
    const {wake,changed}=updateGhosts(now,Math.min(delta,.05),economical)
    const hadSparks=sparks.active
    sparks.update(delta)
    if(hadSparks||sparks.active||Math.abs(exitLight)>.005)dirty=true
    atmosphere.update(env,camera.position,delta,true,options.quality==='high'?eased>1?.75:1:0,inside,1-rainExposure(s,x),reduced,c,wake)
    if(wake>0&&inside||env.snowRate>.005)dirty=true
    // Foliage and clouds still move while parked on a dry grid. Input, lights
    // and moving cars always get the next display frame.
    const idleRefresh=software?now-lastPaint>1000:now-lastPaint>100||envKey!==lastEnv
    if(repair||dirty||changed||moving||v!==0||smokeWasActive||glassWasActive||env.rain>.02||idleRefresh||lastCamera!==options.camera||c.impact>0||Math.abs(c.steer-lastSteer)>.0004){
      lastPaint=now
      meter?.begin()
      const shadowMs=software?43:busy?50:coarse&&options.quality!=='high'?33:options.quality!=='high'&&(ghosts.size>5||frameRate.scale<.95)?24:0
      if(!running||!economical&&now-lastShadow>=shadowMs){renderer.shadowMap.needsUpdate=true;lastShadow=now}
      const reflection=options.quality==='high'?2:economical||busy?0:1
      const gap=eased||reflection===1&&(limited||coarse||frameRate.scale<.95)?32:undefined
      chunks.reflect(renderer,camera,p,bank,now,reflection,!settle,gap)
      // Amortise the surrounding cube across frames outside tunnel portals.
      const mirrors=software||options.quality==='low'?0:options.quality==='high'?2:1
      const deferProbe=busy||economical||limited&&options.quality!=='high'&&now-lastProbe<38||eased>0&&now-lastProbe<24
      if(live.update(car.position,now,mirrors,env.night,undefined,tunnel,env.lightLevel,deferProbe))lastProbe=now
      // Sunlit glow leaves gradually on the third step; floodlights keep theirs.
      const shine=eased>2?env.lamp:Math.max(env.lamp,.34*env.sunPower)
      glow=running&&eased?glow+clamp(shine-glow,-delta*.25,delta*.25):shine
      const shining=!software&&!busy&&!economical&&glow>.08&&(options.quality==='high'||!coarse||env.lamp>.05)?glow:0
      const resolve=ratios[options.upscale]?{cut:!settle||delta>.15||!delta,sharpness:options.sharpness,
        blur:options.motionBlur&&!reduced,reactive:Math.min(1,env.rain+env.snowRate+wake+(sparks.active?1:0))}:null
      picture.render(scene,camera,{scale:pictureScale(),glow:shining,glass:atmosphere.glass,resolve,
        smooth:mobile&&options.quality!=='low'&&frameRate.pressure<2,
        rush:inside&&options.motionBlur&&!reduced&&!resolve&&options.quality!=='low'&&!busy?clamp((v-22)/83,0,1):0})
      meter?.end()
      dirty=false;lastCamera=options.camera;lastSteer=c.steer;lastEnv=envKey
      if(gridLocked&&!pausedAt&&lights===6){
        gridLocked=false;c.gas=0;c.revTime=0
        if(input.gas<=.05)c.rpm=3800
      }
    }
    view.root.classList.toggle('cockpit',inside)
    view.root.classList.toggle('onboard',viewMode==='tcam')
    const speed=String(Math.round(Math.abs(v)*3.6))
    if(view.speed.textContent!==speed)view.speed.textContent=speed
    // A solo time trial has no position to report.
    const rank=local||ownId!=null?c.rank:null
    if(rank!==shownPlace){
      shownPlace=rank;view.place.hidden=!rank
      view.place.firstElementChild.textContent=rank||''
    }
    const laps=local?.laps||0
    if(laps!==shownLaps){
      shownLaps=laps;view.laps.hidden=!laps;view.laps.textContent=laps?'/'+laps:''
    }
    const pedal=c.gear<0?'후진':'제동'
    if(brakeLabel.textContent!==pedal)brakeLabel.textContent=pedal
    if(now-lastHud>=30||!running||!v){
      lastHud=now
      const timer=events.format(c.elapsed+(c.timed&&repair?repair.elapsed:0))
      if(timer!==shownTime){
        shownTime=timer
        const [whole,part]=timer.replace(/^00:0?/,'').replace(/^0(?=\d:)/,'').split('.')
        view.timer.firstChild.textContent=whole;view.timer.lastChild.textContent='.'+part
      }
    }
    const lap=String(c.lap)
    if(view.lap.textContent!==lap)view.lap.textContent=lap
    const hours=env.time*24,clockText=`${String(Math.floor(hours)).padStart(2,'0')}:${String(Math.floor(hours%1*60)).padStart(2,'0')}`
    if(clockEl.textContent!==clockText)clockEl.textContent=clockText
    if(weatherEl.textContent!==env.label)weatherEl.textContent=env.label
    if(conditionsEl.dataset.weather!==env.weather)conditionsEl.dataset.weather=env.weather
    if(conditionsEl.dataset.fixed!==`${env.fixedTime?1:0}${env.fixedWeather?1:0}`)conditionsEl.dataset.fixed=`${env.fixedTime?1:0}${env.fixedWeather?1:0}`
    const guest=events.isGuest()
    if(clockEl.disabled!==(guest||!!env.fixedTime))clockEl.disabled=guest||!!env.fixedTime
    if(weatherEl.disabled!==(guest||!!env.fixedWeather))weatherEl.disabled=guest||!!env.fixedWeather
    const clockTitle=guest?'방장이 시간을 정해요':env.fixedTime?'시간 고정 중 · 설정에서 끄기':'눌러서 시간 바꾸기'
    const weatherTitle=guest?'방장이 날씨를 정해요':env.fixedWeather?'날씨 고정 중 · 설정에서 끄기':'눌러서 날씨 바꾸기'
    if(clockEl.title!==clockTitle)clockEl.title=clockTitle
    if(weatherEl.title!==weatherTitle)weatherEl.title=weatherTitle
    const request=c.pendingTyre
    if(tyreCode.textContent!==c.tyre.code||fitted.dataset.request!==(request?.code||'')||fitted.dataset.timed!==String(c.timed)){
      tyreCode.textContent=c.tyre.code;tyreCode.style.color=c.tyre.color
      fitted.dataset.request=request?.code||'';fitted.dataset.timed=String(c.timed)
      const action=request?`피트에서 ${request.name} 교체 예약 · 현재 타이어를 선택하면 취소`:c.timed?'피트 교체 예약':'출발 타이어 변경'
      fitted.title=`${c.tyre.name} 장착 · 온도 보기 및 ${action}`
      reservation.hidden=!request
      reservation.textContent=request?`피트 예약 · ${request.code}`:''
      if(request)reservation.style.setProperty('--compound',request.color)
    }
    if(fitted.disabled!==!!repair)fitted.disabled=!!repair
    telemetry.update(c,repair,now)
    const hidePit=!!repair||!(c.pit&&!c.boxServed&&s>=c.box-130&&s<c.box+22)
    if(pitHint.hidden!==hidePit)pitHint.hidden=hidePit
    if(!pitHint.hidden)pitHint.textContent=pitGuidance(s,x,c.box)
    if(pitLimit.hidden===c.limiter)pitLimit.hidden=!c.limiter
    if(drs.disabled===c.eligible)drs.disabled=!c.eligible
    energyHud()
    if(drs.getAttribute('aria-pressed')!==String(c.drs))drs.setAttribute('aria-pressed',String(c.drs))
    if(options.mini)updateMap(s,x)
    envClock+=delta
    if(envClock>=1.5){envClock=0;events.sendEnv?.(conditions.snapshot())}
    netClock+=delta
    if(sharedGrid&&netClock>=.04){netClock%=.04;events.sendState?.({s:c.s,x:c.x,yaw:Math.atan2(Math.sin(headingOffset),Math.cos(headingOffset)),travel:c.yaw-c.slipAngle,v:c.speed,st:c.steer,b:c.braking,lit:c.rear.lit,flame:c.rear.flame,tyre:tyres.indexOf(c.tyre),drs:c.drs,
      hazards:sharedFlags?c.hazards:undefined,pit:c.pit,disabled:limping(c.condition),recovery:c.recovery,wet:env.wet,rain:env.rain,snowRate:env.snowRate,snowCover:env.snowCover,
      height:c.air?.height||hoist,airPitch:c.air?.pitch||0,airRoll:c.air?.roll||0,
      damage:c.install>.55?0:packCondition(c.condition),service:c.service,divided:c.limiter,lift:c.lift||0,out:c.wheelOut||0})}
  }
  function beginRepair(){
    repair=servicePlan(c.savedParts??c.condition,c.repairBudget||0);c.repairBudget=0
    c.turnRate=0;c.heave=0;c.bodyRoll=0;c.pitch=0
    c.steer=0;c.wheelAngle=0;c.shift=0;c.impact=0;c.condition.shake=0
    changes.length=0;acc=0;dirty=true;netClock=.04;previous=performance.now()
    quiet();if(ignition)pitSounds(repair.duration,0,options)
    telemetry.close();events.closeTyres?.()
  }
  function finishRepair(){
    const {duration}=repair
    repair=null;quiet();crew.hide();c.lift=c.install=c.wheelOut=0
    dirty=true;netClock=.04
    fitTyres(c,c.tyre,duration);awaitBrakeRelease=true;readInput(input)
    telemetry.repaired(duration);pulse(.4,45)
  }
  let prevS,prevX,prevYaw
  const lapDelta=makeLapDelta(length)
  function finishLap(seconds){
    lapDelta.finish(seconds);events.lap(seconds)
  }
  function simulate(duration){
    acc+=duration
    while(acc>=step){
      prevS=c.s;prevX=c.x;prevYaw=c.yaw+(c.condition.rotation||0);advance(c,input,options,finishLap,pulse)
      env.field?.wheels(c,c.s-1.58,c.x,c.speed,step,env)
      if(debris.hit(c)){foamSound(c.foam);pulse(.12,24)}
      const wheelHit=debris.hitWheel(c)
      if(wheelHit){rivalImpact(c,wheelHit);pulse(wheelHit.force,90)}
      acc-=step
    }
  }
  function tick(stamp){
    if(!running)return
    if(!frameRate.allow(stamp)){raf=requestAnimationFrame(tick);return}
    const began=performance.now()
    const t=Math.max(previous,stamp),elapsed=Math.max(0,(t-previous)/1000),delta=Math.min(elapsed,.05)
    gamepadInput();if(!running)return
    // Changing the drawing buffer after rendering would present an empty frame.
    if(adjustResolution){adjustResolution=false;resize()}
    updateSurface(c,conditions.env)
    if(sharedFlags&&c.control&&t-receivedAt>950)c.control=null
    // Never apply an old tap, reverse hold or partial physics step from red.
    // A held pedal is sampled again on the frame after green was drawn.
    if(gridLocked){
      changes.length=0;acc=0;previous=t;readInput(input)
      const before=c.rpm,revving=gridRev(c,input.gas,Math.min(elapsed,.15))
      if(ignition)motor(c,conditions.env,0,options,revving)
      if(before!==c.rpm)dirty=true
      draw(delta);raf=requestAnimationFrame(tick);return
    }
    if(repair){
      previous=t;changes.length=0
      const active=Math.min(elapsed,.15)
      if(active)heatDiscs(c,0,active,0,env.airTemp)
      local?.advance(Math.min(active,repair.duration-repair.elapsed))
      serviceClock(repair,repair.elapsed+active)
      if(repair.progress>=1)finishRepair()
      if(running){draw(delta);raf=requestAnimationFrame(tick)}
      return
    }
    // Account for short steering taps even if both edges fall between frames.
    // A long stall is capped so physics cannot spiral after a tab switch.
    const frameStart=t-delta*1000
    // Pre-held pedals launch on green. Don't integrate even one red-frame step.
    let cursor=Math.max(frameStart,t-85,Math.min(t,gridEpoch+redMs))
    for(const change of changes){
      const end=clamp(change.time,cursor,t)
      simulate((end-cursor)/1000);cursor=end
      input.steer=change.steer;input.gas=change.gas;input.brake=change.brake
    }
    changes.length=0;previous=t
    readInput(input);simulate((t-cursor)/1000)
    if(c.release&&c.rpm>3800&&input.gas<=.05){c.rpm=3800;dirty=true}
    local?.advance((t-Math.max(frameStart,Math.min(t,gridEpoch+redMs)))/1000)
    if(local?.finished)return
    if(c.control?.recover&&!c.service&&!c.pit){
      towToBox(c);prevS=c.s;prevX=c.x;prevYaw=0;seat=0;drivingView=null
    }
    if(c.service){beginRepair();draw(delta);raf=requestAnimationFrame(tick);return}
    surfaceFeedback()
    if(ignition)motor(c,conditions.env,tunnelDepth(c.s),options,!c.timed&&input.gas>.05&&c.rpm>4500&&c.speed<.05)
    const work=performance.now()-began
    draw(delta)
    const {scale,level}=frameRate,moving=!!c.speed||!!local
    const adapts=options.quality==='auto'||options.quality==='high'
    const fps=frameRate.sample(stamp,moving,adapts&&options.quality,work)
    if(scale!==frameRate.scale||level!==frameRate.level){
      adjustResolution=scale!==frameRate.scale
      if(options.quality==='high')settledHigh=[frameRate.scale,frameRate.level]
      else settled=frameRate.scale
      try{
        if(options.quality==='high')localStorage.setItem('triple-high',settledHigh.join('/'))
        else localStorage.setItem('triple-scale',String(settled))
      }catch{}
    }
    if(fps!==undefined&&options.meter)view.fps.textContent=`${fps} FPS · ${(1000/fps).toFixed(1)} ms`
    else if(!moving&&view.fps.textContent)view.fps.textContent=''
    raf=requestAnimationFrame(tick)
  }
  return {
    setTeam(id){
      setTeam(id);cockpit.setTeam(id);crew.setTeam(id)
      renderer.shadowMap.needsUpdate=true;inspection?.request();dirty=true
    },
    inspect(host){
      if(running||inspection)return
      cockpit.mesh.visible=false
      inspection=openCarView(host,renderer,picture,car,animateCar,crew,c.tyre,limited)
    },
    closeInspection(){
      if(!inspection)return
      inspection.close();inspection=null;resize();dirty=true;draw(0)
    },
    start(fresh,conditionState,config){
      if(running)return
      if(inspection){inspection.close();inspection=null}
      if(conditionState)conditions.applySnapshot(conditionState)
      if(fresh){
        ignition=padGas=false
        repair=null;awaitBrakeRelease=false;debris.clear();fragments.clear();sparks.clear();crew.hide();telemetry.reset()
        sharedGrid=Number.isFinite(conditionState?.startAt)
        gridLocked=true
        redMs=config&&!sharedGrid?raceRedTime():RED_MS
        spray.clear();atmosphere.clear();chunks.field.clear()
        dust.clear();smoke.clear();smokeAcc=1
        gridEpoch=performance.now()+(sharedGrid?conditionState.startAt-Date.now():0)
        c=newCar(options.durability)
        lastMapUpdate=-Infinity
        if(local&&!config)setGhosts([])
        local=config?localRace(c,{...config,flags:options.flags},events.raceOrder,hit=>{
          rivalImpact(c,hit);pulse(hit.force,85);dirty=true
        }):null
        setFlags(sharedGrid?!!conditionState.flags:!!config&&options.flags)
        if(local){
          setGhosts(local.bots,null,true)
          for(const bot of local.bots)ghosts.get(bot.id).bot=bot
          dirty=true
        }
        c.box=teamBox(gridSlot);stall.set(c.box)
        if(solid&&sharedGrid){
          c.s=wrap(c.s-gridSlot*gridGap)
          if(gridSlot%2)c.x=-c.x
        }
        prevS=c.s;prevX=c.x;prevYaw=c.yaw;c.contacts=contacts;lights=-1;seat=0;drivingView=null;acc=0;netClock=0;envClock=0
        for(const g of ghosts.values()){g.motion.clear();g.rig.group.visible=false;g.lastDamage=undefined}
      }else if(!sharedGrid&&pausedAt)gridEpoch+=performance.now()-pausedAt
      pausedAt=0;syncDurability()
      frameRate.reset(fresh);meter?.reset();if(fresh)restoreQuality()
      adjustResolution=false;view.fps.textContent=''
      reset();recenter();readInput(input);resize();draw();previous=performance.now()
      if(ignition){
        unlock()
        if(repair)pitSounds(repair.duration,repair.progress,options)
      }
      if(fresh&&!sharedGrid)gridEpoch=previous
      running=true
      if(!warming){scheduleSignal();raf=requestAnimationFrame(tick)}
    },
    async firstFrame(){
      // Prepare instanced crew colours, car materials and vertex buffers
      // behind the loader. Use the real framebuffer format and only shade
      // a tiny scissor rectangle. The track clock hasn't started yet.
      const trial=newCar()
      trial.x=17.7;trial.pendingTyre=tyres[4]
      const rear=camera.clone()
      rear.position.copy(car.position).addScaledVector(front,-9).addScaledVector(up,2.6)
      rear.lookAt(car.position)
      try{await picture.warm(async()=>{
        cockpit.mesh.visible=true
        cockpit.animate(trial,'N',0,camera.aspect,reduced)
        animateCar(trial,0,true,env)
        await renderer.compileAsync(car,camera,scene)
        renderer.render(scene,camera)
        cockpit.mesh.visible=false
        animateCar(trial,0,false,env)
        crew.draw(trial,.5,car,reduced)
        await renderer.compileAsync(car,rear,scene)
        renderer.shadowMap.needsUpdate=true
        renderer.render(scene,rear)
      })}finally{
        crew.hide()
        dirty=true;draw(0)
      }
      // Some mobile GPUs compile the first shader set after render() returns.
      // Don't spend the countdown behind the loading screen or block the CPU.
      const ready=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
      if(ready){
        gl.flush()
        while(gl.clientWaitSync(ready,0,0)===gl.TIMEOUT_EXPIRED)await new Promise(requestAnimationFrame)
        gl.deleteSync(ready)
      }
      warming=false;previous=gridEpoch=performance.now()
      if(running){scheduleSignal();raf=requestAnimationFrame(tick)}
    },
    stop(){if(running)pausedAt=performance.now();running=false;clearTimeout(signalTimer);cancelAnimationFrame(raf);reset();quiet();showWeather(false)},
    blur(){if(running){if(c.release&&!c.timed&&!repair){reset();if(document.hidden)quiet()}else events.pause()}},
    setTyre(index){
      if(!running||!c||!tyres[index])return false
      const ok=changeTyres(c,tyres[index])
      if(ok){if(options.camera==='cockpit')cockpit?.press('tyre');local?.paint();dirty=true;draw(0)}
      return ok
    },
    syncDurability,
    setFlags,control,
    resetQuality(){
      try{for(const key of ['triple-scale','triple-high'])localStorage.removeItem(key)}catch{}
      settled=1;settledHigh=[1,0]
      frameRate.reset(true);restoreQuality();adjustResolution=false
      resize();dirty=true
    },
    refreshOptions(){
      // Automatic may have gone lower than high quality ever does.
      if(tuned!==options.quality){frameRate.reset(true);restoreQuality()}
      resize();dirty=true;if(running)draw(0)},
    setFixedConditions(){conditions.setFixed({time:!!options.fixTime,weather:!!options.fixWeather});dirty=true;if(running)draw(0);return conditions.snapshot()},
    conditionsState(){return conditions.snapshot()},
    syncConditions(state){conditions.applySnapshot(state);if(c)updateSurface(c,conditions.env);return conditions.env},
    contact(hit){if(solid&&running&&!gridLocked&&!c.service){rivalImpact(c,hit);pulse(clamp(hit?.force||0,0,1),85);dirty=true}},
    ranks(rows){
      if(c&&ownId!=null)c.rank=null
      rows.forEach((row,i)=>{
        if(c&&ownId!=null&&row?.id===ownId)c.rank=i+1
        const ghost=ghosts.get(row?.id)
        if(ghost)ghost.rank=i+1
      })
    },
    setGhosts,
    peerState,
    get running(){return running}
  }
}
