import {createIcons, Volume2, VolumeX, Gamepad2, Maximize, Minimize, Settings, Trophy, ChevronsRight, X, Camera, Pause, Play, RotateCcw, ChevronLeft, ChevronRight} from 'lucide'
import {unlock,audible,quiet} from './engine.js'
import {tyres} from './tyres.js'

const $ = s=>document.querySelector(s)
const icons = ()=>createIcons({attrs:{'aria-hidden':'true'},icons:{Volume2,VolumeX,Gamepad2,Maximize,Minimize,Settings,Trophy,ChevronsRight,X,Camera,Pause,Play,RotateCcw,ChevronLeft,ChevronRight}})
icons()

const options={sound:true,precision:true,steerAssist:'light',autoBrake:true,line:true,haptic:true,meter:false,mini:true,camera:'chase',quality:'auto',version:4}
let best=0,game,loading=true,timer,servicing=false
try{
  const prefs=JSON.parse(localStorage.getItem('triple-settings')||'{}')
  Object.assign(options,prefs)
  if(!prefs.version)options.camera='chase'
  if(prefs.version!==4){
    delete options.assist
    Object.assign(options,{version:4,steerAssist:'light',autoBrake:true,line:true})
    localStorage.setItem('triple-settings',JSON.stringify(options))
  }
  best=Number(localStorage.getItem('spa-best'))
}catch{}
const save=()=>{try{localStorage.setItem('triple-settings',JSON.stringify(options))}catch{}}
const panel=$('#panel'),menu=$('#menu'),race=$('#race')
const pad=(n,k=2)=>String(n).padStart(k,'0')
function format(time){
  const ms=Math.round(time*1000)
  return `${pad(Math.floor(ms/60000))}:${pad(Math.floor(ms/1000)%60)}.${pad(ms%1000,3)}`
}
if(best)$('#best').textContent=format(best)
function lap(time){
  const record=!best||time<best
  if(record){best=time;$('#best').textContent=format(time);try{localStorage.setItem('spa-best',String(time))}catch{}}
  const notice=$('#notice');notice.hidden=false
  notice.textContent=`${record?'개인 최고 기록':'랩 기록'}  ${format(time)}`
  clearTimeout(timer);timer=setTimeout(()=>notice.hidden=true,4300)
}
function updateIcon(el,icon,label){
  el.setAttribute('aria-label',label);el.title=label;el.innerHTML=`<i data-lucide="${icon}"></i>`;icons()
}
function soundIcon(){
  const on=options.sound
  for(const el of [$('#sound'),$('#raceSound')])updateIcon(el,on?'volume-2':'volume-x',on?'소리 끄기':'소리 켜기')
}
soundIcon()
$('#sound').onclick=$('#raceSound').onclick=()=>{
  options.sound=!options.sound;save()
  if(options.sound)unlock().then(soundIcon);else quiet()
  soundIcon()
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
function show(title,body,kind='info'){
  panel.dataset.kind=kind
  panel.innerHTML=`<div class="dialogTitle"><h2 id="panelTitle">${title}</h2><button id="close" aria-label="닫기"><i data-lucide="x"></i></button></div>${body}`
  panel.setAttribute('aria-labelledby','panelTitle');icons()
  if(!panel.open)panel.showModal()
  else $('#close').focus({preventScroll:true})
  panel.scrollTop=0
  $('#close').onclick=back
}
function back(){
  if(race.hidden)panel.close()
  else if(panel.dataset.kind==='pause')resume()
  else pause()
}
panel.oncancel=e=>{e.preventDefault();back()}
panel.onclick=e=>{if(e.target!==panel)return;const b=panel.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)back()}
function help(){
  show('조작법',`<div class="guide">
   <div><b>가속 · 제동</b><span>↑ ↓ &nbsp; / &nbsp; W S</span></div><div><b>좌우 조향</b><span>← → &nbsp; / &nbsp; A D</span></div>
   <div><b>후진</b><span>정차 후 ↓ 또는 S 길게</span></div>
   <div><b>시점 변경</b><span>C</span></div><div><b>DRS 열기 · 닫기</b><span>E &nbsp; / &nbsp; RB</span></div><div><b>일시 정지</b><span>Esc &nbsp; / &nbsp; P</span></div></div>
   <p>미디엄 타이어를 장착한 상태에서 가속하면 출발해요. 타이어를 바꾸려면 피트스톱을 요청하세요.</p>
   <p>노면의 화살표를 따라 달려 보세요. 초록색은 가속, 노란색은 감속 준비, 빨간색은 제동 구간이에요. 급한 코너에서는 미리 속도를 줄이고 핸들을 돌리세요.</p>
   <p>정차한 뒤 제동을 0.45초 더 누르면 후진 기어(R)가 들어가요. 다시 전진하려면 가속을 누르세요. 피트레인과 합류 구간에서는 후진할 수 없어요.</p>
   <p>맑은 날은 소프트가 접지력이 가장 높고 하드가 오래가요. 인터미디어트와 웨트는 마른 노면에서 더 느려요.</p>
   <p>피트 요청 버튼이나 B 키, 게임패드 LB를 누르세요. 마지막 시케인부터 가속을 유지하면 차가 피트로 들어가 자동으로 정차해요. 화면이나 숫자 1~5로 새 타이어를 고르고 다시 가속하세요. 정차 시간도 랩 기록에 포함돼요.</p>
   <p>피트에서는 시속 100km로 제한돼요. 제한 표시가 사라지면 주행선에 맞춰 합류하세요. 4번과 19번 코너를 지난 직선에서 가속하면서 DRS를 켤 수 있어요. 제동하거나 가속을 놓으면 닫혀요.</p>
   <p>터치 화면은 왼쪽 화살표로 조향하고 오른쪽 페달로 가속·제동해요. 가로 화면에서 더 넓게 볼 수 있어요.</p>
   <p>게임패드는 왼쪽 스틱으로 조향하고 RT로 가속, LT로 제동해요. Y는 시점 변경, 메뉴 버튼은 일시 정지예요.</p>
   <p>계측선을 통과하면 측정을 시작해요. 한 바퀴를 마칠 때마다 이 브라우저에 최고 기록을 저장해요.</p>`)
}
function settings(){
  const toggle=(key,label)=>`<div><span id="label-${key}">${label}</span><button role="switch" aria-labelledby="label-${key}" data-toggle="${key}" aria-checked="${options[key]}"></button></div>`
  show('설정',`<div class="prefs">
    <div><label for="quality">그래픽 품질</label><select id="quality"><option value="auto">자동</option><option value="high">고화질</option><option value="low">성능 우선</option></select></div>
    <div><label for="perspective">주행 시점</label><select id="perspective"><option value="cockpit">콕핏</option><option value="chase">후방 추적</option></select></div>
    <div><label for="assist">코너 조향 보조</label><select name="assist" id="assist"><option value="off">끄기</option><option value="light">약하게</option><option value="full">강하게</option></select></div>
    ${toggle('autoBrake','코너 감속 보조')}${toggle('line','추천 주행선')}${toggle('precision','미세 조향')}${toggle('sound','주행음')}${toggle('haptic','햅틱 진동')}${toggle('mini','미니맵')}${toggle('meter','프레임 수 표시')}
    </div><p>조향 보조를 강하게 켜면 코너에서 주행선을 더 가깝게 따라가요. 직접 핸들을 돌리면 내 조작이 우선해요. 미세 조향은 짧게 눌렀을 때 감도를 낮춰 줘요.</p><p>진동을 지원하는 기기에서는 변속, 급제동, 연석과 노면에 따라 진동이 달라져요.</p>`)
  for(const [key,id] of [['quality','#quality'],['camera','#perspective'],['steerAssist','#assist']]){
    $(id).value=options[key];$(id).onchange=e=>{options[key]=e.target.value;save()}
  }
  for(const b of panel.querySelectorAll('[data-toggle]'))b.onclick=()=>{
    const key=b.dataset.toggle;options[key]=!options[key];b.setAttribute('aria-checked',String(options[key]));save();if(key==='sound'&&options.sound)unlock();soundIcon()
  }
}
$('#help').onclick=help;$('#settings').onclick=settings
function camera(){options.camera=options.camera==='cockpit'?'chase':'cockpit';save()}
function pause(){
  if(loading||race.hidden)return
  game.stop()
  show('일시 정지',`<div class="pauseList"><button id="continue"><i data-lucide="play"></i>계속 주행</button><button id="restart"><i data-lucide="rotate-ccw"></i>다시 시작</button><button id="prefs"><i data-lucide="settings"></i>설정</button><button id="guide"><i data-lucide="gamepad-2"></i>조작법</button></div><div class="best"><i data-lucide="trophy"></i>개인 최고 기록<strong>${best?format(best):'--:--.---'}</strong></div>`,'pause')
  $('#continue').onclick=resume;$('#prefs').onclick=settings;$('#guide').onclick=help
  $('#restart').onclick=()=>{panel.close();start()}
}
function resume(){panel.close();if(options.sound)unlock().then(soundIcon);game.start(false)}
function recover(){if(game?.running&&options.sound&&!audible())unlock().then(soundIcon)}
for(const e of ['pointerdown','keydown','touchend'])document.addEventListener(e,recover,{passive:true})
window.addEventListener('gamepadconnected',recover)
document.addEventListener('motorstate',soundIcon)
$('#camera').onclick=camera;$('#pause').onclick=pause
const view={root:race,canvas:$('#world'),speed:$('#velocity .speed'),gear:$('#velocity .gear'),timer:$('#time'),lap:$('#lap'),hint:$('#hint'),fps:$('#fps'),route:$('#route'),line:$('#line'),dot:$('#position')}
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
  game.stop();race.hidden=true;menu.hidden=false;menu.scrollTop=0
  const list=$('#compoundList')
  const base=import.meta.env.BASE_URL
  list.innerHTML=tyres.map((t,i)=>`<button class="compound" style="--paint:${t.color}" aria-label="${t.name} 타이어로 교체" data-wheel="${i}"><img src="${base}compound${i}.webp" alt="" width="394" height="356"><span><b>${t.code}</b>${t.name}</span></button>`).join('')
  for(const el of list.children)el.onclick=()=>{if(servicing)start(tyres[el.dataset.wheel])}
  $('#garage').append(view.canvas)
  view.canvas.setAttribute('aria-label','타이어 교체 구역에 정차한 차량')
  game.garage();soundIcon();pitControls()
}
async function prepare(){
  $('#retry').hidden=true;$('#prepare').textContent='서킷 준비 중…'
  try{
    const {createGame}=await import('./game.js')
    game=await createGame(view,options,{camera,pause,lap,format,service:openGarage})
    start();loading=false;$('#loading').hidden=true
  }catch(error){
    console.error(error)
    $('#prepare').textContent=/WebGL/i.test(error.message)?'3D 그래픽을 지원하는 브라우저에서 열어 주세요.':'서킷을 열 수 없어요. 연결을 확인하고 다시 시도해 주세요.'
    $('#retry').hidden=false
  }
}
$('#retry').onclick=prepare
prepare()
function start(tyre){
  $('#notice').hidden=true
  race.prepend(view.canvas);view.canvas.setAttribute('aria-label','스파 서킷 주행')
  menu.hidden=true;race.hidden=false
  game.start(!servicing,tyre);servicing=false;soundIcon()
  $('#compoundList').replaceChildren()
}
document.addEventListener('keydown',e=>{
  if(e.repeat||loading||panel.open)return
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
