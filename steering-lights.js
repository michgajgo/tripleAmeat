import * as T from 'three'
import {surface} from './cockpit-mesh.js'

// Separate status pair and sequential shift strip, in metres on the fascia.
export const shiftRPM=[9600,10250,10750,11150,11550,11900,12200,12400]
export const lamps=[
  [-.059,.065],[-.050,.065],
  ...shiftRPM.map((_,i)=>[-.014+i*.009,.065]),
  [-.074,.05],[.074,.05]
]
const off=0,red=1,amber=2,green=3,blue=4
const hues=[0x101115,0xff441e,0xffad00,0x00ff97,0x00a4ff]

// A cut in torque does not turn off the tachometer: the drop in engine
// speed itself resets the strip. Use elapsed time only for the marshals.
export function lampState(c,seconds,reduced){
  const warning=!!(c.control?.level||c.limiter||c.service||c.lockSmoke>.15)
  const phase=seconds%.8
  const side=warning?(reduced||phase<.36?amber:off):c.drs?green:c.boost?blue:off
  let n=0
  if(c.gear>0&&!c.service)while(n<shiftRPM.length&&c.rpm>=shiftRPM[n])n++
  const status=warning?side:c.gear>0&&(c.gas>.04||c.speed>.3)?green:off
  return (side<<8)|(status<<4)|n
}
export function lampHue(state,i){
  if(i<2)return hues[state>>4&15]
  if(i>=2+shiftRPM.length)return hues[state>>8]
  const stage=i-2
  return hues[stage>=(state&15)?off:stage<5?red:blue]
}

export function steeringLights(wheel){
  const halo=surface(64,64,g=>{
    const radial=g.createRadialGradient(32,32,0,32,32,32)
    for(const [r,a] of [[0,1],[.12,.82],[.19,.36],[.23,.16],[.44,.045],[.76,.014],[1,0]])
      radial.addColorStop(r,'rgba(255,255,255,'+a+')')
    g.fillStyle=radial;g.fillRect(0,0,64,64)
  })
  const core=new T.InstancedMesh(new T.SphereGeometry(1,16,10),
    new T.MeshBasicMaterial({toneMapped:false,fog:false}),lamps.length)
  const bloom=new T.InstancedMesh(new T.PlaneGeometry(1,1),
    new T.MeshBasicMaterial({map:halo,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false,fog:false}),lamps.length)
  core.name='steeringLenses';bloom.name='steeringDiffusion'
  const pose=new T.Matrix4(),tint=new T.Color()
  lamps.forEach(([x,y],i)=>{
    const r=i<10?.00324:.00248
    core.setMatrixAt(i,pose.makeScale(r,r,.00163).setPosition(x,y,.0261))
    bloom.setMatrixAt(i,pose.makeScale(11*r,11*r,1).setPosition(x,y,.0279))
  })
  wheel.add(core,bloom)
  let prev=-1
  return (car,reduced)=>{
    const state=lampState(car,performance.now()*.001,reduced)
    if(prev===state)return
    prev=state
    for(let i=0;i<lamps.length;i++){
      const hue=lampHue(state,i)
      tint.setHex(hue)
      bloom.setColorAt(i,hue===hues[off]?tint.setScalar(0):tint.multiplyScalar(.86))
      core.setColorAt(i,tint.setHex(hue).addScalar(hue===hues[off]?0:.029))
    }
    core.instanceColor.needsUpdate=bloom.instanceColor.needsUpdate=true
  }
}
