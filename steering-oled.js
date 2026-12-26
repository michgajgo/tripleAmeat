import * as T from 'three'
import {energyPercent} from './drive.js'
import {surface} from './cockpit-mesh.js'

// Record first passage at each metre of the centreline in the current session.
// The clock is the physics clock, including a stop in the box. Compare at equal
// distance, not by extrapolating a full-lap average around slow corners.
export function makeLapDelta(length){
  let reference=new Float32Array(length+1),current=new Float32Array(length+1)
  let owner,best=Infinity,previous=0,time=0,next=1
  function reset(){previous=time=0;next=1}
  function record(distance,elapsed){
    while(next<=distance&&next<=length){
      current[next]=time+(elapsed-time)*(next-previous)/(distance-previous)
      next++
    }
    previous=distance;time=elapsed
  }
  const clock={elapsed:0,delta:null,sample,finish}
  function sample(car,pitSeconds=0){
    if(car!==owner){owner=car;best=Infinity;reset()}
    clock.delta=null
    clock.elapsed=car.timed?car.elapsed+pitSeconds:0
    if(!car.timed){reset();return} // Includes a tow. Discard only this attempt.
    const d=car.progress
    record(d,clock.elapsed)
    if(best===Infinity||d<0||d>length)return
    const i=Math.min(length-1,Math.floor(d))
    clock.delta=clock.elapsed-(reference[i]+(reference[i+1]-reference[i])*(d-i))
  }
  function finish(seconds){
    if(seconds<best){
      record(length,seconds)
      best=seconds
      const temp=reference;reference=current;current=temp
    }
    reset()
  }
  return clock
}

const background='#07080d',white='#f3f6ff',red='#ff4147',green='#35f477',amber='#ffdd65'
const pad=n=>String(n).padStart(2,'0')
function lapClock(ms){
  return pad(Math.floor(ms/60000))+':'+pad(Math.floor(ms/1000)%60)+'.'+String(ms%1000).padStart(3,'0')
}

export function makeOLED(wheel){
  const screen=surface(432,242),g=screen.image.getContext('2d')
  screen.generateMipmaps=false;screen.minFilter=T.LinearFilter
  const display=new T.Mesh(new T.PlaneGeometry(.118,.066),new T.MeshBasicMaterial({map:screen,toneMapped:false,fog:false}))
  display.name='wheelOLED';display.position.set(0,.019,.0275);wheel.add(display)
  g.textAlign='center';g.textBaseline='middle'
  function cell(x,y,w,h,fill=background){
    g.fillStyle=fill;g.fillRect(x+1,y+1,w-2,h-2)
  }
  function text(value,x,y,size,width,color=white){
    g.fillStyle=color;g.font=`700 ${size}px Arial,sans-serif`
    g.fillText(value,x,y,width)
  }
  function temperature(car,i,x,y){
    const t=car.heat.tread[i],tyre=car.tyre
    const missing=car.condition.broken&(1<<i),flat=car.condition.flat&(1<<i)
    const color=missing||flat?'#ac112b':t<tyre.low?red:t>tyre.high?'#ff852d':'#64ed91'
    cell(x,y,64,58,color)
    text(missing?'–':flat?'FLAT':Math.round(t)+'°',x+32,y+30,32,58,missing||flat?white:'#230d17')
  }
  const glass=g.createLinearGradient(0,0,145,310)
  glass.addColorStop(0,'#b5d5ff15');glass.addColorStop(.42,'#b9daff06')
  glass.addColorStop(.425,'#00000000');glass.addColorStop(1,'#17284d18')

  // The mesh moves on every frame. Limit the canvas upload rate independently,
  // with immediate updates for a new car, gear or operating mode.
  let previous,previousGear,previousMode,previousTyre,nextRefresh=0,idle=''
  return (car,gear,clock)=>{
    const mode=car.limiter?'PIT':car.drs?'DRS':car.boost?'OVT':car.eligible?'RDY':'ERS'
    const now=performance.now()
    if(car===previous&&gear===previousGear&&mode===previousMode&&car.tyre===previousTyre&&now<nextRefresh)return
    previous=car;previousGear=gear;previousMode=mode;previousTyre=car.tyre;nextRefresh=now+32
    const ms=Math.round((clock?.elapsed??car.elapsed)*1000)
    const delta=clock?.delta==null?null:Math.round(clock.delta*1000)
    const speed=Math.round(Math.abs(car.speed)*3.6),rpm=Math.round(car.rpm)
    const charge=energyPercent(car),power=Math.round(car.ersPower/1000)
    const d=car.condition,r=d.rubber
    const life=d.broken&15?0:Math.round(100*Math.min(r[0],r[1],r[2],r[3]))
    const gas=Math.round(216*car.gas),brake=Math.round(216*car.brake)
    // Once the clock runs, each sample has a different time. Avoid building
    // cache keys during a lap and skip identical frames on the starting grid.
    if(!ms&&!speed&&!gas&&!brake&&car.release&&!car.recovery){
      const key=`${gear}/${rpm}/${mode}/${car.rank}/${car.tyre.code}/${Math.round(car.heat.tread[0])}`
      if(key===idle)return
      idle=key
    }else idle=''

    // Clock / tachometer / signed session delta.
    g.fillStyle='#c6ccdb';g.fillRect(0,0,432,222)
    cell(0,0,152,46);cell(152,0,128,46);cell(280,0,152,46)
    text(lapClock(ms),76,25,29,143,green)
    text(rpm,216,25,36,118,red)
    text(delta==null?'Δ –.–––':(delta>=0?'+':'')+(delta/1000).toFixed(3),356,25,31,143,delta>0?red:green)

    // Driver data, front and rear tread temperatures, central gear and tyres.
    for(let y=46;y<220;y+=58){cell(0,y,108,58);cell(324,y,108,58)}
    text('Speed',28,56,17,48);text(speed,54,84,45,97)
    text('Lap',25,114,17,43);text(car.lap,25,142,43,45)
    text('Pos',81,114,17,43);text(car.rank||'–',81,142,43,45)
    text('Batt',22,172,17,36,green);text(charge,54,200,43,95,charge>10?green:red)
    temperature(car,0,108,46);temperature(car,1,260,46)
    temperature(car,2,108,104);temperature(car,3,260,104)
    cell(172,46,88,116)
    text(gear,216,111,108,80,gear==='R'?red:white)
    text('Tyre laps',378,56,17,92)
    text(Math.max(0,car.lap-car.fitted),378,84,42,96)
    text('Life %',378,114,17,92);text(life,378,142,43,96,life<15?red:white)
    text('ERS kW',378,172,17,92);text(power,378,200,43,96)

    // A selected overtake button is distinct from power actually delivered.
    cell(108,162,64,58,car.drs?green:car.eligible?amber:'#a6e6bf')
    text('DRS',140,174,18,59,background);text(car.drs?1:0,140,201,36,56,background)
    cell(260,162,64,58,car.boost?amber:'#a6e6bf')
    text('OVT',292,174,18,59,background);text(car.boost?1:0,292,201,36,56,background)
    cell(172,162,88,58)
    text(mode,216,179,28,82,mode==='DRS'?green:amber)
    text(car.tyre.code,216,205,25,82,car.tyre.color)
    g.fillStyle='#511620';g.fillRect(0,220,216,22)
    g.fillStyle='#0c3929';g.fillRect(216,220,216,22)
    g.fillStyle=red;g.fillRect(216-brake,220,brake,22)
    g.fillStyle=green;g.fillRect(216,220,gas,22)
    g.fillStyle=glass;g.fillRect(0,0,432,242)
    screen.needsUpdate=true
  }
}
