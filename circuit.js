import cityRoute from './monaco.json' with {type:'json'}
import spaRoute from './spa.json' with {type:'json'}
export {cityRoute,spaRoute}
// A worker has no storage. Its name pins it to the same course as the window.
const worker=typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope
let saved
try{saved=localStorage.getItem('triple-track')}catch{}
const requested=typeof window==='undefined'?undefined:new URL(location.href).searchParams.get('circuit')
export const monaco=(worker?self.name:requested||saved)==='monaco'
export const circuit=monaco?'monaco':'spa'
export const courseName=monaco?'모나코':'스파 프랑코르샹'
