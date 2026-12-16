import {cityRoute,spaRoute,monaco,circuit,courseName} from './circuit.js'
import {createIcons, Gamepad2, Maximize, Minimize, Settings, Trophy, X, Camera, Pause, Play, RotateCcw, ChevronLeft, ChevronRight, Users, Copy, Check, ArrowLeft, LogOut, Crown, Wifi, LoaderCircle, UserPlus, DoorOpen, Plus, Smartphone} from 'lucide'
import {unlock,audible} from './engine.js'
import {tyres} from './tyres.js'
import {createMultiplayer,normalizeCode,CODE_LENGTH} from './multiplayer.js'

const $=s=>document.querySelector(s)
const iconSet={Gamepad2,Maximize,Minimize,Settings,Trophy,X,Camera,Pause,Play,RotateCcw,ChevronLeft,ChevronRight,Users,Copy,Check,ArrowLeft,LogOut,Crown,Wifi,LoaderCircle,UserPlus,DoorOpen,Plus,Smartphone}
const icons=()=>createIcons({attrs:{'aria-hidden':'true'},icons:iconSet})
icons()
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))

const options={precision:true,line:true,haptic:true,meter:false,mini:true,camera:'cockpit',control:'buttons',quality:'auto',sensitivity:1,fixTime:false,fixWeather:false,version:7}
const CAMERAS=['cockpit','tcam','hood','chase'],CONTROLS=['buttons','wheel','tilt'],QUALITIES=['auto','high','low']
let best=0,game,loading=true,timer,servicing=false,joinDraft='',tiltError=false,tiltTimer=0
const save=()=>{try{localStorage.setItem('triple-settings',JSON.stringify(options))}catch{}}
try{
  const prefs=JSON.parse(localStorage.getItem('triple-settings')||'{}')
  for(const key of ['precision','line','haptic','meter','mini','fixTime','fixWeather'])if(key in prefs)options[key]=!!prefs[key]
  if(QUALITIES.includes(prefs.quality))options.quality=prefs.quality
  if(CAMERAS.includes(prefs.camera))options.camera=prefs.camera
  if(CONTROLS.includes(prefs.control))options.control=prefs.control
  if(Number.isFinite(prefs.sensitivity))options.sensitivity=clamp(prefs.sensitivity,.5,2)
  if(prefs.version!==options.version)save()
  best=Number(localStorage.getItem(`${circuit}-best`))
}catch{}
const panel=$('#panel'),menu=$('#menu'),race=$('#race')

race.setAttribute('aria-label',courseName+' 타임 트라이얼')
race.querySelector('h1').textContent='TRIPLE A '+courseName
if(monaco)$('.circuit').innerHTML='<span class="flag" style="background:linear-gradient(#e92342 50%,white 50%)" aria-label="모나코"></span>Monte Carlo'
function switchCourse(id){
  const url=new URL(location.href);url.searchParams.set('circuit',id);location.replace(url)
}
function outline(points){
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys)
  return `<svg aria-hidden="true" viewBox="${x-45} ${y-45} ${Math.max(...xs)-x+90} ${Math.max(...ys)-y+90}"><polygon points="${points.join(' ')}" stroke="currentColor" stroke-linejoin="round" fill="none" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>`
}
function maps(){
  const role=multi.getState().role
  show('맵 선택',`<div class="tracks">${[['spa','스파 프랑코르샹','7.004',spaRoute],['monaco','모나코','3.337',cityRoute]].map(([id,title,km,route])=>{
    let record=0;try{record=Number(localStorage.getItem(id+'-best'))}catch{}
    return `<button data-map="${id}" aria-pressed="${id===circuit}" ${role||id===circuit?'disabled':''}>${outline(route)}<b>${title}</b><span>${km} km</span><small>${record?format(record):'기록 없음'}</small></button>`
  }).join('')}</div><p class="mapnote">${role==='guest'?'방장이 정한 코스에서 달려요.':role?'방을 닫고 코스를 선택한 뒤 새 방을 만들어 주세요.':'다른 맵을 누르면 현재 랩이 끝나고 새 코스의 출발선에서 시작해요.'}</p>`,'maps')
  for(const button of panel.querySelectorAll('[data-map]'))button.onclick=()=>switchCourse(button.dataset.map)
}
/* HUD tyre switcher ---------------------------------------------------- */
const tyreBox=$('#tyreBox'),fitted=$('#fitted'),tyreMenu=$('#tyreMenu')
if(tyreMenu){
  tyreMenu.innerHTML=tyres.map((t,i)=>`<button type="button" class="tyreOpt" role="option" data-tyre="${i}" aria-label="${t.name} 타이어" aria-selected="${i===1}"><b style="--c:${t.color}">${t.code}</b></button>`).join('')
  const optionsList=[...tyreMenu.querySelectorAll('.tyreOpt')]
  for(const btn of optionsList)btn.onclick=e=>{
    e.stopPropagation()
    const i=Number(btn.dataset.tyre),t=tyres[i]
    if(game?.setTyre?.(i)){
      fitted.textContent=t.code;fitted.style.color=t.color
      fitted.title=`${t.name} 타이어 · 눌러서 바꾸기`;fitted.setAttribute('aria-label',`${t.name} 타이어, 눌러서 바꾸기`)
    }
    closeTyreMenu()
  }
  fitted.onclick=e=>{e.stopPropagation();if(tyreMenu.hidden)openTyreMenu();else closeTyreMenu()}
  document.addEventListener('pointerdown',e=>{if(!tyreMenu.hidden&&tyreBox&&!tyreBox.contains(e.target))closeTyreMenu()},true)
}
function closeTyreMenu(){
  if(!tyreMenu||tyreMenu.hidden)return
  tyreMenu.hidden=true;fitted.setAttribute('aria-expanded','false')
}
function openTyreMenu(){
  const code=(fitted.textContent||'').trim()
  for(const btn of tyreMenu.querySelectorAll('.tyreOpt')){
    const t=tyres[Number(btn.dataset.tyre)]
    btn.setAttribute('aria-selected',String(t.code===code))
  }
  tyreMenu.hidden=false;fitted.setAttribute('aria-expanded','true')
}
function syncTyreUI(t){
  if(!fitted||!t)return
  fitted.textContent=t.code;fitted.style.color=t.color
  fitted.title=`${t.name} 타이어 · 눌러서 바꾸기`;fitted.setAttribute('aria-label',`${t.name} 타이어, 눌러서 바꾸기`)
}

function applyControl(){
  race.dataset.control=options.control
  closeTyreMenu()
  if(options.control==='tilt'){
    let state=null
    try{state=game?.prepareTilt?.()}catch{state=null}
    tiltError=!state||state.state==='unsupported'
  }else tiltError=false
  syncTiltMonitor()
  return Promise.resolve(!tiltError)
}
function syncTiltMonitor(){
  clearInterval(tiltTimer);tiltTimer=0
  updateTiltWidgets()
  if(options.control==='tilt')tiltTimer=setInterval(updateTiltWidgets,120)
}
function updateTiltWidgets(){
  const st=game?.tiltState?.()||{state:options.control==='tilt'?'idle':'off',supported:true,active:false,ready:false,output:0,angle:0}
  const prompt=$('#tiltPrompt')
  if(prompt){
    const needs=['permission','denied','unsupported','unavailable'].includes(st.state)
    prompt.hidden=!(options.control==='tilt'&&!race.hidden&&needs)
    if(!prompt.hidden){
      const label=st.state==='permission'?'기울기 센서 허용':st.state==='denied'?'기울기 권한 다시 허용':st.state==='unsupported'?'센서 미지원 · 버튼식으로 전환':'기울기 센서 다시 찾기'
      const span=prompt.querySelector('span');if(span&&span.textContent!==label)span.textContent=label
    }
  }
  const box=$('#tiltBox');if(!box||box.hidden)return
  const warn=$('#tiltWarn'),allow=$('#tiltAllow'),stateEl=$('#tiltState'),angleEl=$('#tiltAngle')
  let msg='',tone=''
  if(st.state==='unsupported'){msg='이 기기나 브라우저는 기울기 센서를 지원하지 않아요. 다른 조이스틱을 골라 주세요.';tone='bad'}
  else if(st.state==='permission'){msg='기울기 센서를 쓰려면 권한을 허용해야 해요. 아래 센서 허용 버튼을 눌러 주세요.';tone='warn'}
  else if(st.state==='denied'){msg='기울기 권한이 거부됐어요. 브라우저 설정에서 허용한 뒤 다시 눌러 주세요.';tone='bad'}
  else if(st.state==='unavailable'){msg='기울기 센서 신호가 없어요. 기기를 살짝 움직여 보거나 실제 휴대폰·태블릿에서 열어 주세요.';tone='warn'}
  else if(st.state==='waiting'||st.state==='idle'){msg='기울기 센서를 준비하는 중이에요. 기기를 살짝 움직여 주세요.';tone='info'}
  if(warn){warn.hidden=!msg;if(warn.textContent!==msg)warn.textContent=msg;if(warn.dataset.tone!==tone)warn.dataset.tone=tone}
  if(allow){
    const show=['permission','denied','unavailable'].includes(st.state)
    if(allow.hidden===show)allow.hidden=!show
    const label=st.state==='permission'?'센서 허용':st.state==='denied'?'권한 다시 허용':'센서 다시 찾기'
    if(allow.textContent!==label)allow.textContent=label
  }
  if(stateEl){const label=st.ready&&st.state==='active'?'기울기 조종 준비됨':st.state==='active'?'중앙 자세를 잡는 중…':'기울기 센서';if(stateEl.textContent!==label)stateEl.textContent=label}
  if(angleEl){
    const deg=st.ready?st.angle:0
    const label=!st.ready?'—':Math.abs(deg)<.5?'중앙':`${deg>0?'오른쪽':'왼쪽'} ${Math.abs(deg).toFixed(1)}°`
    if(angleEl.textContent!==label)angleEl.textContent=label
  }
  box.style.setProperty('--tilt-shift',`${(clamp(st.output||0,-1,1)*46).toFixed(1)}%`)
  box.classList.toggle('is-ready',!!st.ready)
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
  el.setAttribute('aria-label',label);el.title=label;el.innerHTML=`<i data-lucide="${icon}"></i>`;icons()
}
const fullscreen=()=>{
  const full=document.fullscreenElement||document.webkitFullscreenElement
  for(const el of [$('#expand'),$('#raceExpand')])updateIcon(el,full?'minimize':'maximize',full?'전체 화면 종료':'전체 화면')
}
document.addEventListener('fullscreenchange',fullscreen)
document.addEventListener('webkitfullscreenchange',fullscreen)
$('#expand').onclick=$('#raceExpand').onclick=async()=>{
  const root=document.documentElement
  try{
    if(document.fullscreenElement||document.webkitFullscreenElement)await (document.exitFullscreen||document.webkitExitFullscreen).call(document)
    else await (root.requestFullscreen||root.webkitRequestFullscreen).call(root)
  }catch{
    if(game?.running)game.stop()
    show('전체 화면','<p>이 창에서는 전체 화면을 지원하지 않아요. 게임을 별도 브라우저 창에서 열어 주세요.</p>')
  }
  fullscreen()
}
const heading=title=>`<div class="dialogTitle"><h2 id="panelTitle">${title}</h2><button id="close" type="button" aria-label="닫기"><i data-lucide="x"></i></button></div>`
function show(title,body,kind='info'){
  panel.dataset.kind=kind
  panel.innerHTML=`${heading(title)}${body}`
  panel.setAttribute('aria-labelledby','panelTitle');icons()
  if(!panel.open)panel.showModal()
  else $('#close').focus({preventScroll:true})
  panel.scrollTop=0
  $('#close').onclick=back
}
function back(){
  const kind=panel.dataset.kind
  if(kind==='multi'){settings();return}
  if(race.hidden)panel.close()
  else if(kind==='pause')resume()
  else pause()
}
panel.oncancel=e=>{e.preventDefault();back()}
panel.onclick=e=>{if(e.target!==panel)return;const b=panel.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)back()}

/* Multiplayer ---------------------------------------------------------- */
const multi=createMultiplayer({
  onChange(state){
    if(game?.setGhosts)game.setGhosts(state.role?state.players:[],state.selfId)
    if(panel.open&&panel.dataset.kind==='multi')paintMulti(state)
    else{
      const summary=$('#multiSummary');if(summary)summary.textContent=multiSummary(state)
    }
  },
  onStart:env=>beginRaceFresh(env),
  onEnv:env=>{game?.syncConditions?.(env)},
  onState:(id,state)=>{game?.peerState?.(id,state)},
  onLeave(reason){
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
    body=`<div class="mpLoading"><i data-lucide="loader-circle" class="spin"></i><b>${status==='creating'?'방을 만드는 중…':'방에 참가하는 중…'}</b><span>${status==='creating'?'같은 Wi-Fi인지 확인하고 방 코드를 만들고 있어요.':'같은 Wi-Fi인지 확인하고 방을 찾고 있어요.'}</span><button type="button" class="ghostBtn" id="mpCancel">취소</button></div>`
  }else if(role&&(status==='hosting'||status==='joined')){
    body=`<div class="mpRoom">
      <div class="mpCodeCard">
        <span>${isHost?'이 방 코드를 같은 Wi-Fi 기기에 알려 주세요':'함께 달리는 방'}</span>
        <div class="mpCode" id="mpCode" aria-label="방 코드 ${code}">${code}</div>
        ${isHost?'<button type="button" class="copyBtn" id="mpCopy"><i data-lucide="copy"></i><span>코드 복사</span></button>':''}
      </div>
      <div class="mpPlayersHead"><span><i data-lucide="users"></i> 접속한 기기</span><b>${players.length} / ${state.max}명</b></div>
      <ul class="mpPlayers">${players.map(p=>`<li><span class="mpDot" style="--c:${p.color}"></span><b>${escapeHtml(p.name)}</b>${p.id===selfId?'<em>나</em>':''}${p.id==='host'?'<i data-lucide="crown"></i>':''}<span class="mpReady">연결됨</span></li>`).join('')}</ul>
      ${isHost
        ?`<div class="mpActions"><button type="button" class="primaryBtn" id="mpStart"><i data-lucide="play"></i>게임 시작</button><button type="button" class="ghostBtn" id="mpLeave">방 닫기</button></div>
          <p class="hint">${players.length>1?'친구가 접속했어요. 게임을 시작하면 모두 함께 출발해요.':'친구가 코드를 입력하면 여기에 표시돼요. 혼자서도 시작할 수 있어요.'} 다른 차는 반투명 고스트로 보이고 서로 부딪히지 않아요.</p>`
        :`<div class="mpWaiting"><i data-lucide="wifi"></i><span>방장이 게임을 시작하면 자동으로 함께 출발해요.</span></div>
          <div class="mpActions"><button type="button" class="ghostBtn" id="mpLeave"><i data-lucide="log-out"></i>방 나가기</button></div>
          <p class="hint">다른 차는 반투명 고스트로 보이고 서로 부딪히지 않아요.</p>`}
    </div>`
  }else{
    body=`<div class="mpLobby">
      <p class="mpLead">같은 Wi-Fi에 연결된 기기끼리 방 코드로 만나 함께 달려요. 다른 차는 <b>고스트</b>로 표시되어 서로 부딪히지 않아요.</p>
      ${error?`<div class="mpError" role="alert"><i data-lucide="wifi"></i><span>${escapeHtml(error)}</span></div>`:''}
      <div class="mpCards">
        <section>
          <div class="mpCardIcon"><i data-lucide="door-open"></i></div>
          <h3>방 만들기</h3><p>방장이 되어 6자리 코드를 만들고 친구를 기다려요.</p>
          <button type="button" class="primaryBtn" id="mpHost"><i data-lucide="plus"></i>방 만들기</button>
        </section>
        <section>
          <div class="mpCardIcon"><i data-lucide="user-plus"></i></div>
          <h3>코드로 참가</h3><p>방장에게 받은 6자리 코드를 입력해요.</p>
          <div class="mpJoin"><input id="mpCodeInput" type="text" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="6" placeholder="방 코드 6자리" aria-label="방 코드" value="${code||joinDraft}"><button type="button" class="primaryBtn" id="mpJoinBtn" ${(code||joinDraft).length===CODE_LENGTH?'':'disabled'}><i data-lucide="user-plus"></i>참가</button></div>
        </section>
      </div>
      <p class="hint">같은 Wi-Fi가 아니면 참가할 수 없어요. 인터넷 연결이 필요하고, 게임 데이터는 기기끼리 직접 오가요.</p>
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
    btn.innerHTML='<i data-lucide="check"></i><span>복사됨</span>';icons()
    setTimeout(()=>{const b=$('#mpCopy');if(b){b.innerHTML='<i data-lucide="copy"></i><span>코드 복사</span>';icons()}},1800)
  }else{const label=btn.querySelector('span');if(label)label.textContent='길게 눌러 복사하세요'}
}
function wireMulti(state){
  $('#close').onclick=back
  const cancel=$('#mpCancel');if(cancel)cancel.onclick=()=>multi.leave()
  const leave=$('#mpLeave');if(leave)leave.onclick=()=>{joinDraft='';multi.leave()}
  const hostBtn=$('#mpHost');if(hostBtn)hostBtn.onclick=()=>{multi.clearError();multi.host()}
  const copy=$('#mpCopy');if(copy)copy.onclick=()=>copyCode(state.code,copy)
  const start=$('#mpStart');if(start)start.onclick=()=>{
    if(!multi.connected||!game)return
    const env={...game.conditionsState(),circuit};multi.startRace(env);beginRaceFresh(env)
  }
  if(!state.role){
    const input=$('#mpCodeInput'),join=$('#mpJoinBtn')
    const sync=()=>{input.value=normalizeCode(input.value);joinDraft=input.value;join.disabled=input.value.length!==CODE_LENGTH}
    input.oninput=sync
    const submit=()=>{const value=normalizeCode(input.value);if(value.length!==CODE_LENGTH)return;joinDraft=value;multi.clearError();multi.join(value)}
    join.onclick=submit
    input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();submit()}}
  }
}
function paintMulti(state=multi.getState()){
  panel.dataset.kind='multi'
  panel.innerHTML=multiMarkup(state)
  panel.setAttribute('aria-labelledby','panelTitle');icons()
  if(!panel.open)panel.showModal()
  panel.scrollTop=0
  wireMulti(state)
}
function beginRaceFresh(env){
  if(multi.role==='guest'&&['spa','monaco'].includes(env?.circuit)&&env.circuit!==circuit){
    try{sessionStorage.setItem('rejoin',multi.getState().code)}catch{}
    switchCourse(env.circuit);return
  }
  closeTyreMenu()
  if(panel.open)panel.close()
  $('#notice').hidden=true
  if(game.running)game.stop()
  race.prepend(view.canvas);view.canvas.setAttribute('aria-label',`${courseName} 서킷 주행`)
  menu.hidden=true;race.hidden=false;servicing=false
  $('#compoundList').replaceChildren()
  game.start(true,undefined,env)
}

/* Help & settings ------------------------------------------------------ */
function help(){
  show('조작법',`<div class="guide">
   <div><b>가속 · 제동</b><span>↑ ↓ &nbsp; / &nbsp; W S</span></div><div><b>좌우 조향</b><span>← → &nbsp; / &nbsp; A D</span></div>
   <div><b>후진</b><span>정차 후 ↓ 또는 S 길게</span></div>
   <div><b>시점 변경</b><span>C</span></div><div><b>DRS 열기 · 닫기</b><span>E &nbsp; / &nbsp; RB</span></div><div><b>일시 정지</b><span>Esc &nbsp; / &nbsp; P</span></div></div>
   <p>미디엄 타이어를 장착한 상태에서 가속하면 출발해요. 코너에 빠르게 접근하면 차가 조금 미리 감속해요. 방향은 직접 조작하고, 필요하면 브레이크를 더 밟으세요.</p>
   <p>노면 화살표는 안내용이며 설정에서 끄거나 켤 수 있어요. 초록색은 가속, 노란색은 감속 준비, 빨간색은 제동 구간이에요.</p>
   <p>출발 신호등은 빨간불이 차례로 들어온 뒤 초록불로 바뀌고, 초록불이 켜진 지 5초 뒤에 꺼져요.</p>
   <p>정차한 뒤 제동을 0.45초 더 누르면 후진 기어(R)가 들어가요. 다시 전진하려면 가속을 누르세요.</p>
   <p>맑은 날은 소프트가 접지력이 가장 높고 하드가 오래가요. 인터미디어트와 웨트는 마른 노면에서 더 느려요.</p>
   <p>하루는 20분이에요. 날씨는 3~5분마다 맑음, 흐림, 비, 강한 비 중에서 바뀌어요. 오른쪽 위 시각이나 날씨를 누르면 바로 다른 시각이나 날씨로 바뀌고, 바뀐 뒤에도 시간은 계속 흘러요. 설정에서 시간과 날씨를 고정하면 낮 12시의 맑은 햇살이 되고, 고정을 끄면 그때부터 원래 흐름이 이어져요.</p>
   <p>타이어를 교체하려면 마지막 시케인에서 오른쪽 노란 선을 따라 피트레인으로 직접 들어가세요. 오른쪽 노란 팀 박스 안에 정차하면 타이어를 고를 수 있어요. 화면이나 숫자 1~5로 고르고 다시 가속하세요. 정차 시간도 랩 기록에 포함돼요.</p>
   <p>피트에서는 시속 100km로 제한돼요. 제한 표시가 사라지면 주행선에 맞춰 합류하세요. 4번과 19번 코너를 지난 직선에서 가속하면서 DRS를 켤 수 있어요. 제동하거나 가속을 놓으면 닫혀요.</p>
   <p>C를 누르면 시점이 콕핏, T캠, 프론트 노즈, 후방 추적으로 차례로 바뀌어요. 설정에서도 고를 수 있어요.</p>
   <p>터치 화면은 설정에서 조종 방식을 버튼식, 핸들, 기울기 중에서 고를 수 있어요. 핸들은 오른쪽에 크게 표시되고 왼쪽 페달로 가속·제동해요. 핸들은 가운데에서 조금 움직여도 부드럽게 반응하고, 끝까지 밀면 최대한 꺾여요. 설정의 컨트롤러 민감도는 버튼, 핸들, 기울기, 게임패드 조향에 함께 적용돼요. 기울기는 처음 잠깐의 중앙 자세를 기준으로 태블릿의 좌우 기울기에 맞춰 방향을 잡아요. 아이폰·아이패드는 설정이나 주행 화면의 센서 허용 버튼을 한 번 눌러 권한을 허용해 주세요. 자세가 바뀌면 중앙 보정을 다시 누르세요.</p>
   <p>주행 중 위쪽의 타이어 표시를 누르면 오른쪽에 타이어 표시만 나와요. 원하는 표시를 누르면 바로 바뀌어요.</p>
       <p>비가 오면 노면이 젖어 하늘과 조명이 반사되고 물보라와 파문이 생겨요. 밤이나 비가 오면 서킷의 조명등과 차량 뒤의 빨간 불빛이 켜지고, 뒤 불빛은 밝은 번짐과 함께 크게 보여요. 차량 앞쪽에는 전조등이 없어요. 급하게 브레이크를 밟으면 바퀴에서 연기가 나요.</p>
   <p>게임패드는 왼쪽 스틱으로 조향하고 RT로 가속, LT로 제동해요. Y는 시점 변경, 메뉴 버튼은 일시 정지예요.</p>
   <p>설정의 멀티플레이에서 방을 만들면 6자리 코드가 나와요. 같은 Wi-Fi 기기가 그 코드를 입력하면 함께 달릴 수 있어요. 다른 차는 반투명 고스트로 보이고 내 차와 부딪히지 않아요.</p>
   <p>계측선을 통과하면 측정을 시작해요. 한 바퀴를 마칠 때마다 이 브라우저에 최고 기록을 저장해요.</p>`)
}
function settings(){
  const st=multi.getState(),guestEnv=st.role==='guest'&&st.env?st.env:null,envLocked=!!guestEnv
  const fixTime=guestEnv?!!guestEnv.fixedTime:!!options.fixTime,fixWeather=guestEnv?!!guestEnv.fixedWeather:!!options.fixWeather
  const flip=(key,label,checked,disabled=false)=>`<button type="button" class="prefRow prefToggle" role="switch" data-toggle="${key}" aria-checked="${checked}" ${disabled?'disabled':''}><span>${label}</span><span class="switch" aria-hidden="true"></span></button>`
  show('설정',`<div class="prefs">
    <button id="pickMap" class="prefRow prefGroup">맵 선택 <strong>${courseName}　›</strong></button>
    <section class="prefGroup">
      <h3>조작</h3>
      <div class="prefRow prefSelect"><label for="control">조이스틱</label><select id="control"><option value="buttons">버튼식</option><option value="wheel">핸들</option><option value="tilt">기울기</option></select></div>
      <div class="tiltBox" id="tiltBox" ${options.control==='tilt'?'':'hidden'}>
        <div class="tiltTop"><span class="tiltMeter" aria-hidden="true"><i></i></span><div class="tiltRead"><b id="tiltState">기울기 센서</b><small id="tiltAngle">—</small></div></div>
        <p id="tiltWarn" class="warn" role="status" hidden></p>
        <div class="tiltActions"><button type="button" class="tiltBtn primary" id="tiltAllow" hidden>센서 허용</button><button type="button" class="tiltBtn" id="tiltZero">현재 자세를 중앙으로</button></div>
      </div>
      <div class="rangeRow">
        <div class="rangeHead"><label for="sensitivity">컨트롤러 민감도</label><output id="sensitivityValue" for="sensitivity">${options.sensitivity.toFixed(2)}×</output></div>
        <input type="range" id="sensitivity" min="0.5" max="2" step="0.05" value="${options.sensitivity}">
        <div class="rangeScale" aria-hidden="true"><span>둔감</span><span>표준</span><span>민감</span></div>
      </div>
      <p class="hint" id="sensHint">버튼, 핸들, 기울기, 게임패드 조향에 함께 적용돼요.</p>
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
      <div class="prefRow prefSelect"><label for="quality">그래픽 품질</label><select id="quality"><option value="auto">자동</option><option value="high">고화질</option><option value="low">성능 우선</option></select></div>
      <div class="prefRow prefSelect"><label for="perspective">주행 시점</label><select id="perspective"><option value="cockpit">콕핏</option><option value="tcam">T캠</option><option value="hood">프론트 노즈</option><option value="chase">후방 추적</option></select></div>
      ${flip('mini','미니맵',options.mini)}
      ${flip('meter','프레임 수 표시',options.meter)}
      <p class="hint">자동 품질은 프레임이 떨어지면 해상도를 스스로 조절해요.</p>
    </section>
    <section class="prefGroup">
      <h3>멀티플레이</h3>
      <button type="button" class="wideBtn" id="openMulti"><i data-lucide="users"></i><span id="multiSummary">${multiSummary(st)}</span><i data-lucide="chevron-right"></i></button>
      <p class="hint">같은 Wi-Fi 기기끼리 방 코드로 만나요. 다른 차는 고스트로 달리고 서로 부딪히지 않아요.</p>
    </section>
  </div>`,'settings')
  $('#pickMap').onclick=maps
  for(const [key,id] of [['quality','#quality'],['camera','#perspective'],['control','#control']]){
    const el=$(id);el.value=options[key]
    el.onchange=e=>{
      options[key]=e.target.value;save()
      if(key==='quality')game?.refreshOptions?.()
      if(key==='control'){
        const box=$('#tiltBox');if(box)box.hidden=options.control!=='tilt'
        applyControl();updateTiltWidgets()
      }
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
  const sens=$('#sensitivity'),sensValue=$('#sensitivityValue')
  sens.oninput=()=>{
    options.sensitivity=clamp(Number(sens.value)||1,.5,2)
    sensValue.textContent=`${options.sensitivity.toFixed(2)}×`;save()
  }
  for(const b of panel.querySelectorAll('[data-toggle]'))b.onclick=()=>{
    if(b.disabled)return
    const key=b.dataset.toggle
    if(key==='fixTime'||key==='fixWeather'){
      if(envLocked)return
      options[key]=!options[key];b.setAttribute('aria-checked',String(options[key]));save()
      const state=game?.setFixedConditions?.()
      if(state&&multi.role==='host')multi.broadcastEnv(state)
    }else{
      options[key]=!options[key];b.setAttribute('aria-checked',String(options[key]));save()
    }
  }
  const tiltAllow=$('#tiltAllow');if(tiltAllow)tiltAllow.onclick=async()=>{try{await game?.enableTilt?.()}catch{}updateTiltWidgets()}
  const tiltZero=$('#tiltZero');if(tiltZero)tiltZero.onclick=()=>{game?.recenterTilt?.();updateTiltWidgets()}
  updateTiltWidgets()
  $('#openMulti').onclick=openMulti
}
$('#help').onclick=help;$('#settings').onclick=settings
const tiltPrompt=$('#tiltPrompt');if(tiltPrompt)tiltPrompt.onclick=async()=>{
  if(game?.tiltState().state==='unsupported'){options.control='buttons';save();applyControl();return}
  try{await game?.enableTilt?.()}catch{}updateTiltWidgets()}
function camera(){options.camera=CAMERAS[(CAMERAS.indexOf(options.camera)+1)%CAMERAS.length];save()}
function pause(){
  if(loading||race.hidden)return
  closeTyreMenu()
  game.stop()
  show('일시 정지',`<div class="paddock">
    <button id="prefs"><i data-lucide="settings"></i>설정</button>
    <button id="pickMap">${outline(monaco?cityRoute:spaRoute)}<span>맵 선택<small>${courseName}</small></span></button>
    <section><i data-lucide="trophy"></i><b>랭킹보드</b><small>준비 중</small><div>개인 최고 기록<strong>${best?format(best):'--:--.---'}</strong></div></section>
  </div><div class="pitActions"><button id="continue"><i data-lucide="play"></i>계속 주행</button><button id="restart"><i data-lucide="rotate-ccw"></i>다시 시작</button><button id="guide">조작법</button></div>`,'pause')
  $('#pickMap').onclick=maps
  $('#continue').onclick=resume;$('#prefs').onclick=settings;$('#guide').onclick=help
  $('#restart').onclick=()=>{
    panel.close()
    if(multi.connected&&multi.role==='host'){const env={...game.conditionsState(),circuit};multi.startRace(env);beginRaceFresh(env)}
    else start()
  }
}
function resume(){panel.close();unlock();game.start(false)}
function recover(){if(game?.running&&!audible())unlock()}
for(const e of ['pointerdown','keydown','touchend'])document.addEventListener(e,recover,{passive:true})
window.addEventListener('gamepadconnected',recover)
$('#camera').onclick=camera;$('#pause').onclick=pause
const view={root:race,canvas:$('#world'),speed:$('#velocity .speed'),gear:$('#velocity .gear'),timer:$('#time'),lap:$('#lap'),fps:$('#fps'),route:$('#route'),line:$('#line'),dot:$('#position')}
function moveChoice(direction){
  const buttons=Array.from($('#compoundList').children),current=buttons.indexOf(document.activeElement)
  buttons[current<0?1:(current+direction+buttons.length)%buttons.length]?.focus()
}
function pitControls(){
  let previous
  function read(){
    if(!servicing)return
    let pad
    try{pad=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.connected)}catch{return}
    if(pad&&!panel.open){
      const left=pad.buttons[14]?.pressed||pad.axes[0]<-.55,right=pad.buttons[15]?.pressed||pad.axes[0]>.55
      const confirm=pad.buttons[0]?.pressed
      if(!previous)moveChoice(0)
      else if(left&&!previous.left)moveChoice(-1)
      else if(right&&!previous.right)moveChoice(1)
      else if(confirm&&!previous.confirm&&document.activeElement.matches('.compound'))document.activeElement.click()
      previous={left,right,confirm}
    }else previous=null
    requestAnimationFrame(read)
  }
  requestAnimationFrame(read)
}
function openGarage(){
  servicing=true
  closeTyreMenu()
  game.stop();race.hidden=true;menu.hidden=false;menu.scrollTop=0
  const list=$('#compoundList')
  const base=import.meta.env.BASE_URL
  list.innerHTML=tyres.map((t,i)=>`<button class="compound" style="--paint:${t.color}" aria-label="${t.name} 타이어로 교체" data-wheel="${i}"><img src="${base}compound${i}.webp" alt="" width="394" height="356"><span><b>${t.code}</b>${t.name}</span></button>`).join('')
  for(const el of list.children)el.onclick=()=>{if(servicing)start(tyres[el.dataset.wheel])}
  $('#garage').append(view.canvas)
  view.canvas.setAttribute('aria-label','타이어 교체 구역에 정차한 차량')
  game.garage();pitControls()
}
async function prepare(){
  $('#retry').hidden=true;$('#prepare').textContent='서킷 준비 중…'
  try{
    const {createGame}=await import('./game.js')
    game=await createGame(view,options,{camera,pause,lap,format,service:openGarage,sendState:state=>multi.sendState(state),sendEnv:env=>multi.broadcastEnv({...env,circuit})})
    applyControl()
    const st=multi.getState();if(st.role)game.setGhosts(st.players,st.selfId)
    start();loading=false;$('#loading').hidden=true
    try{
      localStorage.setItem('triple-track',circuit)
      const url=new URL(location.href);url.searchParams.delete('circuit');history.replaceState(null,'',url)
      const rejoin=sessionStorage.getItem('rejoin');sessionStorage.removeItem('rejoin')
      if(rejoin){game.stop();paintMulti();multi.join(rejoin)}
    }catch{}
  }catch(error){
    console.error(error)
    $('#otherMap').hidden=false;$('#otherMap').textContent=monaco?'스파로 돌아가기':'모나코 열기'
    $('#otherMap').onclick=()=>switchCourse(monaco?'spa':'monaco')
    $('#prepare').textContent=/WebGL/i.test(error.message)?'3D 그래픽을 지원하는 브라우저에서 열어 주세요.':'서킷을 열 수 없어요. 연결을 확인하고 다시 시도해 주세요.'
    $('#retry').hidden=false
  }
}
$('#retry').onclick=prepare
prepare()
function start(tyre){
  closeTyreMenu()
  $('#notice').hidden=true
  race.prepend(view.canvas);view.canvas.setAttribute('aria-label',`${courseName} 서킷 주행`)
  menu.hidden=true;race.hidden=false
  const fresh=!servicing
  let env
  if(fresh&&multi.connected&&multi.role==='host'){env={...game.conditionsState(),circuit};multi.startRace(env)}
  game.start(fresh,tyre,env);servicing=false
  if(fresh)syncTyreUI(tyres[1])
  updateTiltWidgets()
  $('#compoundList').replaceChildren()
}
document.addEventListener('keydown',e=>{
  if(e.repeat||loading||panel.open)return
  if(e.code==='Escape'&&!tyreMenu.hidden){e.preventDefault();closeTyreMenu();return}
  if(game?.running){
    if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault();pause()}
    if(e.code==='KeyC')camera()
  }else if(servicing){
    if(/^Digit[1-5]$/.test(e.code))document.querySelectorAll('.compound')[Number(e.key)-1]?.click()
    if(e.code==='ArrowLeft'||e.code==='ArrowRight'){e.preventDefault();moveChoice(e.code==='ArrowLeft'?-1:1)}
  }
})
document.addEventListener('visibilitychange',()=>{if(document.hidden)game?.blur()})
window.addEventListener('blur',()=>game?.blur())
