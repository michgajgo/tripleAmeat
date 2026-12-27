import cityRoute from './monaco.json' with {type:'json'}
import spaRoute from './spa.json' with {type:'json'}
import yasRoute from './yas.json' with {type:'json'}
import suzukaRoute from './suzuka.json' with {type:'json'}
import silverstoneRoute from './silverstone.json' with {type:'json'}

// The start stripe must fall on a two-metre mesh boundary. Silverstone's
// Hamilton Straight grid is 134 m past the qualifying timing reference.
export const courses=[
  ['spa','스파 프랑코르샹','7.004',spaRoute,6880],
  ['monaco','모나코','3.337',cityRoute,3212],
  ['yas','야스 마리나','5.281',yasRoute,5200],
  ['suzuka','스즈카','5.807',suzukaRoute,5770],
  ['silverstone','실버스톤','5.891',silverstoneRoute,5766]
]
export const isCircuit=id=>courses.some(row=>row[0]===id)
// A worker has no storage. Its name pins it to the same course as the window.
const worker=typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope
let saved
try{saved=localStorage.getItem('triple-track')}catch{}
const requested=typeof window==='undefined'?undefined:new URL(location.href).searchParams.get('circuit')
const selection=worker?self.name:requested||saved
export const [circuit,courseName,km,route,timingLine]=courses.find(row=>row[0]===selection)??courses[0]
export const length=Math.round(Number(km)*1000)
export const monaco=circuit==='monaco',yas=circuit==='yas'
export const suzuka=circuit==='suzuka',silverstone=circuit==='silverstone'

// Median station of each sector crossing on four qualifying laps per circuit.
// The game starts at its painted grid stripe. Keep the split positions fixed
// in the projected map even where qualifying used a different timing origin.
const splitStations={spa:[2143,4951],monaco:[1045,2460],suzuka:[1988,4513],silverstone:[1541,4008],yas:[1021,3369]}
export const splits=splitStations[circuit].map(s=>(s-timingLine+length)%length)
