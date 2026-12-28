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
  const clock={elapsed:0,delta:null,last:null,sample,finish}
  function sample(car,pitSeconds=0){
    if(car!==owner){owner=car;best=Infinity;clock.last=null;reset()}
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
    clock.last=seconds
    if(seconds<best){
      record(length,seconds)
      best=seconds
      const temp=reference;reference=current;current=temp
    }
    reset()
  }
  return clock
}

const background='#030408',white='#f8f9ff',red='#ff5051',green='#32ff61',amber='#ffec44'
const pad=n=>String(n).padStart(2,'0')
function lapClock(ms){
  return pad(Math.floor(ms/60000))+':'+pad(Math.floor(ms/1000)%60)+':'+String(ms%1000).padStart(3,'0')
}

export function makeOLED(wheel){
  // The texture is on the real shaft. Filter the glyphs together so small
  // numerals don't sparkle as the wheel rolls away from the driver's eye.
  const screen=surface(384,240),g=screen.image.getContext('2d')
  screen.anisotropy=1
  g.scale(2/3,2/3)
  const pixels=new T.MeshBasicMaterial({map:screen,toneMapped:false,fog:false})
  pixels.onBeforeCompile=shader=>{
    // A slight mip bias keeps the thin digits legible on short phone screens.
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
      'diffuseColor *= texture2D(map,vMapUv,-.52);')
  }
  const display=new T.Mesh(new T.PlaneGeometry(.126,.079),pixels)
  display.name='wheelOLED';display.position.set(0,.013,.0275);wheel.add(display)
  g.textAlign='center';g.textBaseline='middle'
  function cell(x,y,w,h,fill){g.fillStyle=fill;g.fillRect(x,y,w,h)}
  function text(value,x,y,size,width,color=white,weight=700){
    g.fillStyle=color;g.font=`${weight} ${size}px Arial,sans-serif`
    g.fillText(value,x,y,width)
  }
  function temperature(car,i,x,y){
    const t=car.heat.tread[i],tyre=car.tyre
    const missing=car.condition.broken&(1<<i),flat=car.condition.flat&(1<<i)
    const color=missing||flat?'#b31325':t<tyre.low?'#5ec6ff':t>tyre.high?'#ff932d':green
    cell(x,y,74,42,color)
    text(missing?'–':flat?'FLAT':t.toFixed(1),x+37,y+23,26,67,missing||flat?white:'#082919')
  }
  const glass=g.createLinearGradient(0,0,205,360)
  glass.addColorStop(0,'#c5d2ff1c');glass.addColorStop(.42,'#bedbff06')
  glass.addColorStop(.44,'#00000000');glass.addColorStop(1,'#23234f18')
  let previous,previousGear,previousMode,previousTyre,nextRefresh=0
  return (car,gear,clock)=>{
    const mode=car.limiter?'PIT':car.drs?'DRS':car.boost?'OVT':car.eligible?'RDY':'ERS'
    const now=performance.now()
    if(car===previous&&gear===previousGear&&mode===previousMode&&car.tyre===previousTyre&&now<nextRefresh)return
    previous=car;previousGear=gear;previousMode=mode;previousTyre=car.tyre
    nextRefresh=now+(car.release&&car.rpm===3800?125:40)
    const ms=Math.round((clock?.elapsed??car.elapsed)*1000)
    const delta=clock?.delta==null?null:Math.round(clock.delta*1000)
    const speed=Math.round(Math.abs(car.speed)*3.6),rpm=Math.round(car.rpm)
    const charge=energyPercent(car),power=car.ersPower/1000
    cell(0,0,576,360,background)

    // Driver's first scan: speed, gear, gap and current lap time. Blank the
    // gap until we have a complete reference at this point on the circuit.
    cell(42,17,30,38,'#0b1916')
    const pedal=car.brake>.05?car.brake:car.gas
    cell(42,55-38*pedal,30,38*pedal,car.brake>.05?red:green)
    text(speed,143,65,73,131);text('KPH',224,76,16,35)
    text(gear,289,86,148,99,gear==='R'?red:white,500)
    text(delta==null?'–:–––':(delta<0?'−':'+')+pad(Math.floor(Math.abs(delta)/1000))+':'+String(Math.abs(delta)%1000).padStart(3,'0'),453,41,46,202,delta<0?green:white)
    text(lapClock(ms),454,102,42,209)
    text(clock?.last==null?'LAST  –:–––':lapClock(Math.round(clock.last*1000)),289,166,23,143)

    // Segmented vertical battery, race state and the actual fitted tyre age.
    for(let i=0;i<20;i++)cell(11,334-i*15,27,14,charge>5*i?charge<=10?red:'#849fff':'#131627')
    text('LAP',79,125,24,58);text(car.lap,148,124,37,66)
    text('POS',79,180,24,58);text(car.rank||'–',148,179,37,66)
    text('TYR',79,235,24,58);text(Math.max(0,car.lap-car.fitted),148,234,37,66,green)
    text('DRS',79,287,24,58);text(car.drs?'ON':car.eligible?'RDY':'–',149,287,28,69,car.drs?green:white)
    text(charge+'%',88,333,28,80)
    cell(136,310,112,40,car.tyre.color);text(car.tyre.code,192,332,30,90,car.tyre.code==='W'?white:background)

    cell(221,185,136,42,'#4333fc');cell(223,187,82,38,'#080a19')
    text('OVT',264,208,26,74);text(car.boost?1:0,330,208,32,41)
    text(mode,290,247,23,92,mode==='PIT'?amber:mode==='DRS'?green:red)
    text('RPM',291,276,17,53);text(rpm,312,314,36,110,rpm>12150?red:white)
    text(power.toFixed(1),486,206,46,149,amber);text('ERS kW',486,242,17,104)
    temperature(car,0,411,261);temperature(car,1,487,261)
    temperature(car,2,411,305);temperature(car,3,487,305)
    cell(0,0,576,360,glass)
    screen.needsUpdate=true
  }
}
