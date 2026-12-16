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

export function bindPads(root,onChange,options={}){
  const active=new Map(),pads=[...root.querySelectorAll('[data-input]')]
  const wheel=root.querySelector('#wheelSteer')
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
  const sensitivity=()=>clamp(Number(options?.sensitivity)||1,.5,2)
  let wheelSteer=0,wheelPointer=null,wheelTouch=null,wheelRect=null
  let tiltValue=0,tiltCenter=null,tiltOn=false,tiltPending=null
  const tiltBuffer=[]
  let tiltCalStart=0,tiltAngle=0
  const paint=()=>{
    for(const pad of pads)pad.classList.toggle('held',[...active.values()].includes(pad))
    if(wheel){
      wheel.classList.toggle('held',wheelPointer!==null||wheelTouch!==null)
      wheel.setAttribute('aria-valuenow',String(Math.round(wheelSteer*100)))
    }
    onChange()
  }
  function steerFrom(clientX){
    if(!wheel)return
    const r=wheelRect||(wheelRect=wheel.getBoundingClientRect())
    const half=Math.max(1,r.width*.5-10),dx=(clientX-(r.left+r.width*.5))/half
    // A small centre dead zone removes finger jitter. The sensitivity curve
    // keeps full lock at the rim while making small movements finer or quicker.
    const dead=.065
    const n=clamp((Math.abs(dx)-dead)/(1-dead),0,1)
    wheelSteer=Math.sign(dx)*steerCurve(n,sensitivity())
  }
  function releaseWheel(){wheelPointer=null;wheelTouch=null;wheelRect=null;wheelSteer=0;paint()}
  if(wheel){
    wheel.addEventListener('pointerdown',e=>{
      if(e.pointerType==='touch')return
      cancel(e);wheelPointer=e.pointerId;wheelRect=null
      try{wheel.setPointerCapture(e.pointerId)}catch{}
      steerFrom(e.clientX);paint()
    })
    wheel.addEventListener('pointermove',e=>{
      if(e.pointerId!==wheelPointer)return
      steerFrom(e.clientX);paint()
    })
    for(const type of ['pointerup','pointercancel','lostpointercapture'])
      wheel.addEventListener(type,e=>{if(e.pointerId===wheelPointer)releaseWheel()})
  }
  const currentAngle=()=>{
    const raw=screen.orientation&&Number.isFinite(screen.orientation.angle)?screen.orientation.angle:(window.orientation??0)
    return ((Math.round(raw/90)*90)%360+360)%360
  }
  function resetTilt(){
    tiltCenter=null;tiltValue=0;tiltBuffer.length=0;tiltCalStart=0
  }
  function onOrientation(e){
    if(e.beta==null&&e.gamma==null)return
    const angle=currentAngle()
    if(angle!==tiltAngle){tiltAngle=angle;resetTilt();tiltBuffer.push(screenTiltDegrees(e.beta,e.gamma,angle));tiltCalStart=performance.now();return}
    const raw=screenTiltDegrees(e.beta,e.gamma,angle)
    if(!Number.isFinite(raw))return
    const now=performance.now()
    if(tiltCenter===null){
      // Average the neutral hold for a short moment instead of trusting the
      // first noisy sensor event. The median rejects a single sudden spike.
      if(!tiltCalStart)tiltCalStart=now
      tiltBuffer.push(raw)
      if(tiltBuffer.length>28)tiltBuffer.shift()
      if(now-tiltCalStart>=240||tiltBuffer.length>=16){
        const sorted=[...tiltBuffer].sort((a,b)=>a-b)
        tiltCenter=sorted[Math.floor(sorted.length/2)]
        tiltBuffer.length=0;tiltValue=0
      }
      return
    }
    const delta=raw-tiltCenter
    if(Math.abs(delta)>65){resetTilt();return}
    const dead=1.35,range=20
    const n=clamp((Math.abs(delta)-dead)/(range-dead),0,1)
    tiltValue=Math.sign(delta)*steerCurve(n,sensitivity())
  }
  function orientationChanged(){
    setTimeout(()=>{tiltAngle=currentAngle();resetTilt();paint()},120)
  }
  async function enableTilt(){
    if(tiltOn)return true
    if(typeof window.DeviceOrientationEvent==='undefined')return false
    if(tiltPending)return tiltPending
    tiltPending=(async()=>{
      try{
        if(typeof DeviceOrientationEvent.requestPermission==='function'){
          const state=await DeviceOrientationEvent.requestPermission()
          if(state!=='granted')return false
        }
      }catch{return false}
      return await new Promise(resolve=>{
        let settled=false
        const finish=ok=>{
          if(settled)return
          settled=true;clearTimeout(timer)
          window.removeEventListener('deviceorientation',probe)
          window.removeEventListener('deviceorientation',onOrientation)
          if(ok){
            tiltOn=true;tiltAngle=currentAngle();resetTilt()
            window.addEventListener('deviceorientation',onOrientation)
            screen.orientation?.addEventListener?.('change',orientationChanged)
            window.addEventListener('orientationchange',orientationChanged)
          }
          resolve(ok)
        }
        const probe=e=>{
          if(e.beta==null&&e.gamma==null)return
          finish(true)
          onOrientation(e)
        }
        const timer=setTimeout(()=>finish(false),1300)
        window.addEventListener('deviceorientation',probe)
        window.addEventListener('deviceorientation',onOrientation)
      })
    })()
    try{return await tiltPending}finally{tiltPending=null}
  }
  function recenterTilt(){resetTilt()}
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
        wheelTouch=t.identifier;wheelRect=null;steerFrom(t.clientX);continue
      }
      const pad=t.target.closest('[data-input]')
      if(pad)active.set('t'+t.identifier,pad)
    }
    paint()
  },{passive:true})
  root.addEventListener('touchmove',e=>{
    for(const t of e.changedTouches){
      if(t.identifier===wheelTouch){steerFrom(t.clientX);paint();continue}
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
    clear(){active.clear();wheelPointer=null;wheelTouch=null;wheelSteer=0;resetTilt();paint()},
    steer(){return wheelSteer},
    tilt(){return tiltOn?tiltValue:0},
    enableTilt,recenterTilt
  }
}
