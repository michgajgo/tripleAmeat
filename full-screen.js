// iPadOS draws its own exit button over the top-left corner of a full-screen
// page and reads taps at different heights as typing. A page can turn off
// neither. Opened from the home screen the game has no browser around it.
export const appleTouch=(nav=navigator)=>/iP(ad|hone|od)/.test(nav.userAgent)||/Macintosh/.test(nav.userAgent)&&nav.maxTouchPoints>1
export const installed=(view=window)=>view.navigator.standalone===true||['standalone','fullscreen'].some(mode=>view.matchMedia(`(display-mode: ${mode})`).matches&&!view.document.fullscreenElement)
export const active=()=>document.fullscreenElement||document.webkitFullscreenElement
export const supported=()=>!!(document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen)
export async function enter(){
  const root=document.documentElement
  await (root.requestFullscreen||root.webkitRequestFullscreen).call(root)
}
export const leave=()=>(document.exitFullscreen||document.webkitExitFullscreen).call(document)
export const guide=`<div class="fullGuide"><p>브라우저 전체 화면에서 조작 중 입력 경고가 뜬다면, 홈 화면에 게임을 추가해 열어 보세요.</p><ol><li>브라우저의 <b>공유</b> 버튼 <i data-lucide="share"></i>을 눌러요.</li><li><b>홈 화면에 추가</b>를 선택해요. <b>웹 앱으로 열기</b>가 보이면 켜 주세요.</li><li>홈 화면의 <b>TRIPLE A</b>를 열어요.</li></ol><p class="quiet">홈 화면에서 열면 기록과 설정이 브라우저와 따로 저장될 수 있어요.</p></div>`
