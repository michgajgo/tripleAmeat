import {createIcons, Volume2, VolumeX, Gamepad2, Maximize, Minimize, Settings, Timer, Sun, Trophy, FlagTriangleRight, ChevronsRight, X, Camera, Pause, Play, RotateCcw, House, ChevronLeft, ChevronRight} from 'lucide'
import points from './spa.json'
import {unlock,audible,quiet} from './engine.js'
import {tyres} from './tyres.js'

const $ = s=>document.querySelector(s)
const icons = ()=>createIcons({attrs:{'aria-hidden':'true'},icons:{Volume2,VolumeX,Gamepad2,Maximize,Minimize,Settings,Timer,Sun,Trophy,FlagTriangleRight,ChevronsRight,X,Camera,Pause,Play,RotateCcw,House,ChevronLeft,ChevronRight}})
const project = ([x,z])=>[(z*.89+x*.456+260)/10,(-x*.89+z*.456+294)/10]
const path=points.map(project).map(p=>p.join(',')).join(' ')
const map = `<svg viewBox="-4 0 242 146" aria-label="스파 서킷 경로"><polyline points="${path} 26,29.4" fill="none" stroke="white" stroke-width="4.5" stroke-linejoin="round"/><circle class="dot" cx="26" cy="29.4" r="7" fill="#ff2337" stroke="white" stroke-width="2.3"/></svg>`
$('#mini').innerHTML=map
let compound=0
const assetBase=import.meta.env.BASE_URL
$('#compoundList').innerHTML=tyres.map((t,i)=>`<button class="compound" style="--paint:${t.color}" aria-label="${t.name} 타이어로 출발" data-wheel="${i}"><img src="${assetBase}compound${i}.webp" alt="" width="394" height="356"><span><b>${t.code}</b>${t.name}</span></button>`).join('')
for(const el of document.querySelectorAll('.compound')){
  const n=Number(el.dataset.wheel)
  el.onfocus=el.onpointerenter=()=>game?.previewTyre(tyres[n])
  el.onclick=()=>{compound=n;start()}
}
$('#compoundList').onpointerleave=()=>game?.previewTyre(tyres[compound])
icons()

const options={sound:true,assist:true,autoBrake:true,haptic:true,meter:false,mini:false,camera:'chase',quality:'auto'}
let best=0,game,loading=false,timer,preparation,servicing=false
try{
  const prefs=JSON.parse(localStorage.getItem('triple-settings')||'{}')
  Object.assign(options,prefs)
  if(!prefs.version){options.camera='chase';options.version=2}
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
  const on=options.sound&&(race.hidden||audible())
  for(const el of [$('#sound'),$('#raceSound')])updateIcon(el,on?'volume-2':'volume-x',on?'소리 끄기':'소리 켜기')
}
soundIcon()
$('#sound').onclick=$('#raceSound').onclick=()=>{
  options.sound=!options.sound||(!race.hidden&&!audible());save()
  if(options.sound)unlock().then(soundIcon);else quiet()
  soundIcon()
}
const fullscreen=()=>{
  const full=document.fullscreenElement||document.webkitFullscreenElement
  updateIcon($('#expand'),full?'minimize':'maximize',full?'전체 화면 종료':'전체 화면')
}
document.addEventListener('fullscreenchange',fullscreen)
document.addEventListener('webkitfullscreenchange',fullscreen)
$('#expand').onclick=async()=>{
  const root=document.documentElement
  try{
    if(document.fullscreenElement||document.webkitFullscreenElement)await (document.exitFullscreen||document.webkitExitFullscreen).call(document)
    else await (root.requestFullscreen||root.webkitRequestFullscreen).call(root)
  }catch{
    show('전체 화면','<p>이 창에서는 전체 화면을 지원하지 않아요. 게임을 별도 브라우저 창에서 열어 주세요.</p>')
  }
  fullscreen()
}
function show(title,body,kind='info'){
  panel.dataset.kind=kind
  panel.innerHTML=`<div class="dialogTitle"><h2 id="panelTitle">${title}</h2><button id="close" aria-label="닫기"><i data-lucide="x"></i></button></div>${body}`
  panel.setAttribute('aria-labelledby','panelTitle');icons()
  if(!panel.open)panel.showModal()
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
   <div><b>시점 변경</b><span>C</span></div><div><b>DRS 열기 · 닫기</b><span>E &nbsp; / &nbsp; RB</span></div><div><b>일시 정지</b><span>Esc &nbsp; / &nbsp; P</span></div></div>
   <p>타이어를 고르고 가속하면 피트박스에서 나와요. 맑은 날은 소프트가 접지력이 가장 높고 하드가 오래가요. 인터미디어트와 웨트는 마른 노면에서 더 느려요.</p>
   <p>피트 요청 버튼이나 B 키, 게임패드 LB를 누르세요. 마지막 시케인부터 가속을 유지하면 차가 피트로 들어가 자동으로 정차해요. 새 타이어를 고르고 다시 가속하세요. 정차 시간도 랩 기록에 포함돼요.</p>
   <p>피트에서는 시속 80km로 제한돼요. 4번과 19번 코너를 지난 직선에서 DRS가 표시되면 가속하면서 켜세요. 제동하거나 가속을 놓으면 닫혀요.</p>
   <p>터치 화면은 왼쪽 화살표로 조향하고 오른쪽 페달로 가속·제동해요. 가로 화면에서 더 넓게 볼 수 있어요.</p>
   <p>게임패드는 왼쪽 스틱으로 조향하고 RT로 가속, LT로 제동해요. Y는 시점 변경, 메뉴 버튼은 일시 정지예요.</p>
   <p>계측선을 통과하면 측정을 시작해요. 한 바퀴를 마칠 때마다 이 브라우저에 최고 기록을 저장해요.</p>`)
}
function settings(){
  const toggle=(key,label)=>`<div><span id="label-${key}">${label}</span><button role="switch" aria-labelledby="label-${key}" data-toggle="${key}" aria-checked="${options[key]}"></button></div>`
  show('설정',`<div class="prefs">
    <div><label for="quality">그래픽 품질</label><select id="quality"><option value="auto">자동</option><option value="high">고화질</option><option value="low">성능 우선</option></select></div>
    <div><label for="perspective">주행 시점</label><select id="perspective"><option value="cockpit">콕핏</option><option value="chase">후방 추적</option></select></div>
    ${toggle('assist','코너 조향 보조')}${toggle('autoBrake','코너 제동 보조')}${toggle('sound','주행음')}${toggle('haptic','햅틱 진동')}${toggle('mini','미니맵')}${toggle('meter','프레임 수 표시')}
    </div><p>햅틱을 지원하는 기기에서 핸들을 끝까지 돌리거나 연석을 밟으면 진동해요.</p>`)
  for(const [key,id] of [['quality','#quality'],['camera','#perspective']]){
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
  show('일시 정지',`<div class="pauseList"><button id="continue"><i data-lucide="play"></i>계속 주행</button><button id="restart"><i data-lucide="rotate-ccw"></i>다시 시작</button><button id="prefs"><i data-lucide="settings"></i>설정</button><button id="guide"><i data-lucide="gamepad-2"></i>조작법</button><button id="home"><i data-lucide="house"></i>피트박스</button></div>`,'pause')
  $('#continue').onclick=resume;$('#prefs').onclick=settings;$('#guide').onclick=help
  $('#restart').onclick=()=>{panel.close();start()}
  $('#home').onclick=()=>{panel.close();openGarage(false)}
}
function resume(){panel.close();if(options.sound)unlock().then(soundIcon);game.start(false)}
function recover(){if(game?.running&&options.sound&&!audible())unlock().then(soundIcon)}
for(const e of ['pointerdown','keydown','touchend'])document.addEventListener(e,recover,{passive:true})
document.addEventListener('motorstate',soundIcon)
$('#camera').onclick=camera;$('#pause').onclick=pause
const view={root:race,canvas:$('#world'),frame:$('#frame'),wheel:$('#wheel'),chase:$('#chase'),led:$('#led'),speeds:race.querySelectorAll('.speed'),gears:race.querySelectorAll('.gear'),timer:$('#time'),lap:$('#lap'),hint:$('#hint'),fps:$('#fps'),dot:$('#mini .dot')}
function openGarage(service){
  servicing=service
  game.stop();race.hidden=true;menu.hidden=false;menu.scrollTop=0
  $('#choice').textContent=service?'피트스톱 · 타이어 교체':'타이어 선택'
  $('#choice').toggleAttribute('data-service',service)
  $('#garage').append(view.canvas)
  view.canvas.setAttribute('aria-label',service?'타이어 교체 구역에 정차한 차량':'피트박스에 정차한 포뮬러 차량')
  game.garage(service?null:tyres[compound]);soundIcon()
}
async function prepare(){
  $('#prepare').hidden=false
  try{
    const {createGame}=await import('./game.js')
    game=await createGame(view,options,{camera,pause,lap,format,project,service:()=>openGarage(true)})
    $('#prepare').hidden=true
    game.garage(tyres[compound])
    for(const src of ['frame.webp','wheel.webp']){const img=new Image();img.src=assetBase+src}
  }catch(error){
    $('#prepare').textContent='피트박스를 열 수 없어요. 타이어를 눌러 다시 시도해 주세요.'
    if(!panel.open)show('서킷을 열 수 없어요',`<p>${error instanceof Error&&/WebGL/i.test(error.message)?'3D 그래픽을 지원하는 브라우저에서 열어 주세요.':'연결을 확인한 뒤 타이어를 눌러 다시 시도해 주세요.'}</p>`)
  }finally{preparation=null}
}
preparation=prepare()
async function start(){
  if(loading)return
  loading=true;$('#loading').hidden=false;$('#notice').hidden=true
  try{
    if(options.sound)unlock()
    if(!game)await (preparation??=prepare())
    if(!game)return
    race.prepend(view.canvas);view.canvas.setAttribute('aria-label','스파 서킷 주행')
    menu.hidden=true;race.hidden=false;game.start(!servicing,tyres[compound]);servicing=false;soundIcon()
  }finally{loading=false;$('#loading').hidden=true}
}
document.addEventListener('keydown',e=>{
  if(e.repeat||loading||panel.open)return
  if(game?.running){
    if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault();pause()}
    if(e.code==='KeyC')camera()
  }else if(menu.hidden===false&&/^Digit[1-5]$/.test(e.code))document.querySelectorAll('.compound')[Number(e.key)-1]?.click()
})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&game?.running)pause()})
window.addEventListener('blur',()=>{if(game?.running)pause()})
