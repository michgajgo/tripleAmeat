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
  const surface=target=>target.closest('#race')&&!target.closest('button:not([data-input]),#tyreMenu')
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
    else if(tap&&(rapid||tap.multi||e.target.closest('#panel[data-kind=car] button'))&&e.cancelable&&!e.target.closest('select')){
      // Some browsers also swallow the first tap after a fast canvas drag.
      // Cancel the synthetic click and send a single press for an actual tap.
      cancel(e)
      const button=e.target.closest('button')
      if(button?.contains(document.elementFromPoint(t.clientX,t.clientY)))button.click()
    }
  },capture)
}

export function bindPads(root,onChange){
  const active=new Map(),pads=[...root.querySelectorAll('[data-input]')]
  function paint(){
    for(const pad of pads)pad.classList.toggle('held',[...active.values()].includes(pad))
    onChange()
  }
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
      const pad=t.target.closest('[data-input]')
      if(pad)active.set('t'+t.identifier,pad)
    }
    paint()
  },{passive:true})
  root.addEventListener('touchmove',e=>{
    for(const t of e.changedTouches){
      move('t'+t.identifier,t.clientX,t.clientY)
    }
  },{passive:true})
  for(const type of ['touchcancel','touchend'])root.addEventListener(type,e=>{
    for(const t of e.changedTouches){
      release('t'+t.identifier)
    }
  },{passive:true})
  return {
    pressed(name){for(const pad of active.values())if(pad.dataset.input===name)return true;return false},
    clear(){active.clear();paint()}
  }
}
