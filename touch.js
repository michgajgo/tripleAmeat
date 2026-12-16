// Safari can still smart-zoom a double tap despite viewport and touch-action.
// Keep the menu and the modal scrollable; only the track is an input surface.
const capture={passive:false,capture:true}
const cancel=e=>{if(e.cancelable)e.preventDefault()}
for(const type of ['gesturestart','gesturechange','gestureend','dblclick']){
  document.addEventListener(type,cancel,capture)
}
document.addEventListener('contextmenu',e=>{if(e.target.closest('#race'))cancel(e)},capture)

const taps=new Map()
let last
function surface(target){return target.closest('#race')&&!target.closest('button:not([data-input])')}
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
  const t=e.changedTouches.[0],nw=performance.now(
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

export function bindPads(root,onChange){
  const active=new Map(),pads=[...root.querySelectorAll('[data-input]')]
  const wheel=root.querySelector('#wheelSteer')
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
  let wheelSteer=0,wheelPointer=null,wheelTouch=null,wheelRect=null
  let tiltValue=0,tiltBase=null,tiltOn=false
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
    const half=Math.max(1,r.width*.5-8),dx=(clientX-(r.left+r.width*.5))/half
    const dead=.06
    wheelSteer=clamp(Math.sign(dx)*Math.max(0,(Math.abs(dx)-dead)/(1-dead)),-1,1)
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
  function onOrientation(e){
    const gamma=e.gamma,beta=e.beta
    if(gamma==null&&beta==null)return
    const angle=(((screen.orientation&&screen.orientation.angle)??window.orientation??0)%360+360)%360
    let raw
    if(angle===90)raw=beta??0
    else if(angle===270)raw=-(beta??0)
    else if(angle===180)raw=-(gamma??0)
    else raw=gamma??0
    if(!isFinite(raw))return
    if(tiltBase===null){tiltBase=raw;tiltValue=0;return}
    const d=raw-tiltBase,dead=3.2,range=18
    tiltValue=clamp((Math.abs(d)-dead)/range,-1,1)*Math.sign(d)
  }
  async function enableTilt(){
    if(tiltOn)return true
    if(typeof window.DeviceOrientationEvent==='undefined')return false
    try{
      if(typeof DeviceOrientationEvent.requestPermission==='function'){
        const state=await DeviceOrientationEvent.requestPermission()
        if(state!=='granted')return false
      }
    }catch{return false}
    if(!tiltOn){window.addEventListener('deviceorientation',onOrientation);tiltOn=true}
    tiltBase=null;tiltValue=0
    return true
  }
  function recenterTilt(){tiltBase=null;tiltValue=0}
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
    clear(){active.clear();wheelPointer=null;wheelTouch=null;wheelSteer=0;tiltValue=0;tiltBase=null;paint()},
    steer(){return wheelSteer},
    tilt(){return tiltOn?tiltValue:0},
    enableTilt,recenterTilt
  }
}
