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
export const guide=`<div class="fullGuide"><p>iPad와 iPhone 브라우저의 전체 화면에서는 버튼을 빠르게 누르면 입력 경고가 떠서 주행이 끊겨요. 홈 화면에서 열면 경고와 X 표시 없이 화면을 꽉 채워요.</p><ol><li>브라우저의 <b>공유</b> 버튼 <i data-lucide="share"></i>을 눌러요.</li><li><b>홈 화면에 추가</b>를 골라요.</li><li>홈 화면의 <b>TRIPLE A</b>를 열어요.</li></ol><p class="quiet">홈 화면에서 연 게임은 기록과 설정을 따로 저장해요.</p></div>`
