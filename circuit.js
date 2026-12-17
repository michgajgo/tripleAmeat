import cityRoute from './monaco.json' with {type:'json'}
import spaRoute from './spa.json' with {type:'json'}
import yasRoute from './yas.json' with {type:'json'}
import suzukaRoute from './suzuka.json' with {type:'json'}
export {suzukaRoute,cityRoute,spaRoute,yasRoute}
// A worker has no storage. Its name pins it to the same course as the window.
const worker=typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope
let saved
try{saved=localStorage.getItem('triple-track')}catch{}
const requested=typeof window==='undefined'?undefined:new URL(location.href).searchParams.get('circuit')
const selection=worker?self.name:requested||saved
export const monaco=selection==='monaco',yas=selection==='yas'
export const suzuka=selection==='suzuka'
export const circuit=suzuka?'suzuka':monaco?'monaco':yas?'yas':'spa'
export const courseName=suzuka?'스즈카':monaco?'모나코':yas?'야스 마리나':'스파 프랑코르샹'
export const route=suzuka?suzukaRoute:monaco?cityRoute:yas?yasRoute:spaRoute
export const length = suzuka?5807:monaco?3337:yas?5281:7004
export const timingLine=suzuka?5770:monaco?3212:yas?5200:6880
