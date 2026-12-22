// Independent of RAF, renderer and display frequency. Reproducible 22-car storm.
import {newCar,updateSurface} from '../drive.js'
import {localRace} from '../local-race.js'
const noop=()=>{}
for(let run=0;run<4;run++){
  const car=newCar(),sim=localRace(car,{laps:5,level:1,flags:true},noop,noop)
  updateSurface(car,{wet:1,rain:1,weather:'storm',sunPower:0})
  const ms=[]
  for(let i=0;i<3600;i++){
    const start=performance.now();sim.advance(1/60);ms.push(performance.now()-start)
  }
  ms.sort((a,b)=>a-b)
  console.log(JSON.stringify({run,mean:ms.reduce((a,b)=>a+b)/ms.length,p95:ms[3419],p99:ms[3563],max:ms.at(-1),contacts:sim.bots.reduce((n,r)=>n+r.contacts,0)}))
}
