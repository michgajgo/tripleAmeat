import {spectators} from './spectators.js'
import {gridGap} from './standings.js'
import {MotionBuffer} from './ghost-motion.js'
import {createContacts} from './contacts.js'
import * as T from 'three'
import {landmarks} from './landmarks.js'
import {suzuka,monaco} from './circuit.js'
import {landscape} from './scenery.js'
import {at,trackside,clamp,heading,wrap,pitStart,timingLine,length,lampSpacing,lampX,WIDEN} from './track.js'
import {makeCar} from './race-car.js'
import {makeCockpit} from './cockpit.js'
import {makeGuidance} from './guidance.js'
import {makeSparks,makeSmoke} from './effects.js'
import {makeSpray} from './spray.js'
import {rivalImpact,advance,step,newCar,toggleDRS,fitTyres,changeTyres,updateSurface} from './drive.js'
import {tyres} from './tyres.js'
import {motor,quiet,rival} from './engine.js'
import {preparePowerUnit} from './power-unit.js'
import {makeGarage} from './garage.js'
import {bindPads} from './touch.js'
import {createConditions} from './conditions.js'
import {makeAtmosphere} from './atmosphere.js'
import {RED_MS,GREEN_MS,startSignal,seatLoad} from './launch.js'
import {createFrameRate} from './frame-rate.js'

export async function createGame(view,options,events){
  let contacts,chunks,crowd,raf=0
  const coarse=matchMedia('(pointer:coarse)').matches
  const renderer=new T.WebGLRenderer({antialias:options.quality==='high',powerPreference:'high-performance',canvas:view.canvas,stencil:false,alpha:false})
  const gl=renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info')
  const software=debug&&/SwiftShader|llvmpipe|software/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  const limited=software||(navigator.deviceMemory??8)<=4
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
    renderer.dispose()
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
  const mapSize=software?512:options.quality==='high'?2048:coarse?1024:1536
  sun.shadow.mapSize.set(mapSize,mapSize)
  Object.assign(sun.shadow.camera,{near:1,far:150})
  sun.shadow.bias=-.00022;sun.shadow.normalBias=.015
  let dirty=true,preview=false,serviceTime=0
  ;[contacts,chunks]=await Promise.all([createContacts(step),landscape(scene,software,()=>{dirty=true;if(preview)requestAnimationFrame(()=>{if(preview&&dirty)draw()})},gl.getContextAttributes().antialias,Math.min(16,renderer.capabilities.getMaxAnisotropy()))])
  const conditions=createConditions()
  conditions.setFixed({time:!!options.fixTime,weather:!!options.fixWeather})
  const atmosphere=makeAtmosphere(scene)
  let env=conditions.advance(0)
  // Four pooled point lights cover the two nearest lamp stations on both
  // sides. Gaussian weights overlap between masts, so the light on the car
  // bodywork does not pop when the player passes a lamp.
  const lampLights=[0,1,2,3].map(()=>{const l=new T.PointLight(0xffe6c8,0,42,1.7);scene.add(l);return l})
  const garage=makeGarage();scene.add(garage)
  preparePowerUnit()
  const guide=makeGuidance(scene)
  crowd=spectators(scene,limited||options.quality==='low')
  const wheel=suzuka?landmarks(scene):null
  const {mesh:car,animate:animateCar,makeGhost}=makeCar();scene.add(car)
  car.traverse(m=>{if(m.isMesh&&!m.material.transparent){m.castShadow=true;m.receiveShadow=true}})
  const dust=makeSmoke(scene,36,true)
  const sparks=makeSparks(scene)
  const smoke=makeSmoke(scene,software||options.quality==='low'?44:88)
  const spray=makeSpray(scene,software||coarse)
  const drs=view.root.querySelector('#drs'), pitLimit=view.root.querySelector('#pitLimit')
  const minimap=view.root.querySelector('#minimap')
  const conditionsEl=view.root.querySelector('#conditions'),clockEl=view.root.querySelector('#clock'),weatherEl=view.root.querySelector('#weather')
  drs.onclick=()=>{if(running)toggleDRS(c)}
  clockEl.onclick=()=>{if(options.fixTime||events.isGuest())return;conditions.randomizeTime();events.sendEnv(conditions.snapshot());if(running)draw(0)}
  weatherEl.onclick=()=>{if(options.fixWeather||events.isGuest())return;conditions.randomizeWeather();events.sendEnv(conditions.snapshot());if(running)draw(0)}
  const pitHint=view.root.querySelector('#pitHint'),fitted=view.root.querySelector('#fitted'),brakeLabel=view.root.querySelector('#brakeLabel')
  const frameRate=createFrameRate()
  let c,running=false,previous=0,acc=0,gamepad,buttons=[],lastCamera,awaitPedals=false
  let lastShadow=-Infinity,lastHud=-Infinity,smokeAcc=0,netClock=0,envClock=0,adjustResolution=false
  const keys=new Set(),touches=bindPads(view.root,recordInput),input={steer:0,gas:0,brake:0}
  const changes=[]
  const action={KeyA:'left',KeyD:'right',ArrowLeft:'left',ArrowRight:'right',ArrowUp:'gas',KeyW:'gas',ArrowDown:'brake',KeyS:'brake',Space:'brake'}
  function reset(){
    keys.clear()
    if(pointer!==null&&stick.hasPointerCapture(pointer))stick.releasePointerCapture(pointer)
    pointer=null;analog=0;stick.firstChild.style.transform=''
    touches.clear();changes.length=0
  }
  function resize(){
    minimap.toggleAttribute('hidden',!options.mini)
    const w=view.canvas.clientWidth,h=view.canvas.clientHeight
    if(!w||!h)return
    const dpr=devicePixelRatio||1
    const autoPixels=software?420000:limited?(coarse?900000:1500000):coarse?1500000:2800000
    const highPixels=limited?2500000:coarse?4200000:8294400
    const ratio=preview?clamp(Math.sqrt(2800000/(w*h)),1,2):options.quality==='auto'?Math.min(dpr,1.8,Math.sqrt(autoPixels/(w*h)))*frameRate.scale:options.quality==='high'?Math.min(Math.max(dpr,1.65),2,Math.sqrt(highPixels/(w*h))):options.quality==='medium'?Math.min(dpr,1.15):Math.min(.85,Math.sqrt(600000/(w*h)))
    dirty=true
    const scale=Math.max(.15,ratio)
    if(view.canvas.width!==Math.floor(w*scale)||view.canvas.height!==Math.floor(h*scale))renderer.setDrawingBufferSize(w,h,scale)
    camera.aspect=w/h;camera.far=options.quality==='low'||(options.quality==='auto'&&frameRate.scale<.72)?425:775;camera.updateProjectionMatrix()
    view.fps.hidden=!options.meter
    renderer.shadowMap.enabled=options.quality==='high'||(!software&&(preview||options.quality!=='low'))
    const radius=preview?10:options.quality==='high'?38:25
    Object.assign(sun.shadow.camera,{left:-radius,right:radius,bottom:-radius,top:radius})
    sun.shadow.camera.updateProjectionMatrix()
    if(preview)draw()
  }
  function gamepadInput(){
    gamepad=null
    try{
      const pads=navigator.getGamepads?.()
      if(pads)for(let i=0;i<pads.length;i++)if(pads[i]?.connected){gamepad=pads[i];break}
    }catch{}
    if(!gamepad)return
    if(gamepad.buttons[9]?.pressed&&!buttons[9])events.pause()
    if(gamepad.buttons[3]?.pressed&&!buttons[3])events.camera()
    if(gamepad.buttons[5]?.pressed&&!buttons[5])toggleDRS(c)
    for(let i=0;i<gamepad.buttons.length;i++)buttons[i]=gamepad.buttons[i].pressed
  }
  const stick=document.querySelector('#stick')
  let pointer=null,center=0,analog=0
  function moveStick(e){
    if(pointer!==e.pointerId)return
    analog=clamp((e.clientX-center)/48,-1,1)
    stick.firstChild.style.transform='translateX('+(center-stick.getBoundingClientRect().left+analog*48-22)+'px)'
    recordInput()
  }
  stick.onpointerdown=e=>{
    if(pointer!==null)return
    pointer=e.pointerId;stick.setPointerCapture(pointer)
    const r=stick.getBoundingClientRect()
    center=options.stick==='fixed'?r.left+r.width/2:e.clientX
    moveStick(e)
  }
  stick.onpointermove=moveStick
  stick.onlostpointercapture=e=>{
    if(e.pointerId!==pointer)return
    pointer=null;analog=0;stick.firstChild.style.transform='';recordInput()
  }
  function readInput(target){
    function pressed(id){return Number(keys.has(id)||touches.pressed(id))}
    const axis=analog||gamepad?.axes[0]||0,rawSens=clamp(Number(options.sensitivity)||1,.5,2)
    const btnSteer=pressed('right')-pressed('left')
    // Stick input gets the same fine/quick response curve as touch steering.
    const d=options.deadzone,u=clamp((Math.abs(axis)-d)/(1-d),0,1)
    const padSteer=Math.sign(axis)*Math.pow(u*(1-options.curve+options.curve*u*u),1/rawSens)
    target.steer=btnSteer||padSteer
    target.gas=Math.max(pressed('gas'),gamepad?.buttons[7]?.value||0,gamepad?.buttons[0]?.value||0)
    target.brake=Math.max(pressed('brake'),gamepad?.buttons[6]?.value||0,gamepad?.buttons[1]?.value||0)
    if(awaitPedals){
      awaitPedals=!!gamepad&&(gamepad.buttons[7]?.pressed||gamepad.buttons[0]?.pressed)
      target.gas=pressed('gas')
    }
  }
  function recordInput(){
    if(!running)return
    const next={time:performance.now()};readInput(next);changes.push(next)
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
    if(v<4||!options.haptic||performance.now()<vibration)return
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
    if(running&&e.code==='KeyE'&&!e.repeat)toggleDRS(c)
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
  const bank=new T.Vector3(),aim=new T.Vector3(),lag=new T.Vector3(),direction=new T.Vector3(),focus=new T.Vector3()
  let cockpit,drivingView,roll=0,zoom=0,pull=0,seat=0,lights=-1,lastSteer=0
  let gridEpoch=0,pausedAt=0,sharedGrid=false,gridLocked=true,warming=true,lastPaint=0,signalTimer
  const gridSignal=view.root.querySelector('#gridSignal')
  // The DOM signal also runs between animation frames. A slow GPU or a
  // background frame cap must not make the multiplayer start clock drift.
  function updateSignal(){
    const elapsed=performance.now()-gridEpoch
    const next=warming?1:startSignal(elapsed)
    if(next!==lights){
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
    if(elapsed<RED_MS+GREEN_MS){
      const boundary=elapsed<0?0:elapsed<RED_MS?1000*lights:RED_MS+GREEN_MS
      signalTimer=setTimeout(scheduleSignal,Math.max(1,boundary-elapsed))
    }
  }
  const mapCenter=new T.Vector3(),samplePoint=new T.Vector3(),carPoint=new T.Vector3()
  let mapS=-1,mapYaw=0,lastEnv=''
  function updateMap(s,x){
    const yaw=Math.atan2(direction.z,direction.x)
    if(Math.abs(mapS-s)<.5&&Math.abs(mapYaw-yaw)<.008)return
    mapS=s;mapYaw=yaw
    const center=at(s,0,0,mapCenter),dx=Math.cos(yaw),dz=Math.sin(yaw)
    const project=pt=>{
      const a=pt.x-center.x,b=pt.z-center.z
      return `${((b*dx-a*dz)*.405).toFixed(1)},${(-(a*dx+b*dz)*.405).toFixed(1)}`
    }
    let path='M'
    for(let d=-115;d<442;d+=8)path+=project(at(s+d,0,0,samplePoint))+' '
    view.route.setAttribute('d',path)
    const distance=wrap(timingLine-s+115)-115
    view.line.setAttribute('d',distance<442?`M${project(at(timingLine,-37,0,samplePoint))} L${project(at(timingLine,37,0,samplePoint))}`:'')
    view.dot.setAttribute('transform',`translate(${project(at(s,x,0,samplePoint))})`)
  }
  const ghosts=new Map(),ghostUp=new T.Vector3(0,1,0),ghostFront=new T.Vector3(),ghostSide=new T.Vector3(),ghostBank=new T.Vector3(),ghostBasis=new T.Matrix4(),ghostNeg=new T.Vector3(),ghostAt=new T.Vector3()
  let ghostRoster=[],solid=false,gridSlot=0
  function labelMap(text,color,texture){
    const c=texture?.image??document.createElement('canvas');c.width=256;c.height=64;const g=c.getContext('2d')
    g.clearRect(0,0,256,64)
    g.fillStyle='rgba(5,9,18,.82)';g.beginPath()
    if(g.roundRect)g.roundRect(8,10,240,44,22);else g.rect(8,10,240,44)
    g.fill();g.strokeStyle=color;g.lineWidth=3;g.stroke()
    g.fillStyle=color;g.beginPath();g.arc(37,32,7,0,Math.PI*2);g.fill()
    g.fillStyle='#f5f8ff';g.font='700 26px Pretendard, Arial, sans-serif';g.textAlign='center';g.textBaseline='middle'
    g.fillText(text||'게스트',146,33,174)
    if(texture){texture.needsUpdate=true;return texture}
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex
  }
  function dropGhost(id){
    const g=ghosts.get(id);if(!g)return
    scene.remove(g.rig.group);g.rig.dispose();g.label.material.map?.dispose();g.label.material.dispose();ghosts.delete(id)
  }
  function paintGhost(g,player){
    g.name=player.name||'게스트';g.color=player.color||'#ffb923';g.slot=player.slot??0
    g.label.material.map?.dispose();g.label.material.map=labelMap(g.name,g.color);g.label.material.needsUpdate=true
    g.rig.material.color.set(g.color);if(!solid)g.rig.material.emissive.set(g.color)
  }
  function setGhosts(players=[],selfId=null,physical=false){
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
        const label=new T.Sprite(new T.SpriteMaterial({transparent:true,depthWrite:false,depthTest:false,toneMapped:false}))
        label.position.set(0,2.15,0);label.scale.set(2.05,.52,1);label.renderOrder=9;rig.group.add(label)
        rig.group.visible=false;scene.add(rig.group)
        g={rig,label,motion:new MotionBuffer(length)};ghosts.set(id,g)
      }
      if(g.name!==p.name||g.color!==p.color||g.slot!==p.slot)paintGhost(g,p)
    }
  }
  function peerState(id,state,stamp){
    const g=ghosts.get(id)
    if(!g||!state||!Number.isFinite(state.s)||!Number.isFinite(state.x))return
    g.motion.push(state,performance.now(),stamp)
  }
  function updateGhosts(now,delta,economical){
    let nearest=70,across=0,along=70,speed=0
    for(const g of ghosts.values()){
      if(preview||!running||!g.motion.sample(now,delta,solid)){
        if(g.rig.group.visible)dirty=true
        g.rig.group.visible=false;continue
      }
      const {s,x,yaw,st:steer,v,br:brake}=g.motion
      // Cars share a grid spot. Fade a ghost over the last few metres so it
      // cannot fill the driver's view at the start or during an overtake.
      const ds=Math.abs(s-c.s),gap=Math.hypot(Math.min(ds,length-ds),x-c.x)
      if(gap<nearest){
        nearest=gap;across=x-c.x;along=wrap(s-c.s+length/2)-length/2;speed=v
      }
      if((!solid&&gap<1.9)||gap>350){
        if(g.rig.group.visible)dirty=true
        g.rig.group.visible=false;continue
      }
      if(now>=(g.nextLabel||0)){
        g.nextLabel=now+300
        labelMap((g.rank?'P'+g.rank+' ':'')+g.name+' '+Math.round(gap)+'m',g.color,g.label.material.map)
        const scale=clamp(gap/19,1,8)
        g.label.scale.set(2.4*scale,.6*scale,1)
      }
      const fade=clamp((gap-1.9)/2.9,0,1)
      g.rig.material.opacity=solid?1:.46*fade;g.label.material.opacity=fade
      at(s,x,.028,ghostAt)
      if(!g.rig.group.visible||g.rig.group.position.distanceToSquared(ghostAt)>.0001)dirty=true
      const hd=heading(s)+yaw
      ghostFront.set(Math.cos(hd),(at(s+2,0,0,samplePoint).y-at(s-2,0,0,samplePoint).y)*.25,Math.sin(hd)).normalize()
      ghostSide.crossVectors(ghostFront,ghostUp).normalize()
      ghostBank.crossVectors(ghostSide,ghostFront)
      ghostNeg.copy(ghostFront).negate()
      g.rig.group.position.copy(ghostAt)
      g.rig.group.quaternion.setFromRotationMatrix(ghostBasis.makeBasis(ghostSide,ghostBank,ghostNeg))
      g.rig.group.visible=true
      g.rig.animate(delta,v,steer,brake,gap,tyres[g.motion.tyre],g.motion.drs,env.lamp)
      if(gap<64&&env.wet>.012){
        const wet=env.wet*(1-tunnelDepth(s)*.96)
        spray.emit(ghostAt,ghostFront,s,x,yaw,v,steer,wet,env.rain,fade*(1-gap/64)*.76,economical,true)
      }
    }
    rival(across,along,speed,speed-c.speed)
  }
  function tunnelDepth(s){return monaco?clamp(Math.min(s-1472,1908-s)/16,0,1):0}
  function draw(delta=0){
    env=conditions.advance(delta)
    updateSurface(c,env)
    if(minimap.hidden===options.mini)minimap.hidden=!options.mini
    const viewMode=preview?'chase':options.camera
    const inside=!preview&&viewMode==='cockpit'
    const follow=preview||!inside
    // Interpolate the constrained pose across both the lap seam and yaw wrap.
    const blend=preview||gridLocked||!c.speed?0:1-acc/step
    const s=wrap(c.s+blend*(wrap(prevS-c.s+length/2)-length/2)),x=c.x+(prevX-c.x)*blend,v=Math.abs(c.speed)
    const headingOffset=c.yaw+blend*Math.atan2(Math.sin(prevYaw-c.yaw),Math.cos(prevYaw-c.yaw))
    const motion=reduced?0:Math.min(1,v/22)
    const road=motion*(Math.sin(s*.83)+.49*Math.sin(s*2.4)+.27*Math.sin(s*4.22))
    const shake=road*(.0005+v*.000018+c.skid*.003+(c.kerb?.008:c.rough?.005:0))+(reduced?0:c.impact*.039*Math.sin(c.impact*82))
    const jolt=reduced?0:c.shift*Math.sin(c.shift*72)*.023
    const serviceApron=c.pit&&s>=pitStart&&s<pitStart+45
    const now=performance.now()
    // A suspended tab or a late join can miss the entire green phase. Show
    // green locally before releasing the car, without a second countdown.
    if(gridLocked&&!warming&&now>=gridEpoch+RED_MS+GREEN_MS)gridEpoch=now-RED_MS
    if(gridLocked||lights!==0||now<gridEpoch+RED_MS)updateSignal()
    const economical=options.quality==='low'||options.quality==='auto'&&(software||frameRate.scale<.78)
    crowd(s,economical)
    chunks(s,economical?3:5,preview||serviceApron||Math.abs(c.yaw)>.42,lights===6?0:lights,lights===6?5:0)
    guide(c,!preview&&options.line)
    garage.visible=s>pitStart-108&&s<pitStart+42
    const shade=clamp((x-(17+WIDEN))/4,0,1)
    lightVector.set(env.sunDir[0],Math.max(env.sunDir[1],.18),env.sunDir[2]).multiplyScalar(54)
    sun.color.setRGB(env.sunColor[0],env.sunColor[1],env.sunColor[2],T.SRGBColorSpace)
    hemi.color.setRGB(env.hemiSky[0],env.hemiSky[1],env.hemiSky[2],T.SRGBColorSpace)
    hemi.groundColor.setRGB(env.hemiGround[0],env.hemiGround[1],env.hemiGround[2],T.SRGBColorSpace)
    const tunnel=tunnelDepth(s)
    sun.intensity=env.sunIntensity*(1-.504*shade)*(1-.97*tunnel)
    hemi.intensity=env.hemiIntensity*(1-.45*shade)*(1-.7*tunnel)+.92*tunnel
    scene.environmentIntensity=env.envIntensity*(1-.589*shade)*(1-.79*tunnel)
    const p=at(s,x,.028,carPoint),yaw=heading(s)+headingOffset
    const grade=(at(s+3,0,0,samplePoint).y-at(s-3,0,0,samplePoint).y)/6
    front.set(Math.cos(yaw),grade*Math.cos(headingOffset),Math.sin(yaw)).normalize()
    side.crossVectors(front,up).normalize()
    sun.target.position.copy(p).addScaledVector(front,preview?0:9)
    sun.position.copy(sun.target.position).add(lightVector)
    const lampBase=Math.floor(wrap(s)/lampSpacing)*lampSpacing
    const rainSoftness=1-.44*clamp(env.rain/.55,0,1)
    const lampGain=(env.lamp*rainSoftness*(1-tunnel)+tunnel)*(options.quality==='low'?0:1)*(coarse?34:48)
    if(!lampGain)for(const lamp of lampLights)lamp.intensity=0
    else for(let k=0;k<2;k++){
      const station=lampBase+k*lampSpacing>=length?0:lampBase+k*lampSpacing
      const along=wrap(s-station+length*.5)-length*.5
      const falloff=Math.exp(-.5*(along/24)**2)
      for(let side=0;side<2;side++){
        const i=k*2+side
        trackside(station,(side?1:-1)*(lampX-5),11.2-tunnel*5.7,lampLights[i].position)
        lampLights[i].intensity=lampGain*falloff
      }
    }
    // Two low-pass stages on a unit boom. Looking along the car's actual
    // heading rather than a point down the circuit prevents hairpin snaps.
    const smoothMode=preview?null:options.camera
    const settle=smoothMode!==null&&smoothMode===drivingView
    const dt=Math.min(delta,.07),amount=settle?-Math.expm1(-dt/(follow?.099:.047)):1
    const lean=reduced?0:clamp(c.load*.022,-.026,.026)
    aim.copy(front)
    lag.lerp(aim,amount).normalize();direction.lerp(lag,amount).normalize()
    roll+=(lean-roll)*amount
    const spread=reduced?0:9*Math.pow(clamp(v/99,0,1),1.32)
    zoom+=(spread-zoom)*(settle?-Math.expm1(-dt/(spread>zoom?.31:.19)):1)
    const thrust=reduced||preview?0:clamp(c.accel/12,0,1)*clamp(v/6,0,1)
    pull+=(thrust-pull)*(settle?-Math.expm1(-dt/(thrust>pull?.16:.29)):1)
    seat=inside&&!reduced?seatLoad(seat,c,Math.min(delta,.15)):0
    const moving=direction.distanceToSquared(aim)>.000001||Math.abs(lean-roll)>.00015||Math.abs(zoom-spread)>.002||Math.abs(pull-thrust)>.001||seat>.0005
    drivingView=smoothMode
    car.position.copy(p);car.quaternion.setFromRotationMatrix(basis.makeBasis(side,bank.crossVectors(side,front),aim.copy(front).negate()))
    const gear=c.gear<0?'R':Math.abs(v)<.3?'N':String(c.gear)
    if(wheel&&!reduced)wheel.rotation.z=performance.now()*.000014
    animateCar(c,delta,inside,env)
    if(inside&&!cockpit){cockpit=makeCockpit();car.add(cockpit.mesh)}
    if(cockpit)cockpit.mesh.visible=inside
    if(preview){
      const wide=camera.aspect>2.7
      camera.position.copy(p).addScaledVector(front,-(c.service?4.5:4.08)).addScaledVector(side,c.service?-4.6:4.65)
      camera.position.y=p.y+(wide?1.12:1.42)
      focus.copy(p).addScaledVector(front,.03);focus.y+=wide?.56:.63
      camera.lookAt(focus)
    }else if(inside){
      cockpit.animate(c,gear)
      camera.position.copy(p).addScaledVector(front,-.11-seat*.055).addScaledVector(bank,.88+shake-seat*.005).addScaledVector(side,roll*.32)
      camera.lookAt(focus.copy(camera.position).add(front).addScaledVector(direction,.36))
      // Raise the eye line so the road opens beneath the halo and the wheel
      // sits at the lower edge. Taper on short screens to retain the LCD.
      const eyePitch=clamp(.081-Math.max(0,camera.aspect-1.8)*.028,.058,.081)
      camera.rotateX(eyePitch+motion*clamp(c.accel*.00052,-.017,.006)+jolt+shake*.11);camera.rotateZ(roll*.96)
    }else if(viewMode==='tcam'){
      camera.position.copy(p).addScaledVector(front,-.02-.085*pull).addScaledVector(up,1.17+shake*.7+jolt*.6).addScaledVector(side,roll*.16)
      camera.lookAt(focus.copy(p).addScaledVector(direction,22).addScaledVector(up,.78))
      camera.rotateZ(roll*.3);camera.rotateX(jolt*.6+shake*.08)
    }else if(viewMode==='hood'){
      // Mount the front-nose camera at the tip of the nose, above the front
      // wing and clear of the halo and bodywork.
      camera.position.copy(p).addScaledVector(front,2.5-.14*pull).addScaledVector(up,.6+shake*.5+jolt*.45).addScaledVector(side,roll*.16)
      camera.lookAt(focus.copy(p).addScaledVector(direction,24).addScaledVector(up,.52))
      camera.rotateZ(roll*.36);camera.rotateX(jolt*.6+shake*.08)
    }else{
      const distance=8.65+Math.max(0,1.52-camera.aspect)*1.72+zoom*.087+pull*.84
      camera.position.copy(p).addScaledVector(direction,-distance).addScaledVector(up,2.68+shake*1.7+jolt)
      camera.lookAt(focus.copy(p).addScaledVector(direction,6.7).addScaledVector(up,1.13))
      camera.rotateZ(roll);camera.rotateX(jolt+shake*.12)
    }
    const fov=preview?2*Math.atan(Math.max(.24,.565/camera.aspect))*180/Math.PI:
      inside?2*Math.atan(clamp(.963/camera.aspect,.49,1.48))*180/Math.PI+zoom*.31+seat*3.15:
      viewMode==='tcam'?58+zoom*.72+Math.max(0,1.25-camera.aspect)*20:
      viewMode==='hood'?64+zoom*.9+Math.max(0,1.25-camera.aspect)*20:47+zoom+Math.max(0,1.25-camera.aspect)*24
    if(Math.abs(camera.fov-fov)>.01){camera.fov=fov;camera.updateProjectionMatrix()}
    atmosphere.update(env,camera.position,delta,!preview,options.quality==='high'?1:0,inside?1:.55,tunnel,reduced)
    chunks.setConditions(env,delta)
    const wet=env.wet*(1-tunnel*.96)
    spray.update(delta,env,front,c.speed)
    if(running&&!preview){
      spray.emit(p,front,s,x,c.yaw,c.speed,c.wheelAngle,wet,env.rain,1+.2*c.skid,economical)
    }
    // Lock-up smoke follows the near-ground tyre contact, then drifts off
    // the line. The first paired burst doesn't depend on display frame rate.
    const slide=clamp((c.skid-.52)*1.8,0,1)*clamp((v-13)/16,0,1)*Math.max(0,1-3*wet)
    const smokeLevel=preview||c.speed<0?0:Math.max(c.lockSmoke,slide)
    if(smokeLevel>.01&&running){
      smokeAcc=Math.min(9,smokeAcc+smokeLevel*delta*72)
      while(smokeAcc>=1&&delta>0){
        smokeAcc-=1
        const axle=slide>c.lockSmoke&&Math.random()<.58?-1.55:1.52
        const contact=axle-Math.random()*v*delta*.68
        for(let sign=-1;sign<=1;sign+=2){
          const shoulder=sign*(.91+Math.random()*.17),drift=sign*(.82+Math.random()*2.6)+env.wind*.45
          smoke.spawn(p.x+side.x*shoulder+front.x*contact,p.y+front.y*contact+.05+Math.random()*.09,p.z+side.z*shoulder+front.z*contact,
            front.x*v*.23+side.x*drift,.89+Math.random()*1.95+front.y*v*.23,front.z*v*.23+side.z*drift,
            .62+Math.random()*.56,.3+Math.random()*.32,.54+.59*smokeLevel)
        }
      }
    }else smokeAcc=1
    if(c.gravel&&v>5&&wet<.35&&!preview&&delta>0){
      for(let sign=-1;sign<=1;sign+=2){
        dust.spawn(p.x+side.x*sign-front.x*1.55,p.y+.11,p.z+side.z*sign-front.z*1.55,
          side.x*sign*2,1.7,side.z*sign*2,.54,.48,Math.min(.78,v/55))
      }
    }
    dust.update(delta,renderer.domElement.height,.35+.65*env.lightLevel)
    sparks(delta,p,side,front,c)
    const smokeWasActive=smoke.active
    smoke.update(delta,renderer.domElement.height,.3+.68*clamp(env.lightLevel,0,1)+.09*env.lamp)
    const envKey=`${env.lamp>.04?Math.floor(performance.now()/1000):0}/${Math.round(env.time*4800)}/${env.weather}/${Math.round(env.cloud*40)}/${Math.round(env.rain*40)}/${Math.round(env.wet*40)}/${Math.round(env.lamp*20)}/${env.fixedTime?1:0}/${env.fixedWeather?1:0}`
    updateGhosts(now,Math.min(delta,.05),economical)
    // Only drifting clouds change while parked on a dry grid. Input, lights
    // and moving cars always get the next display frame.
    const idleRefresh=software?now-lastPaint>1000:now-lastPaint>100||envKey!==lastEnv
    if(dirty||moving||v!==0||smokeWasActive||env.rain>.02||idleRefresh||lastCamera!==options.camera||c.impact>0||Math.abs(c.steer-lastSteer)>.0004){
      lastPaint=now
      const shadowMs=options.quality==='high'&&!software?0:economical?64:32
      if(!running||dirty||now-lastShadow>=shadowMs){renderer.shadowMap.needsUpdate=true;lastShadow=now}
      renderer.render(scene,camera);dirty=false;lastCamera=options.camera;lastSteer=c.steer;lastEnv=envKey
      if(lights===6)gridLocked=false
    }
    view.root.classList.toggle('cockpit',inside)
    const speed=String(Math.round(Math.abs(v)*3.6))
    if(view.speed.textContent!==speed)view.speed.textContent=speed
    if(view.gear.textContent!==gear)view.gear.textContent=gear
    const pedal=c.gear<0?'후진':'제동'
    if(brakeLabel.textContent!==pedal)brakeLabel.textContent=pedal
    if(now-lastHud>=30||!running||!v){
      lastHud=now
      const timer=events.format(c.elapsed)
      if(view.timer.textContent!==timer)view.timer.textContent=timer
    }
    const lap=String(c.lap)
    if(view.lap.textContent!==lap)view.lap.textContent=lap
    const hours=env.time*24,clockText=`${String(Math.floor(hours)).padStart(2,'0')}:${String(Math.floor(hours%1*60)).padStart(2,'0')}`
    if(clockEl.textContent!==clockText)clockEl.textContent=clockText
    if(weatherEl.textContent!==env.label)weatherEl.textContent=env.label
    if(conditionsEl.dataset.weather!==env.weather)conditionsEl.dataset.weather=env.weather
    if(conditionsEl.dataset.fixed!==`${env.fixedTime?1:0}${env.fixedWeather?1:0}`)conditionsEl.dataset.fixed=`${env.fixedTime?1:0}${env.fixedWeather?1:0}`
    const guest=events.isGuest()
    clockEl.disabled=guest||!!env.fixedTime;clockEl.title=guest?'방장이 시간을 정해요':env.fixedTime?'시간 고정 중 · 설정에서 끄기':'눌러서 시간 바꾸기'
    weatherEl.disabled=guest||!!env.fixedWeather;weatherEl.title=guest?'방장이 날씨를 정해요':env.fixedWeather?'날씨 고정 중 · 설정에서 끄기':'눌러서 날씨 바꾸기'
    if(fitted.textContent!==c.tyre.code){
      fitted.textContent=c.tyre.code;fitted.style.color=c.tyre.color
      fitted.title=`${c.tyre.name} 타이어 · 눌러서 바꾸기`;fitted.setAttribute('aria-label',`${c.tyre.name} 타이어, 눌러서 바꾸기`)
    }
    pitHint.hidden=!(c.pit&&!c.boxServed&&s>=pitStart-85&&s<pitStart+4)
    pitLimit.hidden=!c.limiter;drs.hidden=drs.disabled=!c.eligible
    if(drs.getAttribute('aria-pressed')!==String(c.drs))drs.setAttribute('aria-pressed',String(c.drs))
    if(!preview&&options.mini)updateMap(s,x)
    envClock+=delta
    if(envClock>=1.5){envClock=0;events.sendEnv?.(conditions.snapshot())}
    netClock+=delta
    if(netClock>=.04){netClock%=.04;events.sendState?.(c?{s:c.s,x:c.x,yaw:c.yaw,v:c.speed,st:c.steer,b:c.braking,tyre:tyres.indexOf(c.tyre),drs:c.drs}:null)}
  }
  let prevS,prevX,prevYaw
  function simulate(duration){
    acc+=duration
    while(acc>=step){prevS=c.s;prevX=c.x;prevYaw=c.yaw;advance(c,input,options,events.lap,pulse);acc-=step}
  }
  function tick(stamp){
    if(!running)return
    if(!frameRate.allow(stamp)){raf=requestAnimationFrame(tick);return}
    const t=performance.now(),elapsed=Math.max(0,(t-previous)/1000),delta=Math.min(elapsed,.05)
    gamepadInput();if(!running)return
    // Changing the drawing buffer after rendering would present an empty frame.
    if(adjustResolution){adjustResolution=false;resize()}
    updateSurface(c,conditions.env)
    // Never apply an old tap, reverse hold or partial physics step from red.
    // A held pedal is sampled again on the frame after green was drawn.
    if(gridLocked){
      changes.length=0;acc=0;previous=t;readInput(input)
      draw(delta);raf=requestAnimationFrame(tick);return
    }
    // Account for short steering taps even if both edges fall between frames.
    // A long stall is capped so physics cannot spiral after a tab switch.
    const frameStart=t-delta*1000
    // Pre-held pedals launch on green. Don't integrate even one red-frame step.
    let cursor=Math.max(frameStart,t-85,Math.min(t,gridEpoch+RED_MS))
    for(const change of changes){
      const end=clamp(change.time,cursor,t)
      simulate((end-cursor)/1000);cursor=end
      input.steer=change.steer;input.gas=change.gas;input.brake=change.brake
    }
    changes.length=0;previous=t
    readInput(input);simulate((t-cursor)/1000)
    if(c.service){serviceTime=performance.now();events.service();return}
    surfaceFeedback()
    motor(c,conditions.env,tunnelDepth(c.s),options);draw(delta)
    const scale=frameRate.scale,moving=!!c.speed
    const fps=frameRate.sample(stamp,moving,options.quality==='auto')
    if(scale!==frameRate.scale)adjustResolution=true
    if(fps!==undefined&&options.meter)view.fps.textContent=`${fps} FPS · ${(1000/fps).toFixed(1)} ms`
    else if(!moving&&view.fps.textContent)view.fps.textContent=''
    raf=requestAnimationFrame(tick)
  }
  return {
    garage(){if(c.service){preview=true;resize()}},
    start(fresh,tyre,conditionState){
      if(running)return
      stick.hidden=options.stick==='buttons'
      document.querySelector('.steer').style.display=stick.hidden?'':'none'
      preview=false
      if(conditionState)conditions.applySnapshot(conditionState)
      if(!fresh&&tyre&&c.service){fitTyres(c,tyre,(performance.now()-serviceTime)/1000);acc=0;awaitPedals=true}
      if(fresh){
        sharedGrid=Number.isFinite(conditionState?.startAt)
        gridLocked=true
        spray.clear()
        dust.clear();smoke.clear();smokeAcc=1
        gridEpoch=performance.now()+(sharedGrid?conditionState.startAt-Date.now():0)
        c=newCar()
        if(solid&&sharedGrid){
          c.s=wrap(c.s-gridSlot*gridGap)
          if(gridSlot%2)c.x=-c.x
        }
        prevS=c.s;prevX=c.x;prevYaw=c.yaw;c.contacts=contacts;lights=-1;seat=0;drivingView=null;acc=0;netClock=0;envClock=0
        for(const g of ghosts.values()){g.motion.clear();g.rig.group.visible=false}
      }else if(!sharedGrid&&pausedAt)gridEpoch+=performance.now()-pausedAt
      frameRate.reset(fresh);adjustResolution=false;view.fps.textContent=''
      reset();readInput(input);resize();draw();previous=performance.now()
      if(fresh&&!sharedGrid)gridEpoch=previous
      running=true
      if(!warming){scheduleSignal();raf=requestAnimationFrame(tick)}
    },
    async firstFrame(){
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
    stop(){if(running)pausedAt=performance.now();running=false;clearTimeout(signalTimer);cancelAnimationFrame(raf);reset();quiet();atmosphere.clear?.()},
    blur(){if(running){if(c.release&&!c.timed)reset();else events.pause()}},
    setTyre(index){
      if(!running||!c||!tyres[index])return false
      const ok=changeTyres(c,tyres[index])
      if(ok){dirty=true;draw(0)}
      return ok
    },
    refreshOptions(){resize();dirty=true;if(running)draw(0)},
    setFixedConditions(){conditions.setFixed({time:!!options.fixTime,weather:!!options.fixWeather});dirty=true;if(running)draw(0);return conditions.snapshot()},
    conditionsState(){return conditions.snapshot()},
    syncConditions(state){conditions.applySnapshot(state);if(c)updateSurface(c,conditions.env);return conditions.env},
    contact(hit){if(solid&&running&&!gridLocked)rivalImpact(c,hit)},
    ranks(rows){rows.forEach((row,i)=>{const ghost=ghosts.get(row?.id);if(ghost)ghost.rank=i+1})},
    setGhosts,
    peerState,
    get running(){return running}
  }
}
