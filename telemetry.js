import {limping,limpSpeed} from './damage.js'
import {serviceStage} from './pit-crew.js'

const labels=['앞날개','뒷날개','차체','왼쪽 앞','오른쪽 앞','왼쪽 뒤','오른쪽 뒤']
const color=n=>n<25?'#ff655d':n<60?'#ffc643':'#55efd1'
const percent=n=>n>0?Math.max(1,Math.round(n*100)):0

function tyreReadout(get){
  const button=get('#fitted'),mean=get('#tyreMean'),state=get('#tyreState')
  const name=get('#heatName'),target=get('#heatTarget'),action=get('#tyreAction'),wheels=get('#heatWheels')
  wheels.innerHTML=labels.slice(3).map(label=>`<div><span>${label}</span><b></b><small></small></div>`).join('')
  let previous=''
  const level=(t,tyre)=>t<tyre.low?'예열 중':t>tyre.high?'과열':'적정'
  return c=>{
    const tyre=c.tyre,broken=c.condition.broken&15,temps=Array.from(c.heat.tread,Math.round)
    const key=`${temps}/${broken}/${tyre.code}/${c.timed}/${c.pendingTyre?.code}`
    if(key===previous)return
    previous=key
    let total=0,count=0,hot=false,cold=false
    for(let i=0;i<4;i++){
      const row=wheels.children[i],t=temps[i],gone=broken&(1<<i)
      const status=gone?'이탈':level(t,tyre)
      row.dataset.heat=status;row.children[1].textContent=gone?'—':`${t}°C`;row.lastChild.textContent=status
      if(!gone){total+=t;count++;hot||=t>tyre.high;cold||=t<tyre.low}
    }
    const summary=!count?'이탈':hot?'과열':cold?'예열 중':'적정'
    mean.textContent=count?`${Math.round(total/count)}°C`:'—'
    state.textContent=summary;button.dataset.heat=summary
    button.setAttribute('aria-label',`${tyre.name} 타이어 평균 ${mean.textContent}, ${summary} · 온도 보기 및 교체`)
    name.textContent=tyre.name;target.textContent=`적정 ${tyre.low}~${tyre.high}°C`
    action.textContent=c.pendingTyre?'현재 타이어 선택 시 예약 취소':c.timed?'피트 교체 예약':'출발 타이어 선택'
  }
}

export function makeTelemetry(root){
  const get=s=>root.querySelector(s),panel=get('#healthPanel'),toggle=get('#healthToggle')
  const temperatures=tyreReadout(get)
  const summary=toggle.querySelector('b'),map=toggle.querySelector('svg').children
  const alert=get('#damageNote'),message=alert.querySelector('span')
  const service=get('#serviceHud'),stage=service.querySelector('span'),clock=service.querySelector('b')
  const close=()=>{panel.hidden=true;toggle.setAttribute('aria-expanded','false')}
  panel.innerHTML='<h2>차량 내구도</h2>'+labels.map((name,i)=>`${i===3?'<h3>타이어 · 휠</h3>':''}<div><span>${name}</span><i></i><b></b></div>`).join('')
  const rows=panel.querySelectorAll('div')
  toggle.onclick=()=>{panel.hidden=!panel.hidden;toggle.setAttribute('aria-expanded',String(!panel.hidden))}
  document.addEventListener('pointerdown',e=>{if(!panel.hidden&&!get('#health').contains(e.target))close()},true)
  document.addEventListener('keydown',e=>{if(!panel.hidden&&e.key==='Escape'){close();toggle.focus();e.stopImmediatePropagation()}},true)
  let next=0,released=0,last='',warningUntil=0
  function reset(){next=0;last='';released=warningUntil=0;close();alert.hidden=true}
  function repaired(seconds){
    reset();released=performance.now()+2400
    message.textContent=`정비 완료 · ${seconds.toFixed(2)}초　가속해서 출발하세요`
  }
  function update(c,repair,now){
    if(service.hidden===!!repair){service.hidden=!repair;root.classList.toggle('repairing',!!repair)}
    if(repair){
      alert.hidden=true
      const t=repair.phase
      const task=repair.task||(t>=.41&&t<.69?(c.pendingTyre??c.tyre).code+' 타이어·배터리 교체':serviceStage(t))
      if(stage.textContent!==task)stage.textContent=task
      clock.textContent=`${Math.max(0,repair.duration-repair.elapsed).toFixed(2)}초`
      service.style.setProperty('--done',`${repair.progress*100}%`)
      return
    }
    if(now<next)return
    next=now+100
    temperatures(c)
    if(!c.durability){
      alert.classList.toggle('fixed',now<released);alert.hidden=now>=released
      return
    }
    const d=c.condition,values=[d.front,d.rear,d.body,...d.rubber.map((r,i)=>Math.min(r,d.mounts[i]))].map(percent)
    const lowest=Math.min(...values),worst=values.indexOf(lowest)
    summary.textContent=lowest+'%';summary.style.color=color(lowest)
    toggle.title=`최저 내구도 ${lowest}% · 눌러서 부위별 확인`
    for(let i=0;i<values.length;i++){
      const n=values[i],row=rows[i],wheel=i>=3?1<<(i-3):0
      const status=d.broken&wheel?'이탈':d.flat&wheel?'펑크':n?`${n}%`:'파손'
      map[i].style.fill=color(n);row.style.setProperty('--level',`${n}%`);row.style.setProperty('--tint',color(n))
      row.lastChild.textContent=status
    }
    const limp=limping(d)
    alert.classList.toggle('fixed',now<released&&!limp)
    if(now<released&&!limp){alert.hidden=false;return}
    const tyre=labels[3+Math.floor(Math.log2((d.broken&15)||d.flat||1))]
    const issue=d.broken&15?`${tyre} 바퀴 이탈`:!d.body?'차체 대파':d.flat?`${tyre} 타이어 펑크`:!d.front?'앞날개 파손':!d.rear?'뒷날개 파손':d.rear<.48?'뒷날개 손상 · DRS 잠김':lowest<60?`${labels[worst]} ${lowest<25?'위험':'주의'}`:d.body<1?'차량 손상':''
    if(issue!==last){warningUntil=now+3700;last=issue}
    alert.hidden=!issue||c.pit||now>warningUntil
    if(!alert.hidden){
      const text=issue+(limp?` · ${Math.round(limpSpeed*3.6)}km/h 이하로 피트까지 주행하세요`:' · 피트 정비 권장')
      if(message.textContent!==text)message.textContent=text
    }
  }
  return {update,reset,repaired,close}
}
