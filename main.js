import {createIcons, Volume2, VolumeX, Gamepad2, Maximize, Minimize, Settings, Timer, Sun, Trophy, FlagTriangleRight, ChevronsRight, X, Camera, Pause, Play, RotateCcw, House, ChevronLeft, ChevronRight} from 'lucide'
import points from './spa.json'
import {unlock} from './audio.js'

const $ = s=>document.querySelector(s)
const icons = ()=>createIcons({attrs:{'aria-hidden':'true'},icons:{Volume2,VolumeX,Gamepad2,Maximize,Minimize,Settings,Timer,Sun,Trophy,FlagTriangleRight,ChevronsRight,X,Camera,Pause,Play,RotateCcw,House,ChevronLeft,ChevronRight}})
const project = ([x,z])=>[(z*.89+x*.456+260)/10,(-x*.89+z*.456+294)/10]
const path=points.map(project).map(p=>p.join(',')).join(' ')
const map = `<svg viewBox="-4 0 242 146" aria-label="스파 서킷 경로"><polyline points="${path} 26,29.4" fill="none" stroke="white" stroke-width="4.5" stroke-linejoin="round"/><circle class="dot" cx="26" cy="29.4" r="7" fill="#ff2337" stroke="white" stroke-width="2.3"/></svg>`
$('.map').innerHTML=map
$('#mini').innerHTML=map
icons()

const options={sound:true,assist:true,haptic:true,meter:false,camera:'cockpit',quality:'auto'}
let best=0,game,loading=false,timer
try{Object.assign(options,JSON.parse(localStorage.getItem('triple-settings')||'{}'));best=Number(localStorage.getItem('spa-best'))}catch{}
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
function soundIcon(){updateIcon($('#sound'),options.sound?'volume-2':'volume-x',options.sound?'소리 끄기':'소리 켜기')}
soundIcon()
$('#sound').onclick=()=>{options.sound=!options.sound;save();soundIcon()}
const fullscreen=()=>{
  const full=document.fullscreenElement
  updateIcon($('#expand'),full?'minimize':'maximize',full?'전체 화면 종료':'전체 화면')
}
document.addEventListener('fullscreenchange',fullscreen)
$('#expand').onclick=async()=>{
  if(document.fullscreenElement)await document.exitFullscreen()
  else try{await document.documentElement.requestFullscreen()}catch{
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
   <div><b>시점 변경</b><span>C</span></div><div><b>일시 정지</b><span>Esc &nbsp; / &nbsp; P</span></div></div>
   <p>터치 화면은 왼쪽 화살표로 조향하고 오른쪽 페달로 가속·제동해요. 가로 화면에서 더 넓게 볼 수 있어요.</p>
   <p>게임패드는 왼쪽 스틱으로 조향하고 RT로 가속, LT로 제동해요. Y는 시점 변경, 메뉴 버튼은 일시 정지예요.</p>
   <p>출발하면 측정을 시작해요. 한 바퀴를 마칠 때마다 이 브라우저에 최고 기록을 저장해요.</p>`)
}
function settings(){
  const toggle=(key,label)=>`<div><span id="label-${key}">${label}</span><button role="switch" aria-labelledby="label-${key}" data-toggle="${key}" aria-checked="${options[key]}"></button></div>`
  show('설정',`<div class="prefs">
    <div><label for="quality">그래픽 품질</label><select id="quality"><option value="auto">자동</option><option value="high">고화질</option><option value="low">성능 우선</option></select></div>
    <div><label for="perspective">주행 시점</label><select id="perspective"><option value="cockpit">콕핏</option><option value="chase">후방 추적</option></select></div>
    ${toggle('assist','조향 · 제동 보조')}${toggle('sound','주행음')}${toggle('haptic','햅틱 진동')}${toggle('meter','프레임 수 표시')}
    </div><p>햅틱을 지원하는 기기에서 핸들을 끝까지 돌리거나 연석을 밟으면 진동해요.</p>`)
  for(const [key,id] of [['quality','#quality'],['camera','#perspective']]){
    $(id).value=options[key];$(id).onchange=e=>{options[key]=e.target.value;save()}
  }
  for(const b of panel.querySelectorAll('[data-toggle]'))b.onclick=()=>{
    const key=b.dataset.toggle;options[key]=!options[key];b.setAttribute('aria-checked',String(options[key]));save();soundIcon()
  }
}
$('#help').onclick=help;$('#settings').onclick=settings
function camera(){options.camera=options.camera==='cockpit'?'chase':'cockpit';save()}
function pause(){
  if(loading||race.hidden)return
  game.stop()
  show('일시 정지',`<div class="pauseList"><button id="continue"><i data-lucide="play"></i>계속 주행</button><button id="restart"><i data-lucide="rotate-ccw"></i>다시 시작</button><button id="prefs"><i data-lucide="settings"></i>설정</button><button id="guide"><i data-lucide="gamepad-2"></i>조작법</button><button id="home"><i data-lucide="house"></i>메인 화면</button></div>`,'pause')
  $('#continue').onclick=resume;$('#prefs').onclick=settings;$('#guide').onclick=help
  $('#restart').onclick=()=>{panel.close();start()}
  $('#home').onclick=()=>{panel.close();race.hidden=true;menu.hidden=false;$('#drive').focus({preventScroll:true})}
}
function resume(){panel.close();unlock();game.start(false)}
$('#camera').onclick=camera;$('#pause').onclick=pause
const view={root:race,canvas:$('#world'),frame:$('#frame'),wheel:$('#wheel'),chase:$('#chase'),led:$('#led'),speeds:race.querySelectorAll('.speed'),gears:race.querySelectorAll('.gear'),timer:$('#time'),lap:$('#lap'),hint:$('#hint'),fps:$('#fps'),dot:$('#mini .dot')}
async function start(){
  if(loading)return
  loading=true;$('#loading').hidden=false;$('#notice').hidden=true
  try{
    unlock()
    if(!game){
      const images=['/frame.webp','/wheel.webp'].map(src=>{const img=new Image();img.src=src;return img.decode()})
      const {createGame}=await import('./game.js')
      ;[game]=await Promise.all([createGame(view,options,{camera,pause,lap,format,project}),...images])
    }
    menu.hidden=true;race.hidden=false;game.start(true)
  }catch(err){
    console.error(err);menu.hidden=false;race.hidden=true
    show('서킷을 열 수 없어요','<p>인터넷 연결을 확인하고 3D 그래픽 가속을 지원하는 브라우저에서 다시 시도해 주세요.</p>')
  }finally{loading=false;$('#loading').hidden=true}
}
$('#drive').onclick=start
document.addEventListener('keydown',e=>{
  if(e.repeat||loading||panel.open)return
  if(game?.running){
    if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault();pause()}
    if(e.code==='KeyC')camera()
  }else if(e.code==='Enter'&&document.activeElement===document.body)start()
})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&game?.running)pause()})
window.addEventListener('blur',()=>{if(game?.running)pause()})
