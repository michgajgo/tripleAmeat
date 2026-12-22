// Touch steering wheel. A drag turns it by the angle swept around the hub, so
// the grip point never matters and a second finger is free for the pedals.
const LOCK=Math.PI*.6

export function bindWheel(element,onChange){
  const rim=element.querySelector('svg')
  let pointer=null,turn=0,previous=0,hub={x:0,y:0,r:1}
  const bearing=e=>Math.atan2(e.clientY-hub.y,e.clientX-hub.x)
  function paint(){
    rim.style.transform=turn?`rotate(${(turn*180/Math.PI).toFixed(1)}deg)`:''
    element.setAttribute('aria-valuenow',String(Math.round(turn/LOCK*100)))
  }
  function release(notify){
    if(pointer===null&&!turn)return
    pointer=null;turn=0;element.classList.remove('held');paint()
    if(notify)onChange()
  }
  element.onpointerdown=e=>{
    if(pointer!==null)return
    e.preventDefault()
    const box=element.getBoundingClientRect()
    hub={x:box.left+box.width/2,y:box.top+box.height/2,r:box.width/2}
    pointer=e.pointerId;element.setPointerCapture(pointer);element.classList.add('held')
    previous=bearing(e)
  }
  element.onpointermove=e=>{
    if(e.pointerId!==pointer)return
    for(const point of e.getCoalescedEvents?.().length?e.getCoalescedEvents():[e]){
      const next=bearing(point),reach=Math.hypot(point.clientX-hub.x,point.clientY-hub.y)
      // Close to the hub a tiny movement spans a huge angle. Damp it there.
      const swept=Math.atan2(Math.sin(next-previous),Math.cos(next-previous))
      previous=next
      turn=Math.max(-LOCK,Math.min(LOCK,turn+swept*Math.min(1,reach/(hub.r*.45))))
    }
    paint();onChange()
  }
  element.onlostpointercapture=element.onpointercancel=e=>{if(e.pointerId===pointer)release(true)}
  element.onpointerup=e=>{if(e.pointerId===pointer)release(true)}
  const arrows={ArrowLeft:-1,ArrowRight:1}
  element.onkeydown=e=>{
    if(!Object.hasOwn(arrows,e.key)||pointer!==null)return
    e.preventDefault();e.stopPropagation()
    turn=LOCK*arrows[e.key];paint();onChange()
  }
  element.onkeyup=e=>{if(Object.hasOwn(arrows,e.key)&&pointer===null)release(true)}
  element.onblur=()=>{if(pointer===null)release(true)}
  const display=['#rimGear','#rimSpeed','#rimCharge','#rimBar','#rimRev'].map(id=>element.querySelector(id))
  let refresh=0
  return {get value(){return turn/LOCK},update(now,c,gear,charge){
    if(element.hidden||now<refresh)return
    refresh=now+65
    const [g,v,b,bar,rev]=display
    const speed=String(Math.round(Math.abs(c.speed)*3.6))
    if(g.textContent!==gear)g.textContent=gear
    if(v.textContent!==speed)v.textContent=speed
    if(b.textContent!==String(charge)){b.textContent=charge;bar.setAttribute('d',`M-40 12h${charge*.8}`)}
    rev.setAttribute('d',`M-43 -49l${Math.max(0,Math.min(87,(c.rpm-6200)/72))} .01`)
  },clear(){
    if(pointer!==null&&element.hasPointerCapture(pointer))element.releasePointerCapture(pointer)
    release(false)
  }}
}
