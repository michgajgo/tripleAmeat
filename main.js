import {teams} from './teams.js'
import {listenTilt} from './tilt-input.js'
import {openTable,rankLimit,rankRemovalWorkflow,validLap} from './leaderboard.js'
import {suzuka,silverstone,courses,isCircuit,route,yas,monaco,circuit,courseName} from './circuit.js'
import {createIcons, Gamepad2, Maximize, Minimize, Settings, Trophy, X, Camera, Pause, Play, RotateCcw, ChevronLeft, ChevronRight, Users, Copy, Check, ArrowLeft, LogOut, Crown, Wifi, LoaderCircle, UserPlus, DoorOpen, Plus, Share} from 'lucide'
import {active,appleTouch,enter,guide,installed,leave,supported} from './full-screen.js'
import {unlock} from './engine.js'
import {tyres} from './tyres.js'
import {raceLaps,localGridSize} from './standings.js'
import {timingTower,phoneDisplay,phoneRanks} from './timing-tower.js'
import {createMultiplayer,driverName,normalizeCode,CODE_LENGTH} from './multiplayer.js'

if(import.meta.env.PROD&&'serviceWorker' in navigator){
  navigator.serviceWorker.register('./asset-cache.js',{scope:'./'}).catch(()=>{})
}
const $=s=>document.querySelector(s)
const iconSet={Gamepad2,Maximize,Minimize,Settings,Trophy,X,Camera,Pause,Play,RotateCcw,ChevronLeft,ChevronRight,Users,Copy,Check,ArrowLeft,LogOut,Crown,Wifi,LoaderCircle,UserPlus,DoorOpen,Plus,Share}
// Lucide also matches previously rendered SVGs. Limit replacements to new markup.
const icons=(root=document)=>createIcons({root,attrs:{'aria-hidden':'true'},icons:iconSet})
icons()
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))

const defaults={team:"apex",volume:1,sfx:1,engine:1,muted:false,deadzone:.06,curve:.4,precision:true,autoBrake:true,durability:true,line:true,haptic:true,meter:false,mini:true,leaderboard:true,driverTags:true,camera:'cockpit',quality:'auto',sensitivity:1,fixTime:false,fixWeather:false,flags:true,version:11}
Object.assign(defaults,{upscale:'off',sharpness:.45,headMotion:1,motionBlur:true,tilt:false,fullRaceMap:false,hud:true,topBar:true})
const options={...defaults}
// Limit the display only. All timing, saved records and final results remain intact.
const phone=phoneDisplay(navigator,screen)
const shownRanks=phone?phoneRanks:rankLimit
const CAMERAS=['cockpit','tcam','hood','chase'],QUALITIES=['auto','high','medium','low']
let best=0,game,loading=true,timer,joinDraft=''
const save=()=>{try{localStorage.setItem('triple-settings',JSON.stringify(options))}catch{}}
try{
  const prefs=JSON.parse(localStorage.getItem('triple-settings')||'{}')
  for(const key of ['muted','precision','autoBrake','durability','flags','line','haptic','meter','mini','fullRaceMap','hud','topBar','leaderboard','driverTags','fixTime','fixWeather'])if(key in prefs)options[key]=!!prefs[key]
  if(Object.hasOwn(teams,prefs.team))options.team=prefs.team
  if(QUALITIES.includes(prefs.quality))options.quality=prefs.quality
  if(['quality','balanced','speed'].includes(prefs.upscale))options.upscale=prefs.upscale
  if(typeof prefs.motionBlur==='boolean')options.motionBlur=prefs.motionBlur
  if(prefs.tilt===true&&window.DeviceOrientationEvent&&!window.DeviceOrientationEvent.requestPermission){
    options.tilt=true;listenTilt(true)
  }
  for(const k of ['headMotion','sharpness'])if(Number.isFinite(prefs[k]))options[k]=clamp(prefs[k],0,1)
  if(CAMERAS.includes(prefs.camera))options.camera=prefs.camera
  for(const k of ['volume','engine','sfx','deadzone','curve'])if(Number.isFinite(prefs[k]))options[k]=clamp(prefs[k],0,k==='deadzone'?.25:1)
  if(Number.isFinite(prefs.sensitivity))options.sensitivity=clamp(prefs.sensitivity,.5,2)
  if(prefs.version!==options.version)save()
  best=Number(localStorage.getItem(`${circuit}-best`))
}catch{}
const panel=$('#panel'),menu=$('#menu'),race=$('#race')

race.setAttribute('aria-label',courseName+' 타임 트라이얼')
race.querySelector('h1').textContent='TRIPLE A '+courseName
if(monaco)$('.circuit').innerHTML='<span class="flag" style="background:linear-gradient(#e92342 50%,white 50%)" aria-label="모나코"></span>Monte Carlo'
if(silverstone)document.querySelector('.circuit').textContent='Silverstone · GBR'
if(suzuka)document.querySelector('.circuit').textContent='Suzuka'
if(yas)document.querySelector('.circuit').textContent='Yas Marina'
function switchCourse(id){
  const url=new URL(location.href);url.searchParams.set('circuit',id);location.replace(url)
}
function outline(points){
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys)
  return `<svg aria-hidden="true" viewBox="${x-45} ${y-45} ${Math.max(...xs)-x+90} ${Math.max(...ys)-y+90}"><polygon points="${points.join(' ')}" stroke="currentColor" stroke-linejoin="round" fill="none" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>`
}
function bestOn(id){
  if(id===circuit)return best
  try{return Number(localStorage.getItem(id+'-best'))||0}catch{return 0}
}
function maps(){
  const role=multi.getState().role
  show('맵 선택',`<div class="tracks">${courses.map(([id,title,km,route])=>{
    const record=bestOn(id)
    return `<button data-map="${id}" aria-pressed="${id===circuit}" ${role||id===circuit?'disabled':''}>${outline(route)}<b>${title}</b><span>${km} km</span><small>${record?format(record):'기록 없음'}</small></button>`
  }).join('')}</div><p class="mapnote">${role==='guest'?'방장이 정한 코스에서 달려요.':role?'방을 닫고 코스를 선택한 뒤 새 방을 만들어 주세요.':'다른 맵을 누르면 현재 랩이 끝나고 새 코스의 출발선에서 시작해요.'}</p>`,'maps')
  for(const button of panel.querySelectorAll('[data-map]'))button.onclick=()=>switchCourse(button.dataset.map)
}
/* HUD tyre switcher ---------------------------------------------------- */
const tyreBox=$('#tyreBox'),fitted=$('#fitted'),tyreMenu=$('#tyreMenu')
if(tyreMenu){
  $('#tyreChoices').innerHTML=tyres.map((t,i)=>`<button type="button" class="tyreOpt" data-tyre="${i}" aria-label="${t.name} 타이어" title="${t.name} · 적정 ${t.low}~${t.high}°C" aria-pressed="${i===1}"><b style="--c:${t.color}">${t.code}</b></button>`).join('')
  const optionsList=[...tyreMenu.querySelectorAll('.tyreOpt')]
  for(const btn of optionsList)btn.onclick=e=>{
    e.stopPropagation()
    game?.setTyre(Number(btn.dataset.tyre))
    closeTyreMenu()
  }
  fitted.onclick=e=>{e.stopPropagation();if(tyreMenu.hidden)openTyreMenu();else closeTyreMenu()}
  document.addEventListener('pointerdown',e=>{if(!tyreMenu.hidden&&tyreBox&&!tyreBox.contains(e.target))closeTyreMenu()},true)
}
function closeTyreMenu(){
  if(!tyreMenu||tyreMenu.hidden)return
  tyreMenu.hidden=true;fitted.setAttribute('aria-expanded','false')
  if(tyreMenu.contains(document.activeElement))fitted.focus({preventScroll:true})
}
function openTyreMenu(){
  const code=fitted.dataset.request||$('#tyreCode').textContent
  for(const btn of tyreMenu.querySelectorAll('.tyreOpt')){
    const t=tyres[Number(btn.dataset.tyre)]
    btn.setAttribute('aria-pressed',String(t.code===code))
  }
  tyreMenu.hidden=false;fitted.setAttribute('aria-expanded','true')
}

const pad=(n,k=2)=>String(n).padStart(k,'0')
function format(time){
  const ms=Math.round(time*1000)
  return `${pad(Math.floor(ms/60000))}:${pad(Math.floor(ms/1000)%60)}.${pad(ms%1000,3)}`
}
if(best)$('#best').textContent=format(best)
function lap(time){
  const record=!best||time<best
  if(record){best=time;$('#best').textContent=format(time);try{localStorage.setItem(`${circuit}-best`,String(time))}catch{}}
  const notice=$('#notice');notice.hidden=false
  notice.textContent=`${record?'개인 최고 기록':'랩 기록'}  ${format(time)}`
  clearTimeout(timer);timer=setTimeout(()=>notice.hidden=true,4300)
}
function updateIcon(el,icon,label){
  el.setAttribute('aria-label',label);el.title=label;el.innerHTML=`<i data-lucide="${icon}"></i>`;icons(el)
}
const alone=installed()
const fullscreen=()=>{
  const full=active()
  document.documentElement.classList.toggle('systemExit',!!full&&appleTouch())
  for(const el of [$('#expand'),$('#raceExpand')]){
    el.hidden=alone
    updateIcon(el,full?'minimize':'maximize',full?'전체 화면 종료':'전체 화면')
  }
}
document.addEventListener('fullscreenchange',fullscreen)
document.addEventListener('webkitfullscreenchange',fullscreen)
fullscreen()
async function fill(){
  try{await enter()}
  catch{
    if(game?.running)game.stop()
    show('전체 화면','<p>이 창에서는 전체 화면을 지원하지 않아요. 게임을 별도 브라우저 창에서 열어 주세요.</p>')
  }
  fullscreen()
}
$('#expand').onclick=$('#raceExpand').onclick=async()=>{
  if(active()){try{await leave()}catch{}fullscreen()}
  else if(!appleTouch())fill()
  else{
    if(game?.running)game.stop()
    show('전체 화면',guide+`<div class="fullActions">${supported()?'<button id="fillNow" type="button">지금 브라우저에서 전체 화면</button>':''}</div>`,'full')
    if($('#fillNow'))$('#fillNow').onclick=async()=>{
      await fill()
      if(active()&&panel.dataset.kind==='full')back()
    }
  }
}
const heading=title=>`<div class="dialogTitle"><h2 id="panelTitle">${title}</h2><button id="close" type="button" aria-label="닫기"><i data-lucide="x"></i></button></div>`
function show(title,body,kind='info'){
  game?.closeInspection()
  closeBoard()
  panel.dataset.kind=kind
  panel.innerHTML=`${heading(title)}${body}`
  panel.setAttribute('aria-labelledby','panelTitle');icons(panel)
  if(!panel.open)panel.showModal()
  else $('#close').focus({preventScroll:true})
  panel.scrollTop=0
  $('#close').onclick=back
}
function back(){
  const kind=panel.dataset.kind
  if(kind==='reset'){settings();$('#resetPrefs').focus();return}
  if(kind==='result'||(kind==='solo'&&solo&&tower.hidden)){startSolo(null);return}
  if(kind==='multi'){settings();return}
  if(race.hidden)panel.close()
  else if(kind==='pause')resume()
  else pause()
}
panel.oncancel=e=>{e.preventDefault();back()}
panel.onclick=e=>{if(e.target!==panel)return;const b=panel.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)back()}

/* Multiplayer ---------------------------------------------------------- */
let raceMode='attack',solid=true,solo=null
const tower=$('#raceTower'),levels=['보통','상급','프로']
race.classList.toggle('phone',phone)
const showTiming=timingTower(tower,phone)
function applyDisplay(){
  race.classList.toggle('noTiming',!options.leaderboard)
  race.classList.toggle('noHud',!options.hud)
  race.classList.toggle('noBar',!options.topBar)
}
applyDisplay()
function flagChoice(on,locked=false){
  return `<button type="button" class="prefRow prefToggle flagChoice" role="switch" data-toggle="flags" aria-checked="${on}" ${locked?'disabled':''}><span>황색기 <small>${locked?'방장 설정':'VSC · 세이프티 카'}</small></span><span class="switch" aria-hidden="true"></span></button>`
}
function changeFlags(){
  if(multi.role==='guest')return
  options.flags=!options.flags;save()
  if(multi.role==='host')multi.setFlags(options.flags)
  else game?.setFlags(options.flags)
  $('.flagChoice')?.setAttribute('aria-checked',String(options.flags))
}
function startSolo(config){
  closeBoard();panel.close();solo=config;tower.hidden=!solo
  start()
}
function setupRace(){
  const choices=(name,values,selected)=>values.map((v,i)=>`<label><input type="radio" name="${name}" value="${v}" ${v===selected?'checked':''}><span>${name==='laps'?`<b>${v}</b>랩`:`<i class="paceBars" aria-hidden="true">${[0,1,2].map(j=>`<u class="${j<=i?'lit':''}"></u>`).join('')}</i>${v}`}</span></label>`).join('')
  show('레이싱 모드',`<div class="soloSetup">
    <div class="soloTrack">${outline(route)}<div><strong>${courseName}</strong><small>총 ${localGridSize}대 출전 · 11번째 출발</small></div></div>
    <fieldset class="lapChoices"><legend>랩 수 <output id="raceDistance"></output></legend>${choices('laps',raceLaps,solo?.laps??3)}</fieldset>
    <fieldset><legend>AI 난이도</legend>${choices('skill',levels,levels[solo?.level??1])}</fieldset>
    ${flagChoice(options.flags)}
    <div class="raceActions"><button id="raceBack" aria-label="이전 화면"><i data-lucide="arrow-left"></i></button><button id="goRace"><i class="chequers"></i>레이스 시작<i data-lucide="chevron-right"></i></button></div>
    ${solo?'<button class="soloExit">타임 트라이얼로 돌아가기</button>':''}
  </div>`,'solo')
  const updateDistance=()=>{$('#raceDistance').textContent=`총 ${(Number(courses.find(([id])=>id===circuit)[2]) * Number($('[name=laps]:checked').value)).toFixed(2)} km`}
  $('.soloSetup').onchange=updateDistance;updateDistance()
  $('.flagChoice').onclick=changeFlags
  $('#raceBack').onclick=back
  $('#goRace').onclick=()=>startSolo({laps:Number($('[name=laps]:checked').value),level:levels.indexOf($('[name=skill]:checked').value)})
  if(solo)$('.soloExit').onclick=()=>startSolo(null)
}
function raceOrder(rows,current,time,finished){
  const leader=rows[0]
  if(!finished)return showTiming(rows,clamp(1+Math.floor(leader.distance/leader.trackLength),current,solo.laps),solo.laps)
  const rank=rows.findIndex(r=>r.self)
  const list=rows.map((r,i)=>`<div class="driverRow ${r.self?'isMe':''}" style="--livery:${r.color}"><b>${i+1}</b><i></i>${r.name}<small>${r.finish!=null?format(r.finish):r.distance<0?'출발 전':`${Math.min(solo.laps,1+Math.floor(r.distance/r.trackLength))}랩`}</small></div>`).join('')
  game.stop();tower.hidden=true
  show('레이스 결과',`<div class="soloSetup"><div class="resultHead"><strong>${rank+1}위</strong><span>${solo.laps}랩 · ${levels[solo.level]}<br>${format(time)}</span></div>
    <div class="finishOrder">${list}</div><button id="goRace">다시 레이싱</button><button class="soloExit">타임 트라이얼로 돌아가기</button></div>`,'result')
  $('#goRace').onclick=setupRace;$('.soloExit').onclick=()=>startSolo(null)
  $('.finishOrder .isMe').scrollIntoView({block:'nearest'})
}
const board=$('#standings')
let nickname=''
try{nickname=driverName(localStorage.getItem('triple-driver'))}catch{}
const multi=createMultiplayer({
  name:nickname,
  flags:()=>options.flags,
  onFlags:enabled=>game?.setFlags(enabled),
  onControl:(state,rule)=>game?.control(state,rule),
  circuit,
  onCourse:joinCourse,
  onChange(state){
    if($('#restart'))$('#restart').disabled=state.role==='guest'
    if(state.role==='guest')$('.flagChoice')?.setAttribute('aria-checked',String(state.flags))
    if(!solo&&game?.setGhosts)game.setGhosts(state.role?state.players:[],state.selfId,state.env?.solid===true)
    if(panel.open&&panel.dataset.kind==='multi'){
      const field=$('#driverName')
      const draft=field&&document.activeElement===field?field.value:null
      paintMulti(state)
      const next=$('#driverName')
      if(next&&draft!==null){next.value=draft;next.focus()}
    }
    else{
      const summary=$('#multiSummary');if(summary)summary.textContent=multiSummary(state)
    }
  },
  onImpact:hit=>game?.contact(hit),
  onStart:env=>beginRaceFresh(env),
  onEnv:env=>{game?.syncConditions?.(env)},
  onState:(id,state,stamp)=>{game?.peerState?.(id,state,stamp)},
  onHandoff(){game?.stop();board.hidden=tower.hidden=true;paintMulti()},
  onBoard(rows,env,ping,loss){
    game?.ranks(rows)
    const state=multi.getState()
    const seconds=ms=>(Number(ms)/1000).toFixed(3)
    const own=rows.find(r=>r?.id===state.selfId)
    const complete=!!own?.finish&&rows.every(row=>row?.finish)
    if(env.mode!=='attack'&&!complete&&own){
      const drivers=[]
      for(const row of rows){
        const p=state.players.find(p=>p.id===row?.id)
        if(p)drivers.push({id:p.id,name:p.name,color:p.color,self:row===own,tyre:row.tyre,pit:row.pit,finish:row.finish,ahead:row.ahead})
      }
      if(phone){
        board.hidden=true
        return showTiming(drivers,rows[0].lap,env.laps)
      }
      const info=[env.solid?'충돌':'고스트']
      if(ping!=null)info.push(`${ping} ms · ${loss}% 손실`)
      if(Array.isArray(own.splits))own.splits.slice(0,3).forEach((ms,i)=>info.push(`S${i+1}  ${seconds(ms)}`))
      if(own.best)info.push('BEST  '+seconds(own.best))
      board.hidden=true
      return showTiming(drivers,rows[0].lap,env.laps,info.join('\n'))
    }
    tower.hidden=true
    const lines=[(rows[0]?.finish?'🏁 ': '')+(env.mode==='attack'?'TIME ATTACK':(env.laps||1)+' LAP')+(env.solid?' · 충돌':' · 고스트')+(ping===null?'':' · '+ping+' ms · '+loss+'% 손실')]
    const small=phone&&!complete
    if(small){
      const place=rows.indexOf(own)+1
      lines[0]=(env.mode==='attack'?'TIME ATTACK':(env.laps||1)+' LAP')+(place?'  ·  나 '+place+'위':'')
    }
    for(const [i,row] of rows.entries()){
      if(small&&i>=phoneRanks)break
      const p=state.players.find(p=>p.id===row?.id)
      if(!p)continue
      const gap=row.finish?(i?'+'+seconds(row.gap)+'s':seconds(row.finish)+'s'):i?(row.interval!=null?'+'+seconds(row.interval)+'s':'+'+Number(row.gap)+'m'):''
      lines.push('P'+(i+1)+' '+(row===own?'나':p.name)+'  L'+Number(row.lap)+'  '+gap)
    }
    if(!small&&Array.isArray(own?.splits))own.splits.slice(0,3).forEach((ms,i)=>lines.push('S'+(i+1)+'  '+seconds(ms)))
    if(!small&&own?.best)lines.push('BEST '+seconds(own.best))
    board.classList.toggle('podium',complete)
    if(complete){
      lines.unshift('최종 결과')
      rows.slice(0,3).forEach((_,i)=>lines[i+2]=['🥇','🥈','🥉'][i]+' '+lines[i+2])
    }
    board.textContent=lines.join('\n');board.hidden=false
  },
  onLeave(reason){
    board.hidden=tower.hidden=true
    game?.setFlags(false)
    game?.setGhosts?.([],null)
    game?.setFixedConditions?.()
    if(panel.open&&panel.dataset.kind==='multi')paintMulti(multi.getState())
    else if((reason==='host-left'||reason==='host-gone')&&!race.hidden){
      const notice=$('#notice');notice.hidden=false
      notice.textContent=reason==='host-left'?'방장이 방을 닫았어요. 이제 혼자 달려요.':'방장과의 연결이 끊겼어요. 이제 혼자 달려요.'
      clearTimeout(timer);timer=setTimeout(()=>notice.hidden=true,4300)
    }
  }
})
function multiSummary(state=multi.getState()){
  if(state.role==='host')return `방 코드 ${state.code} · ${state.players.length}명`
  if(state.role==='guest')return `참가 중 · 방 코드 ${state.code}`
  if(state.status==='creating')return '방을 만드는 중…'
  if(state.status==='joining')return '방에 참가하는 중…'
  return '방 만들기 · 코드로 참가'
}
function openMulti(){
  panel.dataset.kind='multi'
  paintMulti(multi.getState())
  if(!panel.open)panel.showModal()
  panel.scrollTop=0
}
function multiMarkup(state){
  const {status,role,error,code,players,selfId}=state,isHost=role==='host'
  let body=''
  if(status==='creating'||status==='joining'){
    body=`<div class="mpLoading" role="status"><i data-lucide="loader-circle" class="spin"></i><b>${status==='creating'?'방을 만드는 중…':'방에 참가하는 중…'}</b><span>${status==='creating'?`${courseName}에서 함께 달릴 방을 만들고 있어요.`:'방 코드를 확인하고 연결하고 있어요.'}</span><button type="button" class="ghostBtn" id="mpCancel">취소</button></div>`
  }else if(role&&(status==='hosting'||status==='joined')){
    body=`<div class="mpRoom">
      <div class="mpCodeCard">
        <span>${courseName} · ${isHost?'친구에게 방 코드를 알려 주세요':'게스트로 참가했어요'}</span>
        <div class="mpCode" id="mpCode" translate="no" aria-label="방 코드 ${code}">${code}</div>
        ${isHost?'<button type="button" class="copyBtn" id="mpCopy"><i data-lucide="copy"></i><span>코드 복사</span></button>':''}
      </div>
      <form id="driverForm" class="mpJoin">
        <input aria-label="내 이름" id="driverName" autocomplete="nickname" maxlength="24" required placeholder="내 이름 · 최대 12자" value="${escapeHtml(players.find(p=>p.id===selfId)?.name)}">
        <button type="submit" class="primaryBtn">이름 변경</button>
      </form>
      <div class="mpPlayersHead" aria-live="polite"><span><i data-lucide="users"></i> 참가자</span><b>${players.length} / ${state.max}명</b></div>
      <ul class="mpPlayers">${players.map(p=>`<li><span class="mpDot" style="--c:${p.color}"></span><b>${escapeHtml(p.name)}</b>${p.id===selfId?'<em>나</em>':''}${p.id==='host'?'<i data-lucide="crown"></i>':''}<span class="mpReady">연결됨</span></li>`).join('')}</ul>
      ${flagChoice(state.flags,!isHost)}
      ${isHost
        ?`<label>차량 <select id="carMode"><option value="ghost">고스트 · 충돌 없음</option><option value="solid">실제 차량 · 충돌 적용</option></select></label><label>레이스 <select id="raceMode"><option value="attack">타임어택 · 1랩</option>${raceLaps.map(laps=>`<option value="${laps}">랩 모드 · ${laps}랩</option>`).join('')}</select></label><div class="mpActions"><button type="button" class="primaryBtn" id="mpStart"><i data-lucide="play"></i>게임 시작</button>${players.length>1?'<button type="button" class="ghostBtn" id="handoff">방장 이관 후 나가기</button>':''}<button type="button" class="ghostBtn" id="mpLeave">방 닫기</button></div>
          <p class="hint">${players.length>1?'친구가 접속했어요. 게임을 시작하면 모두 함께 출발해요.':'친구가 코드를 입력하면 여기에 표시돼요. 혼자서도 시작할 수 있어요.'} 실제 차량 모드에서는 접촉 시 감속하거나 옆으로 밀려요.</p>`
        :`<div class="mpWaiting"><i data-lucide="wifi"></i><span>방장이 게임을 시작하면 자동으로 함께 출발해요.</span></div>
          <div class="mpActions"><button type="button" class="ghostBtn" id="mpLeave"><i data-lucide="log-out"></i>방 나가기</button></div>
          <p class="hint">실제 차량 모드에서는 접촉 시 감속하거나 옆으로 밀려요.</p>`}
    </div>`
  }else{
    body=`<div class="mpLobby">
      <p class="mpLead">서로 다른 Wi-Fi나 모바일 데이터에서도 <b>최대 10명</b>이 함께 달릴 수 있어요. 로그인 없이 방 코드로 참가하세요.</p>
      ${error?`<div class="mpError" role="alert"><i data-lucide="wifi"></i><span>${escapeHtml(error)}</span></div>`:''}
      <div class="mpCards">
        <section>
          <div class="mpCardIcon"><i data-lucide="door-open"></i></div>
          <h3>방 만들기</h3><p>방장이 되어 6자리 코드를 만들고 친구를 기다려요.</p>
          <button type="button" class="primaryBtn" id="mpHost"><i data-lucide="plus"></i>방 만들기</button>
        </section>
        <section>
          <div class="mpCardIcon"><i data-lucide="user-plus"></i></div>
          <h3>게스트로 참가</h3><p>6자리 코드를 입력하면 방장의 코스로 이동해요.</p>
          <div class="mpJoin"><input id="mpCodeInput" name="roomCode" type="text" inputmode="text" enterkeyhint="go" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="예: A7BC23…" aria-label="방 코드 6자리" value="${code||joinDraft}"><button type="button" class="primaryBtn" id="mpJoinBtn"><i data-lucide="user-plus"></i>참가</button></div>
          <span id="mpInvalid" role="alert" hidden>영문과 숫자로 된 6자리 방 코드를 입력해 주세요.</span>
        </section>
      </div>
      <p class="hint">기기 간 직접 연결이 어려우면 주행 정보를 암호화해 중계해요. 방장이 고스트 또는 실제 차량 모드를 고를 수 있어요.</p>
    </div>`
  }
  return `${heading('멀티플레이')}${body}`
}
async function copyCode(code,btn){
  let ok=false
  try{await navigator.clipboard.writeText(code);ok=true}catch{
    try{
      const input=document.createElement('textarea');input.value=code;input.style.position='fixed';input.style.opacity='0'
      document.body.appendChild(input);input.select();ok=document.execCommand('copy');input.remove()
    }catch{}
  }
  if(ok){
    btn.innerHTML='<i data-lucide="check"></i><span>복사됨</span>';icons(btn)
    setTimeout(()=>{const b=$('#mpCopy');if(b){b.innerHTML='<i data-lucide="copy"></i><span>코드 복사</span>';icons(b)}},1800)
  }else{const label=btn.querySelector('span');if(label)label.textContent='길게 눌러 복사하세요'}
}
function wireMulti(state){
  $('#close').onclick=back
  const form=$('#driverForm')
  if(form)form.onsubmit=e=>{
    e.preventDefault()
    const input=$('#driverName'),value=driverName(input.value)
    if(!multi.rename(value)){input.value='';input.reportValidity();return}
    nickname=value
    try{localStorage.setItem('triple-driver',value)}catch{}
  }
  const cancel=$('#mpCancel');if(cancel)cancel.onclick=()=>multi.leave()
  const leave=$('#mpLeave');if(leave)leave.onclick=()=>{joinDraft='';multi.leave()}
  const hostBtn=$('#mpHost');if(hostBtn)hostBtn.onclick=()=>{multi.clearError();multi.host()}
  const copy=$('#mpCopy');if(copy)copy.onclick=()=>copyCode(state.code,copy)
  if($('#handoff'))$('#handoff').onclick=()=>multi.handoff()
  const carMode=$('#carMode')
  if($('.flagChoice'))$('.flagChoice').onclick=changeFlags
  if(carMode){carMode.value=solid?'solid':'ghost';carMode.onchange=()=>solid=carMode.value==='solid'}
  const mode=$('#raceMode')
  if(mode){mode.value=raceMode;mode.onchange=()=>raceMode=mode.value}
  const start=$('#mpStart');if(start)start.onclick=()=>{
    if(!multi.connected||!game)return
    beginRaceFresh(multi.startRace({...game.conditionsState(),circuit,solid,mode:raceMode,laps:Number(raceMode)||1}))
  }
  if(state.status==='idle'){
    const input=$('#mpCodeInput'),join=$('#mpJoinBtn')
    const invalid=$('#mpInvalid')
    input.oninput=()=>{input.value=normalizeCode(input.value);joinDraft=input.value;invalid.hidden=true;input.removeAttribute('aria-invalid')}
    const submit=()=>{
      const value=normalizeCode(input.value)
      if(value.length!==CODE_LENGTH){invalid.hidden=false;input.setAttribute('aria-invalid','true');input.focus();return}
      joinDraft=value;multi.clearError();multi.join(value)
    }
    join.onclick=submit
    input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();submit()}}
  }
}
function paintMulti(state=multi.getState()){
  closeBoard()
  panel.dataset.kind='multi'
  panel.innerHTML=multiMarkup(state)
  panel.setAttribute('aria-labelledby','panelTitle');icons(panel)
  if(!panel.open)panel.showModal()
  panel.scrollTop=0
  wireMulti(state)
}
function joinCourse(course,code){
  try{sessionStorage.setItem('rejoin',code)}catch{}
  switchCourse(course)
}
function beginRaceFresh(env){
  if(multi.role==='guest'&&isCircuit(env?.circuit)&&env.circuit!==circuit){
    joinCourse(env.circuit,multi.getState().code);return
  }
  board.hidden=tower.hidden=true
  closeTyreMenu()
  if(panel.open)panel.close()
  $('#notice').hidden=true
  if(game.running)game.stop()
  race.prepend(view.canvas);view.canvas.setAttribute('aria-label',`${courseName} 서킷 주행`)
  menu.hidden=true;race.hidden=false
  game.start(true,env)
}

/* Help & settings ------------------------------------------------------ */
function help(){
  show('조작법',`<div class="guide">
   <div><b>가속 · 제동</b><span>↑ ↓ &nbsp; / &nbsp; W S</span></div><div><b>좌우 조향</b><span>← → &nbsp; / &nbsp; A D</span></div>
   <div><b>후진</b><span>정차 후 ↓ 또는 S 길게</span></div>
   <div><b>시점 변경</b><span>C</span></div><div><b>DRS 열기 · 닫기</b><span>E &nbsp; / &nbsp; RB</span></div><div><b>일시 정지</b><span>Esc &nbsp; / &nbsp; P</span></div></div>
   <p>미디엄 타이어로 출발해요. 방향은 직접 조작하세요. 설정에서 ‘코너 자동 감속’을 끄면 코너 진입 전에 직접 브레이크를 밟아야 해요.</p>
   <p>노면 화살표는 안내용이며 설정에서 끄거나 켤 수 있어요. 초록색은 가속, 노란색은 감속 준비, 빨간색은 제동 구간이에요.</p>
   <p>빨간불이 켜졌을 때 가속을 누르면 차는 멈춘 채 엔진 회전수와 소리만 올라가요. 그대로 누르고 있으면 5초 뒤 초록불과 함께 출발해요.</p>
   <p>제동을 계속 누르면 멈춘 뒤 0.45초 후에 후진해요. 피트 박스를 지나쳤을 때도 후진할 수 있어요. 가속을 누르면 다시 전진해요.</p>
   <p>설정에서 차량 내구성을 켜면 화면 위 차량 그림으로 부위별 내구도를 볼 수 있어요. 네 타이어는 거리와 하중, 급제동, 미끄러짐에 따라 따로 닳아요. 소프트는 빨리 닳고 하드는 오래가요. 첫 계측선을 통과하면 피트박스에서만 교체할 수 있어요.</p>
   <p>타이어 버튼에 평균 온도가 표시돼요. 누르면 각 바퀴의 온도와 현재 타이어의 적정 범위를 볼 수 있어요. 제동하면 앞바퀴, 가속하면 뒷바퀴, 코너에서는 바깥쪽 바퀴가 더 뜨거워져요. 비가 오면 빨리 식어요. 차갑거나 과열된 타이어는 접지력이 낮고, 과열되면 더 빨리 닳아요.</p>
   <p>앞날개가 휘면 조향이 둔해지고 뒷날개가 크게 손상되면 DRS가 잠겨요. 타이어가 터지면 차가 한쪽으로 쏠려요. 바퀴가 빠지거나 차체가 대파되면 시속 60km 이하로 직접 피트까지 이동하세요.</p>
   <p>자갈밭에 고속으로 진입해 옆으로 미끄러지면 새 타이어도 터질 수 있어요. 강한 충돌로 바퀴가 걸리거나 차체가 들리면 공중에서는 조향과 제동이 듣지 않아요.</p>
   <p>레이싱 모드와 멀티플레이에서 최대 25랩까지 달릴 수 있어요. AI도 파손, 타이어 마모와 날씨를 보고 피트에 들어가요. 순위표에서 진입과 정비 상태를 볼 수 있어요.</p>
   <p>주행로에 바퀴나 날개, 큰 표지판 조각, 자갈 더미가 떨어지면 황색기가 나와요. 황색기와 더블 황색기는 해당 구간에서, VSC는 전 구간에서 속도를 제한해요. 추월하지 말고 마샬이 있는 쪽을 피해 주세요. 통제 중에도 피트에 들어갈 수 있어요.</p>
   <p>바퀴가 주행로에 떨어지면 세이프티 카가 피트 출구에서 합류할 수 있어요. 앞차 뒤를 따라가세요. 통과나 언랩 지시를 받은 차만 세이프티 카 왼쪽으로 지나가요. 언랩은 한 바퀴를 더 돌아 대열 뒤에 붙는 절차예요. 녹색기가 나오면 다시 추월할 수 있어요.</p>
   <p>잔해 수습 구간에 대파된 차가 멈춰 있으면 마샬이 차를 피트로 옮겨요. 완주하지 못한 랩은 다시 달려야 해요. 멀티플레이에서는 방장만 황색기를 설정해요.</p>
   <p>하루는 20분이에요. 날씨는 3~5분마다 자동으로 바뀌어요. 화면 위 시각이나 날씨를 누르면 바로 다른 시각이나 날씨로 바뀌고, 바뀐 뒤에도 시간은 계속 흘러요. 설정에서 시간과 날씨를 고정하면 낮 12시의 맑은 햇살이 되고, 고정을 끄면 그때부터 원래 흐름이 이어져요.</p>
   <p>오른쪽 피트레인에서 내 노란 박스의 작은 중앙 네모에 차체 중심을 맞추면 정차해요. 화면에 앞뒤와 좌우 거리가 표시돼요. 타이어와 배터리 교체에 기본 2.6초가 걸려요. 날개·차체·휠이 손상되면 수리 시간이 추가돼요. 예약이 없으면 같은 종류의 새 타이어를 장착해요. 정비 시간도 랩 기록에 포함돼요. 정비 후 가속하면 출발해요.</p>
   <p>일시 정지에서 ‘차량 선택 · 보기’를 누르면 에이펙스 GP, 레드불, 페라리, 맥라렌 중에 고르고 차를 돌려 보거나 정비 과정을 천천히 재생할 수 있어요. 재생 중에는 주행 기록이나 실제 차량 상태가 바뀌지 않아요. 네 차의 주행 성능은 같아요. 후방 추적 시점에서 고회전으로 가속하면 배기구가 달아오르고, 고속에서 가속을 놓을 때 짧게 불꽃이 보여요.</p>
   <p>피트에서는 시속 100km로 제한돼요. 제한 표시가 사라지면 주행선에 맞춰 합류하세요. ${suzuka?'마지막 시케인을 지난 메인 직선':(silverstone?'5번과 14번':yas?'5번과 7번':monaco?'19번':'4번과 19번')+' 코너를 지난 직선'}에서 가속하면서 DRS를 켤 수 있어요. 제동하거나 가속을 놓으면 닫혀요. 비가 오면 DRS가 자동으로 닫혀요.</p>
   <p>C를 누르면 시점이 콕핏, T캠, 프론트 노즈, 후방 추적으로 차례로 바뀌어요. 설정에서도 고를 수 있어요.</p>
   <p>왼쪽 버튼으로 조향하고 오른쪽 페달로 가속하거나 제동해요. 조향과 페달은 동시에 누를 수 있어요.</p>
   <p>출발선을 처음 지나기 전에는 위쪽 타이어 버튼으로 바로 교체해요. 이후에는 다음 피트 정비 때 쓸 타이어를 예약해요. 다른 종류로 예약을 바꾸거나 현재 장착한 종류를 눌러 취소할 수 있어요.</p>
   <p>오른쪽 위 날씨를 눌러 맑음, 흐림, 비와 눈 세 단계씩을 고를 수 있어요. 중간 비부터 안개와 수막현상이 생길 수 있어요. 중간 비에는 인터미디어트(I), 강한 비에는 웨트(W)를 사용해 보세요.</p>
   <p>눈을 직접 고르면 자동 날씨에도 눈이 포함돼요. 맑음·흐림·비를 직접 고르면 자동으로 눈이 오지 않아요. 눈길에서는 타이어가 빨리 식고 제동거리가 길어지니 일찍 감속하세요. 중간 눈부터 바이저에 서리가 끼고, 많은 눈에서는 세이프티 카가 더 천천히 달려요. 눈이 그쳐도 잔설과 결빙이 심하면 DRS가 잠겨요. 최고 기록과 순위는 날씨 구분 없이 코스별로 집계해요.</p>
   <p>첫 가속 입력에 엔진음이 시작되고, 가속을 놓아도 주행음은 이어져요. 새로 시작하면 다시 가속할 때까지 조용해요.</p>
   ${monaco?'<p>터널에 들어가면 엔진음과 변속음이 양쪽 벽에 반사돼 울려요. 터널을 빠져나오면 울림이 서서히 잦아들어요.</p>':''}
   <p>왼쪽은 DRS(E 또는 RB), 오른쪽 번개는 배터리 부스트(B 또는 LB)예요. 켜 두면 버튼이 금색을 유지해요. 제동·후진·대파·방전 중에는 출력이 멈춰요. 피트에 들어가면 DRS와 부스트가 모두 꺼져요.</p>
   <p>배터리는 모든 코스에서 3MJ예요. 제동하거나 랩을 마쳐도 충전되지 않고, 내 노란 피트박스에서 정비를 마치면 교체돼요.</p>
   <p>게임패드는 왼쪽 스틱으로 조향하고 RT로 가속, LT로 제동해요. Y는 시점 변경, 메뉴 버튼은 일시 정지예요.</p>
   <p>설정의 멀티플레이에서 방을 만들고 6자리 코드를 공유해요. 다른 Wi-Fi나 모바일 데이터에서도 게스트로 참가할 수 있어요. 방장이 고스트 또는 실제 차량 모드를 고릅니다.</p>
   <p>계측선을 통과하면 측정을 시작해요. 한 바퀴를 마칠 때마다 이 브라우저에 최고 기록을 저장해요.</p>
   <p>슬릭 타이어는 zordew의 F1 TYRES PACK 2022를 게임에 맞게 수정했어요. <a href="./tyre-license.txt" target="_blank" rel="noopener">원본 출처와 이용 조건 (CC BY 4.0)</a></p>
   <p>세이프티 카는 OUTPISTON의 2019 Mercedes-Benz AMG GTR Safety Car를 게임에 맞게 수정했어요. <a href="./safety-license.txt" target="_blank" rel="noopener">원본 출처와 이용 조건 (CC BY-NC-SA 4.0)</a></p>`)
}
function settings(reset=false){
  const restored=reset===true
  const st=multi.getState(),guestEnv=st.role==='guest'&&st.env?st.env:null,envLocked=!!guestEnv
  const fixTime=guestEnv?!!guestEnv.fixedTime:!!options.fixTime,fixWeather=guestEnv?!!guestEnv.fixedWeather:!!options.fixWeather
  const flip=(key,label,checked,disabled=false)=>`<button type="button" class="prefRow prefToggle" role="switch" data-toggle="${key}" aria-checked="${checked}" ${disabled?'disabled':''}><span>${label}</span><span class="switch" aria-hidden="true"></span></button>`
  show('설정',`<div class="prefs">
    <div class="prefRow prefGroup">제작자 <strong>성주현</strong></div>
    <button id="pickMap" class="prefRow prefGroup">맵 선택 <strong>${courseName}　›</strong></button>
    <section class="prefGroup">
      ${flip('durability','차량 내구성 <small>타이어 마모 · 펑크 · 부품 파손</small>',options.durability)}
      <p class="hint">모든 모드에서 내 차에 적용돼요. 다시 켜면 수리하지 않은 손상이 돌아와요.</p>
      ${flagChoice(st.role?st.flags:options.flags,st.role==='guest')}
      <p class="hint">AI 레이싱은 직접, 멀티플레이는 방장이 정해요. 주행로에 위험한 잔해가 떨어졌을 때만 속도와 추월을 제한해요.</p>
    </section>
    <section class="prefGroup">
      <h3>사운드</h3>
      ${flip('muted','음소거',options.muted)}
      ${[['volume','전체'],['engine','엔진'],['sfx','효과음']].map(([key,label])=>`<label class="rangeRow">${label}<input id="${key}" type="range" min="0" max="1" step=".01"></label>`).join('')}
      <h3>조작</h3>
      ${flip('autoBrake','코너 자동 감속',options.autoBrake)}
      ${navigator.maxTouchPoints?flip('tilt','기울기 조향',options.tilt)+'<p class="hint" id="tiltHint" role="status">주행을 계속할 때 기기를 든 각도가 중앙이 돼요. 방향 버튼도 함께 쓸 수 있어요.</p>':''}
      <div class="rangeRow">
        <div class="rangeHead"><label for="sensitivity">조향 민감도</label><output id="sensitivityValue" for="sensitivity">${options.sensitivity.toFixed(2)}×</output></div>
        <label>데드존 <input type="range" id="deadzone" min="0" max=".25" step=".01"></label>
        <label>응답 <select id="curve"><option value="0.7">부드러움</option><option value="0.4">표준</option><option value="0.1">민감</option></select></label>
        <input type="range" id="sensitivity" min="0.5" max="2" step="0.05" value="${options.sensitivity}" aria-describedby="sensHint">
        <div class="rangeScale" aria-hidden="true"><span>둔감</span><span>표준</span><span>민감</span></div>
      </div>
      <p class="hint" id="sensHint">조향 민감도는 화면 버튼·키보드·게임패드에 적용돼요. 데드존과 응답은 게임패드 조향에만 적용돼요.</p>
      ${flip('precision','미세 조향',options.precision)}
      ${flip('line','바닥 안내 화살표',options.line)}
      ${flip('haptic','햅틱 진동',options.haptic)}
    </section>
    <section class="prefGroup">
      <h3>날씨 · 시간</h3>
      ${flip('fixTime','시간 고정 <small>낮 12:00 · 맑은 햇살</small>',fixTime,envLocked)}
      ${flip('fixWeather','날씨 고정 <small>맑음</small>',fixWeather,envLocked)}
      <p class="hint">${envLocked?'멀티플레이에서는 방장이 정한 날씨와 시간을 따라요.':'고정을 끄면 지금 시각과 날씨에서 원래 흐름이 다시 이어져요.'}</p>
    </section>
    <section class="prefGroup">
      <h3>화면 · 성능</h3>
      <p class="hint">건물 · 숲 · 나무 위치 © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap 기여자</a> · <a href="https://github.com/michgajgo/tripleAmeat/tree/main/buildings" target="_blank" rel="noopener">건물 자료</a> · <a href="https://github.com/michgajgo/tripleAmeat/tree/main/nature" target="_blank" rel="noopener">식생 자료</a> (ODbL 1.0)</p>
      <p class="hint">나무 높이는 <a href="https://registry.opendata.aws/dataforgood-fb-forests/" target="_blank" rel="noopener">WRI·Meta 수관 높이 지도</a> (2024, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, 원본 영상 © 2016 Maxar)를 코스에 맞게 가공했어요. 자료가 없는 곳은 주변 나무를 참고해 추정했어요.</p>
      ${navigator.storage?.persist?'<button class="prefRow" id="keepAssets">게임 데이터 보관 <small>저장소 유지 요청</small></button>':''}
      <div class="prefRow prefSelect"><label for="quality">그래픽 품질</label><select id="quality"><option value="auto">자동</option><option value="high">고화질 · 2K 텍스처</option><option value="medium">중간</option><option value="low">성능 우선</option></select></div>
      <div class="prefRow prefSelect"><label for="upscale">화면 업스케일링</label><select id="upscale"><option value="off">끔</option><option value="quality">품질 · 67%</option><option value="balanced">균형 · 58%</option><option value="speed">성능 · 50%</option></select></div>
      <div id="resolveOptions" ${options.upscale==='off'?'hidden':''}>
        <p class="hint">3D 화면을 낮은 해상도로 그린 뒤 이전 화면의 디테일을 더해요. 숫자와 버튼은 원래 해상도로 표시해요.</p>
        <label class="rangeRow">선명도<input id="sharpness" type="range" min="0" max="1" step=".05"></label>
      </div>
      ${flip('motionBlur','모션 블러',options.motionBlur)}
      <div class="prefRow prefSelect"><label for="perspective">주행 시점</label><select id="perspective"><option value="cockpit">콕핏</option><option value="tcam">T캠</option><option value="hood">프론트 노즈</option><option value="chase">후방 추적</option></select></div>
      <label class="rangeRow">시점 흔들림<input id="headMotion" type="range" min="0" max="1" step=".05"></label>
      ${flip('hud','주행 정보 <small>랩 · 시간 · 지도 · 속도</small>',options.hud)}
      ${flip('topBar','위쪽 버튼 <small>타이어 · 내구도 · 시각 · 시점</small>',options.topBar)}
      ${flip('mini','미니맵',options.mini)}
      ${flip('fullRaceMap','레이스 미니맵 · 전체 코스 표시',options.fullRaceMap)}
      ${flip('leaderboard','리더보드 · 주행 순위',options.leaderboard)}
      ${flip('driverTags','상대 차량 순위와 이름',options.driverTags)}
      ${flip('meter','프레임 수 표시',options.meter)}
      <p class="hint">자동 품질은 120 FPS를 우선하고, 어려우면 60 FPS를 목표로 해상도와 세부 표현을 조절해요. 고화질은 60 FPS가 안 나올 때만 주변 반사와 먼 배경부터 줄이고 해상도는 마지막에 조금 낮춰요. 실제 주행 프레임은 기기와 화면 주사율에 따라 최대 240 FPS예요.</p>
    </section>
    <section class="prefGroup">
      <h3>멀티플레이</h3>
      <button type="button" class="wideBtn" id="openMulti"><i data-lucide="users"></i><span id="multiSummary">${multiSummary(st)}</span><i data-lucide="chevron-right"></i></button>
      <p class="hint">다른 Wi-Fi에서도 방 코드로 최대 10명이 함께 달릴 수 있어요.</p>
    </section>
    <section class="prefGroup resetGroup">
      <button type="button" class="wideBtn" id="resetPrefs"><i data-lucide="rotate-ccw"></i><span>설정값 초기화</span><i data-lucide="chevron-right"></i></button>
      <p class="hint">최고 기록, 선택한 차량과 코스는 그대로예요.</p>
      ${restored?'<p class="resetDone" tabindex="-1">기본 설정으로 되돌렸어요.</p>':''}
    </section>
  </div>`,'settings')
  $('#resetPrefs').onclick=confirmReset
  if(restored)$('.resetDone').focus()
  $('#pickMap').onclick=maps
  const keep=$('#keepAssets')
  if(keep)keep.onclick=async()=>{
    keep.disabled=true
    try{
      keep.textContent=await navigator.storage.persist()?'브라우저 저장소 유지 허용됨':'브라우저 기본 저장 정책 사용 중'
    }catch{keep.textContent='저장소 유지 요청을 지원하지 않아요'}
  }
  for(const [key,id] of [['quality','#quality'],['camera','#perspective'],['upscale','#upscale']]){
    const el=$(id);el.value=options[key]
    el.onchange=e=>{
      options[key]=e.target.value;save()
      if(key==='upscale')$('#resolveOptions').hidden=options.upscale==='off'
      if(key==='quality')game?.refreshOptions?.()
    }
  }
  for(const row of panel.querySelectorAll('.prefSelect')){
    const el=row.querySelector('select'),label=row.querySelector('label')
    if(label)label.onclick=e=>e.preventDefault()
    row.onclick=e=>{
      if(!el||e.target===el)return
      el.focus({preventScroll:true})
      try{if(!el.disabled)el.showPicker?.()}catch{}
    }
  }
  for(const k of ['volume','engine','sfx','deadzone','curve','headMotion','sharpness']){
    const el=$('#'+k)
    el.value=options[k]
    el.oninput=()=>{options[k]=Number(el.value);save()}
  }
  const sens=$('#sensitivity'),sensValue=$('#sensitivityValue')
  sens.oninput=()=>{
    options.sensitivity=clamp(Number(sens.value)||1,.5,2)
    sensValue.textContent=`${options.sensitivity.toFixed(2)}×`;save()
  }
  for(const b of panel.querySelectorAll('[data-toggle]'))b.onclick=async()=>{
    if(b.disabled)return
    const key=b.dataset.toggle
    if(key==='tilt'){
      b.disabled=true
      const permitted=await listenTilt(!options.tilt)
      b.disabled=false
      if(!b.isConnected){listenTilt(false);return}
      $('#tiltHint').textContent=permitted?'주행을 계속할 때 기기를 든 각도가 중앙이 돼요.':'기울기 센서에 접근할 수 없어요. 브라우저에서 동작 센서 권한을 허용해 주세요.'
      if(!permitted)return
    }
    if(key==='flags')return changeFlags()
    if(key==='fixTime'||key==='fixWeather'){
      if(envLocked)return
      options[key]=!options[key];b.setAttribute('aria-checked',String(options[key]));save()
      const state=game?.setFixedConditions?.()
      if(state&&multi.role==='host')multi.broadcastEnv(state)
    }else{
      options[key]=!options[key];b.setAttribute('aria-checked',String(options[key]));save()
      if(['leaderboard','hud','topBar'].includes(key))applyDisplay()
      if(key==='durability')game?.syncDurability()
    }
  }
  $('#openMulti').onclick=openMulti
  if(solo){$('#openMulti').disabled=true;$('#multiSummary').textContent='타임 트라이얼에서 멀티플레이 가능'}
}
function confirmReset(){
  show('설정값을 초기화할까요?',`<div class="resetDialog">
    <p>소리, 화면, 조작, 내구성, 날씨 관련 설정을 기본값으로 되돌려요. 최고 기록과 선택한 차량·코스는 그대로예요.</p>
    <div class="resetActions"><button type="button" id="cancelReset">취소</button><button type="button" id="applyReset">기본값으로 초기화</button></div>
  </div>`,'reset')
  $('#cancelReset').onclick=back
  $('#cancelReset').focus()
  $('#applyReset').onclick=()=>{
    flushCamera()
    Object.assign(options,defaults,{team:options.team})
    listenTilt(false)
    save()
    applyDisplay()
    game?.resetQuality()
    game?.syncDurability()
    if(multi.role==='host')multi.setFlags(options.flags)
    else if(solo)game?.setFlags(options.flags)
    if(multi.role!=='guest'){
      const state=game?.setFixedConditions()
      if(state&&multi.role==='host')multi.broadcastEnv(state)
    }
    settings(true)
  }
}
$('#help').onclick=help;$('#settings').onclick=settings
let cameraSave=0
function flushCamera(){if(cameraSave){clearTimeout(cameraSave);cameraSave=0;save()}}
function camera(){
  options.camera=CAMERAS[(CAMERAS.indexOf(options.camera)+1)%CAMERAS.length]
  clearTimeout(cameraSave);cameraSave=setTimeout(flushCamera,240)
}
window.addEventListener('pagehide',flushCamera)
let leaderboard
function closeBoard(){leaderboard?.close();leaderboard=null}
panel.addEventListener('close',()=>{if(!panel.open)closeBoard()})
window.addEventListener('pagehide',closeBoard)
window.addEventListener('pageshow',event=>{
  if(event.persisted&&panel.open&&panel.dataset.kind==='pause')rankings()
})

function rankings(){
  closeBoard()
  const picker=$('#rankCourse'),course=picker.value
  const ms=Math.round(bestOn(course)*1000),eligible=validLap(course,ms)
  const form=$('#publishTime'),button=form.querySelector('button'),input=$('#rankId')
  const list=$('#rankList'),state=$('#rankStatus'),result=$('#postResult')
  const target=$('#rankRemovalTarget'),code=$('#rankRemovalCode'),copy=$('#rankRemovalCopy')
  const copyStatus=$('#rankRemovalStatus')
  function updateRemovalCode(){
    code.value=target.value?`${course}:${target.value}`:''
    copy.disabled=!code.value
    copyStatus.textContent=''
  }
  target.onchange=updateRemovalCode
  copy.onclick=async()=>{
    const value=code.value
    try{
      await navigator.clipboard.writeText(value)
      if(code.value===value)copyStatus.textContent='기록 코드를 복사했어요.'
    }catch{
      if(code.value!==value)return
      code.focus()
      code.select()
      copyStatus.textContent='선택된 코드를 직접 복사해 주세요.'
    }
  }
  if(list.dataset.course!==course){
    list.dataset.course=course;list.replaceChildren()
    target.replaceChildren(new Option('삭제할 기록 선택',''))
  }
  target.value=''
  updateRemovalCode()
  let online=false,posted=false,sending=false
  input.value=''
  try{input.value=driverName(localStorage.getItem('triple-board-name'))}catch{}
  $('#rankBest').textContent=ms>0?format(ms/1000):'--:--.---'
  result.textContent=eligible?'아이디와 이 코스의 최고 기록이 공개됩니다.':'이 코스에서 한 바퀴를 완주하면 기록을 올릴 수 있어요.'
  state.textContent='연결 중…'
  state.classList.remove('online')
  function enable(){
    button.disabled=!eligible||posted||!online||sending||!driverName(input.value)
    input.disabled=!eligible||posted||sending
    picker.disabled=sending
  }
  input.oninput=event=>{
    if(!event.isComposing&&input.value.length>12)input.value=Array.from(input.value).slice(0,12).join('')
    enable()
  }
  function connection(count){
    online=count>0
    state.textContent=online?'연결됨':'오프라인 · 저장된 순위'
    state.classList.toggle('online',online)
    enable()
  }
  enable()
  const timeout=setTimeout(()=>{if(!online)connection(0)},6500)
  const board=openTable(course,(rows,id,own)=>{
    posted=!!own&&own.ms<=ms
    enable()
    const markup=Array.from({length:shownRanks},(_,i)=>{
      const r=rows[i],mine=r?.id===id
      const label=r?escapeHtml(r.name)+(mine?' · 나':''):'—'
      return `<li class="${mine?'mine':r?'':'vacant'}"><b>${i+1}</b><span>${label}</span><strong>${r?format(r.ms/1000):'--:--.---'}</strong></li>`
    }).join('')
    if(list.innerHTML!==markup)list.innerHTML=markup
    const chosen=target.value
    target.replaceChildren(new Option('삭제할 기록 선택',''),...rows.map((row,i)=>
      new Option(`${i+1}위 · ${row.name} · ${format(row.ms/1000)}`,row.id)
    ))
    if(rows.some(row=>row.id===chosen))target.value=chosen
    else updateRemovalCode()
    if(posted){
      input.value=own.name
      result.textContent=rows.slice(0,shownRanks).includes(own)?'등록한 기록이에요. 기록을 단축하면 다시 올릴 수 있어요.':`등록한 기록은 현재 ${shownRanks}위 밖이에요.`
    }
  },connection)
  leaderboard={close(){clearTimeout(timeout);board.close()}}
  const current=leaderboard
  form.onsubmit=async e=>{
    e.preventDefault()
    if(button.disabled||current!==leaderboard)return
    const value=driverName(input.value)
    sending=true;enable();result.textContent='기록을 올리는 중…'
    try{
      await board.submit(value,ms)
      try{localStorage.setItem('triple-board-name',value)}catch{}
    }catch(error){
      if(current===leaderboard&&!posted)result.textContent=error.message
    }finally{
      if(current===leaderboard){sending=false;enable()}
    }
  }
}

function inspectCar(){
  const title=()=>`<span style="color:${teams[options.team].accent}">${teams[options.team].number}</span> ${teams[options.team].title}`
  show(title(),`<div id="carStage"></div>
    <div class="teamPicker" role="group" aria-label="차량 선택">
      ${Object.entries(teams).map(([id,t])=>`<button type="button" data-team="${id}" aria-pressed="${id===options.team}" style="--paint:${t.accent};--trim:${t.stripe}"><b>${t.number}</b>${t.name}</button>`).join('')}
    </div>
    <output id="serviceLabel" hidden></output>
    <div class="angles" role="group" aria-label="차량 시점">
      <button data-angle aria-pressed="true">앞</button><button data-angle aria-pressed="false">옆</button><button data-angle aria-pressed="false">뒤</button>
      <button id="showService" aria-controls="serviceLabel" aria-pressed="false"><i data-lucide="play" fill="currentColor"></i><span>정비 재생</span></button>
    </div>`,'car')
  $('#panelTitle').translate=false
  game.inspect($('#carStage'))
  const choices=document.querySelectorAll('[data-team]')
  for(const button of choices)button.onclick=()=>{
    const id=button.dataset.team
    if(id===options.team)return
    game.setTeam(id);options.team=id;save()
    $('#panelTitle').innerHTML=title()
    for(const other of choices)other.setAttribute('aria-pressed',String(other===button))
  }
}
let pauseKey
function pause(){
  if(loading||race.hidden)return
  closeTyreMenu()
  game.stop()
  // The map outline, control icons and ranking form are stable across a
  // restart. Refresh session data without rebuilding the dialog and SVGs.
  const key=`${multi.role}/${solo?.laps}/${solo?.level}`
  if(panel.dataset.kind==='pause'&&key===pauseKey){
    $('#rankCourse').value=circuit
    $('.rankModeration').open=false
    if(!panel.open)panel.showModal()
    else $('#close').focus({preventScroll:true})
    panel.scrollTop=0
    rankings()
    return
  }
  pauseKey=key
  show('일시 정지',`<div class="paddock">
    <div class="pauseControls">
      <button id="pickMap">${outline(route)}<span>${courseName}<small>맵 선택 <i data-lucide="chevron-right"></i></small></span></button>
      <button id="continue"><i data-lucide="play" fill="currentColor"></i>계속 주행</button>
      <button id="soloMode" ${multi.role?'disabled':''}><i data-lucide="trophy"></i>${multi.role?'방을 나가면 레이싱 가능':solo?`레이싱 모드 · ${solo.laps}랩 · ${levels[solo.level]}`:'레이싱 모드'}<i data-lucide="chevron-right"></i></button>
      <button id="inspectCar"><i data-lucide="camera"></i>차량 선택 · 보기</button>
      <button id="prefs"><i data-lucide="settings"></i>설정</button>
      <button id="guide"><i data-lucide="gamepad-2"></i>조작법</button>
      <button id="restart"><i data-lucide="rotate-ccw"></i>다시 시작</button>
    </div>
    <section class="ranking${phone?' phone':''}" id="rankings" aria-labelledby="rankTitle">
      <div class="rankHead">
        <h3 id="rankTitle"><i data-lucide="trophy"></i>랭킹보드</h3>
        <select id="rankCourse" aria-label="랭킹 코스">
          ${courses.map(([id,title])=>`<option value="${id}" ${id===circuit?'selected':''}>${title}</option>`).join('')}
        </select>
      </div>
      <div class="rankColumns"><span>순위</span><span>아이디</span><span>랩타임</span></div>
      <ol id="rankList" aria-label="코스별 상위 ${shownRanks}명"></ol>
      <div class="personal">개인 최고 기록 <strong id="rankBest"></strong><small id="rankStatus"></small></div>
      <form id="publishTime" class="mpJoin">
        <input id="rankId" aria-label="공개할 아이디" aria-describedby="postResult" placeholder="아이디 · 최대 12자" maxlength="24" autocomplete="off" spellcheck="false" required>
        <button type="submit" class="primaryBtn" disabled>기록 올리기</button>
      </form>
      <div id="postResult" role="status"></div>
      <details class="rankModeration">
        <summary>운영자 기록 관리</summary>
        <select id="rankRemovalTarget" aria-label="삭제할 기록"></select>
        <div class="rankRemovalCode">
          <input id="rankRemovalCode" aria-label="기록 코드" readonly>
          <button type="button" id="rankRemovalCopy" disabled>코드 복사</button>
        </div>
        <div id="rankRemovalStatus" role="status"></div>
        <p>기록을 선택하고 코드를 복사하세요. GitHub에서 저장소 쓰기 권한이 있는 계정으로 로그인한 뒤 Run workflow의 Record 칸에 붙여 넣으세요.</p>
        <a href="${rankRemovalWorkflow}" target="_blank" rel="noopener">GitHub에서 삭제 승인하기</a>
      </details>
    </section>
  </div>`,'pause')
  $('#pickMap').onclick=maps
  $('#rankCourse').onchange=rankings
  rankings()
  $('#continue').onclick=resume;$('#prefs').onclick=settings;$('#guide').onclick=help
  $('#soloMode').onclick=setupRace
  $('#inspectCar').onclick=inspectCar
  $('#restart').disabled=multi.role==='guest'
  $('#restart').onclick=()=>{
    if(multi.role==='guest')return
    closeBoard();panel.close()
    if(multi.connected&&multi.role==='host')beginRaceFresh(multi.startRace({...game.conditionsState(),circuit,solid,mode:raceMode,laps:Number(raceMode)||1}))
    else start()
  }
}
function resume(){closeBoard();panel.close();game.start(false)}
function restoreAudio(){if(game?.running&&!document.hidden)unlock(false)}
window.addEventListener('focus',restoreAudio)
window.addEventListener('pageshow',restoreAudio)
$('#camera').onclick=camera;$('#pause').onclick=pause
const view={root:race,canvas:$('#world'),speed:$('#velocity .speed'),place:$('#place'),laps:$('#lapTotal'),timer:$('#time'),lap:$('#lap'),fps:$('#fps'),route:$('#route'),line:$('#line'),dot:$('#position')}
async function prepare(){
  const overlay=$('#loading'),actions=$('#loadActions'),status=$('#prepare')
  overlay.setAttribute('data-loading','');actions.hidden=true;status.textContent='서킷 준비 중…'
  try{
    const {createGame}=await import('./game.js')
    game=await createGame(view,options,{camera,pause,lap,format,raceOrder,closeTyres:closeTyreMenu,isGuest:()=>multi.role==='guest',sendState:state=>multi.sendState(state),sendEnv:env=>multi.broadcastEnv({...env,circuit})})
    const st=multi.getState();if(st.role)game.setGhosts(st.players,st.selfId,st.env?.solid===true)
    start();await game.firstFrame();loading=false;overlay.hidden=true;overlay.removeAttribute('data-loading')
    try{
      localStorage.setItem('triple-track',circuit)
      const url=new URL(location.href);url.searchParams.delete('circuit');history.replaceState(null,'',url)
    }catch{}
    try{
      const rejoin=sessionStorage.getItem('rejoin');sessionStorage.removeItem('rejoin')
      if(rejoin){game.stop();paintMulti();multi.join(rejoin)}
    }catch{}
  }catch(error){
    console.error(error)
    overlay.removeAttribute('data-loading')
    $('#otherMap').textContent=(monaco||yas)?'스파로 돌아가기':'모나코 열기'
    $('#otherMap').onclick=()=>switchCourse((monaco||yas)?'spa':'monaco')
    status.textContent=/WebGL/i.test(error.message)?'3D 그래픽을 지원하는 브라우저에서 열어 주세요.':'서킷을 열 수 없어요. 연결을 확인하고 다시 시도해 주세요.'
    actions.hidden=false
  }
}
// A failed dynamic module import may be cached for the lifetime of the page.
$('#retry').onclick=()=>location.reload()
prepare()
function start(){
  closeTyreMenu()
  $('#notice').hidden=true
  race.prepend(view.canvas);view.canvas.setAttribute('aria-label',`${courseName} 서킷 주행`)
  menu.hidden=true;race.hidden=false
  let env
  if(multi.connected&&multi.role==='host')env=multi.startRace({...game.conditionsState(),circuit,solid,mode:raceMode,laps:Number(raceMode)||1})
  game.start(true,env,solo)
}
document.addEventListener('keydown',e=>{
  if(e.repeat||loading||panel.open)return
  if(e.code==='Escape'&&!tyreMenu.hidden){e.preventDefault();closeTyreMenu();return}
  if(game?.running){
    if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault();pause()}
    if(e.code==='KeyC')camera()
  }
})
document.addEventListener('visibilitychange',()=>{if(document.hidden)game?.blur();else restoreAudio()})
window.addEventListener('blur',()=>game?.blur())
window.addEventListener('pagehide',()=>{if(multi.connected)multi.leave()})
