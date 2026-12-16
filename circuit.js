import cityRoute from './monaco.json' with {type:'json'}
import spaRoute from './spa.json' with {type:'json'}
import yasRoute from './yas.json' with {type:'json'}
export {cityRoute,spaRoute,yasRoute}
// A worker has no storage. Its name pins it to the same course as the window.
const worker=typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope
let saved
try{saved=localStorage.getItem('triple-track')}catch{}
const requested=typeof window==='undefined'?undefined:new URL(location.href).searchParams.get('circuit')
const selection=worker?self.name:requested||saved
export const monaco=selection==='monaco',yas=selection==='yas'
export const circuit=monaco?'monaco':yas?'yas':'spa'
export const courseName=monaco?'모나코':yas?'야스 마리나':'스파 프랑코르샹'
export const route=monaco?cityRoute:yas?yasRoute:spaRoute
