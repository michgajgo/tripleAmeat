// Safari can still smart-zoom a double tap despite viewport and touch-action.
// Keep the menu and the modal scrollable; only the track is an input surface.
const capture={passive:false,capture:true}
const cancel=e=>{if(e.cancelable)e.preventDefault()}
if(typeof document!=='undefined'){
  for(const type of ['gesturestart','gesturechange','gestureend','dblclick']){
    document.addEventListener(type,cancel,capture)
  }
  document.addEventListener('contextmenu',e=>{if(e.target.closest('#race'))cancel(e)},capture)

  const taps=new Map()
  let last
  const surface=target=>target.closest('#race')&&!target.closest('button:not([data-input])')
  document.addEventListener('touchstart',e=>{
    if(surface(e.target)||e.touches.length>1)cancel(e)
    for(const point of e.changedTouches)taps.set(point.identifier,{x:point.clientX,y:point.clientY,multi:e.touches.length>1})
  },capture)
  document.addEventListener('touchmove',e=>{
    if(surface(e.target)||e.touches.length>1)cancel(e)
    for(const t of e.changedTouches){
      const tap=taps.get(t.identifier)
      if(tap&&Math.hypot(t.clientX-tap.x,t.clientY-tap.y)>9)taps.delete(t.identifier)
    }
  },capture)
  document.addEventListener('touchcancel',e=>{for(const t of e.changedTouches)taps.delete(t.identifier)},capture)
  document.addEventListener('touchend',e=>{
    const t=e.changedTouches[0],now=performance.now()
    const tap=taps.get(t.identifier)
    for(const point of e.changedTouches)taps.delete(point.identifier)
    const rapid=last&&now-last.time<380&&Math.hypot(t.clientX-last.x,t.clientY-last.y)<52
    last={time:now,x:t.clientX,y:t.clientY}
    if(surface(e.target))cancel(e)
    else if(tap&&(rapid||tap.multi)&&e.cancelable&&!e.target.closest('select')){
      // Cancelling touchend suppresses the synthetic click too. Deliver a real
      // second button press exactly once, without suppressing drags in lists.
      cancel(e)
      const button=e.target.closest('button')
      if(button?.contains(document.elementFromPoint(t.clientX,t.clientY)))button.click()
    }
  },capture)
}

const RAD=Math.PI/180,DEG=180/Math.PI

// Screen-horizontal tilt in degrees, positive when the right edge of the
// current screen orientation points down. Uses gravity projected onto the
// rotated screen axes so landscape and portrait tablets agree on direction.
export function screenTiltDegrees(beta,gamma,angle=0){
  const b=(Number.isFinite(beta)?beta:0)*RAD,g=(Number.isFinite(gamma)?gamma:0)*RAD
  const xr=Math.sin(g)*Math.cos(b),yr=-Math.sin(b)
  const a=((Math.round(angle/90)*90)%360+360)%360
  const value=a===90?-yr:a===270?yr:a===180?-xr:xr
  return Math.asin(Math.max(-1,Math.min(1,value)))*DEG
}

export function steerCurve(value,sensitivity=1){
  const x=Math.max(-1,Math.min(1,value))
  return Math.sign(x)*Math.pow(Math.abs(x),1/Math.max(.5,Math.min(2,Number(sensitivity)||1)))
}

// The on-screen wheel needs almost the full half-width to reach lock. A
// progressive curve keeps the first few degrees of movement calm, while the
// outer rim still gives full lock for slow corners.
export function wheelSteerCurve(value,sensitivity=1){
  const x=Math.max(-1,Math.min(1,Number(value)||0))
  const dead=.027
  const n=Math.max(0,(Math.abs(x)-dead)/(1-dead))
  return Math.sign(x)*steerCurve(Math.pow(n,1.22),sensitivity)
}

export function bindPads(root,onChange,options={}){
  const active=new Map(),pads=[...root.querySelectorAll('[data-input]')]
  const wheel=root.querySelector('#wheelSteer')
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
  const sensitivity=()=>clamp(Number(options?.sensitivity)||1,.5,2)
  let wheelSteer=0,wheelPointer=null,wheelTouch=null,wheelRect=null
  let tiltValue=0,tiltCenter=null,tiltOn=false,tiltPending=null
  let tiltState='off',tiltAttached=false,tiltTimer=0,tiltRaw=0,tiltLastEvent=0
  const tiltBuffer=[]
  let tiltCalStart=0,tiltAngle=0,tiltLastTime=0
  const orientationSupported=typeof window!=='undefined'&&typeof window.DeviceOrientationEvent!=='undefined'
  const paint=()=>{
    for(const pad of pads)pad.classList.toggle('held',[...active.values()].includes(pad))
    if(wheel){
      wheel.classList.toggle('held',wheelPointer!==null||wheelTouch!==null)
      wheel.setAttribute('aria-valuenow',String(Math.round(wheelSteer*100)))
    }
    onChange()
  }
  let originX,lastAngle,rotation,radial
  function steerFrom(clientX,clientY){
    const r=wheelRect||wheel.getBoundingClientRect()
    const x=clientX-r.left-r.width/2,y=clientY-r.top-r.height/2
    const angle=Math.atan2(y,x),radius=Math.hypot(x,y)
    if(!wheelRect){
      wheelRect=r;originX=clientX;rotation=0;lastAngle=angle;radial=radius>r.width*.26
    }
    if(radial){
      if(radius<r.width*.11){lastAngle=null;return}
      if(lastAngle!==null){
        const d=angle-lastAngle
        rotation=clamp(rotation+Math.atan2(Math.sin(d),Math.cos(d)),-1.48,1.48)
      }
      lastAngle=angle
    }
    wheelSteer=wheelSteerCurve(radial?rotation/1.48:(clientX-originX)/(r.width*.45),sensitivity())
  }
  function releaseWheel(){wheelPointer=null;wheelTouch=null;wheelRect=null;wheelSteer=0;paint()}
  if(wheel){
    wheel.addEventListener('pointerdown',e=>{
      if(e.pointerType==='touch')return
      cancel(e);wheelPointer=e.pointerId;wheelRect=null
      try{wheel.setPointerCapture(e.pointerId)}catch{}
      steerFrom(e.clientX,e.clientY);paint()
    })
    wheel.addEventListener('pointermove',e=>{
      if(e.pointerId!==wheelPointer)return
      steerFrom(e.clientX,e.clientY);paint()
    })
    for(const type of ['pointerup','pointercancel','lostpointercapture'])
      wheel.addEventListener(type,e=>{if(e.pointerId===wheelPointer)releaseWheel()})
  }
  const currentAngle=()=>{
    const raw=screen.orientation&&Number.isFinite(screen.orientation.angle)?screen.orientation.angle:(window.orientation??0)
    return ((Math.round(raw/90)*90)%360+360)%360
  }
  function resetTilt(){
    tiltCenter=null;tiltValue=0;tiltBuffer.length=0;tiltCalStart=0;tiltLastTime=0
  }
  function setTiltState(next){
    if(tiltState===next)return
    tiltState=next;paint()
  }
  let lastRelative=-Infinity,range=19
  function onOrientation(e){
    if(!tiltOn)return
    const beta=Number.isFinite(e.beta)?e.beta:null,gamma=Number.isFinite(e.gamma)?e.gamma:null
    if(beta===null||gamma===null)return
    const stamp=performance.now()
    if(e.type==='deviceorientationabsolute'&&stamp-lastRelative<350)return
    if(e.type==='deviceorientation')lastRelative=stamp
    if(tiltState!=='active'){
      clearTimeout(tiltTimer);tiltState='active';paint()
    }
    const angle=currentAngle()
    if(angle!==tiltAngle){
      tiltAngle=angle;tiltLastEvent=stamp;resetTilt()
      tiltBuffer.push(screenTiltDegrees(e.beta,e.gamma,angle));tiltCalStart=performance.now()
      return
    }
    const raw=screenTiltDegrees(e.beta,e.gamma,angle)
    if(!Number.isFinite(raw))return
    const now=performance.now()
    tiltRaw=raw;tiltLastEvent=now
    const upright=Math.abs(angle%180?Math.sin(gamma*RAD)*Math.cos(beta*RAD):Math.sin(beta*RAD))
    if(tiltCenter===null){
      // Average the neutral hold for a short moment instead of trusting the
      // first noisy sensor event. The median rejects a single sudden spike.
      if(!tiltCalStart)tiltCalStart=now
      tiltBuffer.push(raw)
      if(tiltBuffer.length>32)tiltBuffer.shift()
      if(now-tiltCalStart>=185||tiltBuffer.length>=18){
        const sorted=[...tiltBuffer].sort((a,b)=>a-b)
        range=15+6*upright
        tiltCenter=sorted[Math.floor(sorted.length/2)]
        tiltBuffer.length=0;tiltValue=0;tiltLastTime=now
      }
      return
    }
    const delta=raw-tiltCenter
    if(Math.abs(delta)>70){
      resetTilt();tiltBuffer.push(raw);tiltCalStart=now;return
    }
    const dead=.85
    const n=clamp((Math.abs(delta)-dead)/(range-dead),0,1)
    const target=Math.sign(delta)*steerCurve(Math.pow(n,1.06),sensitivity())
    // Light smoothing removes sensor jitter; the car's steering filter adds
    // the rest so a small wrist movement never snaps the front wheels.
    const dt=clamp((now-(tiltLastTime||now-16))/1000,.008,.1)
    tiltLastTime=now
    tiltValue+=(target-tiltValue)*(1-Math.exp(-dt/(Math.abs(target-tiltValue)>.09?.019:.042)))
  }
  function orientationChanged(){
    setTimeout(()=>{tiltAngle=currentAngle();resetTilt();paint()},140)
  }
  function attachTilt(){
    if(tiltAttached||typeof window==='undefined')return
    tiltAttached=true;tiltAngle=currentAngle()
    window.addEventListener('deviceorientation',onOrientation,{passive:true})
    window.addEventListener('deviceorientationabsolute',onOrientation,{passive:true})
    screen.orientation?.addEventListener?.('change',orientationChanged)
    window.addEventListener('orientationchange',orientationChanged)
    clearTimeout(tiltTimer)
    // Keep listening after this notice: sensor events that arrive later still work.
    tiltTimer=setTimeout(()=>{if(tiltOn&&tiltState==='waiting')setTiltState('unavailable')},2200)
  }
  function tiltInfo(){
    if(tiltOn&&tiltState==='active'&&performance.now()-tiltLastEvent>2400){
      resetTilt();setTiltState('unavailable')
    }
    const ready=tiltOn&&tiltCenter!==null&&tiltState==='active'
    return {
      supported:orientationSupported,
      state:orientationSupported?(tiltState==='off'?'idle':tiltState):'unsupported',
      active:tiltOn&&tiltState==='active',
      ready,
      output:tiltOn?tiltValue:0,
      angle:ready?tiltRaw-tiltCenter:0,
      center:ready?tiltCenter:null
    }
  }
  // Called when the tilt mode is selected. It never asks for permission by
  // itself: on iOS that prompt only works inside a real tap on a button.
  function prepareTilt(){
    if(!orientationSupported){setTiltState('unsupported');return tiltInfo()}
    if(tiltOn)return tiltInfo()
    if(typeof window.DeviceOrientationEvent.requestPermission==='function'){
      if(tiltState!=='denied')setTiltState('permission')
      return tiltInfo()
    }
    attachTilt();tiltOn=true;resetTilt();setTiltState('waiting')
    return tiltInfo()
  }
  // Must run from a direct button press. It requests sensor permission on
  // devices that need it, then listens until real readings arrive.
  async function enableTilt(){
    if(tiltOn){
      if(tiltState==='unavailable'){
        resetTilt();setTiltState('waiting')
        clearTimeout(tiltTimer)
        tiltTimer=setTimeout(()=>{if(tiltOn&&tiltState==='waiting')setTiltState('unavailable')},2200)
      }
      return true
    }
    if(!orientationSupported){setTiltState('unsupported');return false}
    if(tiltPending)return tiltPending
    const ask=typeof window.DeviceOrientationEvent.requestPermission==='function'
    if(!ask){
      attachTilt();tiltOn=true;resetTilt();setTiltState('waiting');return true
    }
    tiltPending=(async()=>{
      try{
        const result=await window.DeviceOrientationEvent.requestPermission()
        if(result!=='granted'){setTiltState(result==='denied'?'denied':'permission');return false}
        attachTilt();tiltOn=true;resetTilt();setTiltState('waiting');return true
      }catch{
        // NotAllowedError usually means the call was not inside a user tap.
        setTiltState('permission');return false
      }
    })()
    try{return await tiltPending}finally{tiltPending=null}
  }
  function recenterTilt(){resetTilt();paint()}
  function move(id,x,y){
    const prev=active.get(id)
    if(!prev)return
    const next=document.elementFromPoint(x,y)?.closest('[data-input]')
    if(next&&next!==prev&&next.parentElement===prev.parentElement){active.set(id,next);paint()}
  }
  function release(id){if(active.delete(id))paint()}
  for(const pad of pads){
    pad.onkeydown=e=>{
      if(!['Enter','Space'].includes(e.code))return
      cancel(e);e.stopPropagation();active.set(e.code,pad);paint()
    }
    pad.onkeyup=e=>release(e.code)
    pad.onblur=()=>{release('Enter');release('Space')}
    pad.addEventListener('pointerdown',e=>{
      if(e.pointerType==='touch'&&'ontouchstart' in window)return
      cancel(e);pad.setPointerCapture(e.pointerId);active.set(e.pointerId,pad);paint()
    })
    pad.onpointermove=e=>move(e.pointerId,e.clientX,e.clientY)
    pad.onlostpointercapture=pad.onpointercancel=pad.onpointerup=e=>release(e.pointerId)
  }
  // Touch identifiers stay with the original finger, even across a button
  // boundary. Two fingers on one pedal must release independently.
  root.addEventListener('touchstart',e=>{
    for(const t of e.changedTouches){
      if(t.target.closest&&t.target.closest('#wheelSteer')){
        if(wheelTouch!==null)continue
        wheelTouch=t.identifier;wheelRect=null;steerFrom(t.clientX,t.clientY);continue
      }
      const pad=t.target.closest('[data-input]')
      if(pad)active.set('t'+t.identifier,pad)
    }
    paint()
  },{passive:true})
  root.addEventListener('touchmove',e=>{
    for(const t of e.changedTouches){
      if(t.identifier===wheelTouch){steerFrom(t.clientX,t.clientY);paint();continue}
      move('t'+t.identifier,t.clientX,t.clientY)
    }
  },{passive:true})
  for(const type of ['touchcancel','touchend'])root.addEventListener(type,e=>{
    for(const t of e.changedTouches){
      if(t.identifier===wheelTouch){releaseWheel();continue}
      release('t'+t.identifier)
    }
  },{passive:true})
  return {
    pressed(name){for(const pad of active.values())if(pad.dataset.input===name)return true;return false},
    clear(){active.clear();wheelPointer=null;wheelTouch=null;wheelSteer=0;wheelRect=null;paint()},
    steer(){return wheelSteer},
    tilt(){return tiltOn?tiltValue:0},
    tiltInfo,prepareTilt,enableTilt,recenterTilt
  }
}
