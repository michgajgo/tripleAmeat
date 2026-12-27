import {tyres} from './tyres.js'

export const phoneRanks=7
export const phoneDisplay=(device,screen)=>device.maxTouchPoints>0&&Math.min(screen.width,screen.height)<600

// Keep the visible slots mounted. Most updates change only the gap text.
// One decimal from 100 s on, as in a broadcast tower, so the column never widens.
export function gapText(ms){
  if(!Number.isFinite(ms))return '—'
  ms=Math.round(ms)
  return ms>=1e6?'+999.9':'+'+(ms<1e5?(ms/1000).toFixed(3):(Math.floor(ms/100)/10).toFixed(1))
}
export function timingTower(root,phone=false){
  root.innerHTML=`<div class="towerTop"><div class="towerMark" translate="no">TRIPLE A</div>
    <div class="towerLap">LAP <b></b><span></span><em hidden></em></div></div><div class="towerField"></div><div class="towerDetail" hidden></div>`
  const lap=root.querySelector('.towerLap b'),total=root.querySelector('.towerLap span')
  const own=root.querySelector('.towerLap em')
  const field=root.querySelector('.towerField'),detail=root.querySelector('.towerDetail')
  const slots=[]
  function text(el,value){if(el.textContent!==value)el.textContent=value}
  function add(){
    const row=document.createElement('div')
    row.className='timingRow'
    row.innerHTML=`<b>${slots.length+1}</b><i aria-hidden="true"></i><strong></strong><span></span><small></small>`
    field.append(row)
    const [position,badge,name,gap,tyre]=row.children
    slots.push({row,position,badge,name,gap,tyre})
  }
  return (drivers,current,laps,info='')=>{
    text(lap,String(current));text(total,'/ '+laps)
    text(detail,info);detail.hidden=!info
    const count=phone?Math.min(phoneRanks,drivers.length):drivers.length
    if(phone){
      const rank=drivers.findIndex(d=>d.self)+1
      own.hidden=rank<=count
      text(own,own.hidden?'':'나 '+rank+'위')
    }
    while(slots.length<count)add()
    while(slots.length>count)slots.pop().row.remove()
    for(let i=0;i<count;i++){
      const r=drivers[i]
      const slot=slots[i],t=tyres[r.tyre]??tyres[1]
      if(slot.driver!==r.id||slot.self!==r.self){
        slot.driver=r.id;slot.self=r.self
        slot.row.classList.toggle('isMe',r.self)
        slot.badge.style.color=r.color
      }
      text(slot.name,r.name)
      if(slot.tyre.textContent!==t.code){
        text(slot.tyre,t.code);slot.tyre.style.color=t.color
        slot.tyre.setAttribute('aria-label',t.name)
      }
      const down=i?Math.floor((drivers[i-1].distance-r.distance)/r.trackLength):0
      const gap=!i?'Interval':down>0?`+${down} LAP`:gapText(r.ahead)
      text(slot.gap,r.service?'정비':r.pit?'PIT':r.finish?'완주':gap)
      slot.gap.classList.toggle('pitTag',!!r.pit)
    }
    root.hidden=false
  }
}
