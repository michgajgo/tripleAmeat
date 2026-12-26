import {tyres} from './tyres.js'

// Keep the twenty positions mounted. Most updates change only the gap text.
export function timingTower(root){
  root.innerHTML=`<div class="towerTop"><div class="towerMark" translate="no">TRIPLE A</div>
    <div class="towerLap">LAP <b></b><span></span></div></div><div class="towerField"></div><div class="towerDetail" hidden></div>`
  const lap=root.querySelector('.towerLap b'),total=root.querySelector('.towerLap span')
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
    while(slots.length<drivers.length)add()
    while(slots.length>drivers.length)slots.pop().row.remove()
    drivers.forEach((r,i)=>{
      const slot=slots[i],t=tyres[r.tyre]??tyres[1]
      if(slot.driver!==r.id){
        slot.driver=r.id
        slot.row.classList.toggle('isMe',r.self)
        slot.badge.style.color=r.color
      }
      text(slot.name,r.name)
      if(slot.tyre.textContent!==t.code){
        text(slot.tyre,t.code);slot.tyre.style.color=t.color
        slot.tyre.setAttribute('aria-label',t.name)
      }
      const down=i?Math.floor((drivers[i-1].distance-r.distance)/r.trackLength):0
      const gap=!i?'Interval':down>0?`+${down} LAP`:Number.isFinite(r.ahead)?'+'+(r.ahead/1000).toFixed(3):'—'
      text(slot.gap,r.service?'정비':r.pit?'PIT':r.finish?'완주':gap)
      slot.gap.classList.toggle('pitTag',!!r.pit)
    })
    root.hidden=false
  }
}
