import * as T from 'three'
import {surface} from './cockpit-mesh.js'

// Metres on the faceplate. Three status lamps in the centre, four paired
// shift stages outside them and two independent caution repeaters by the LCD.
export const lamps=[
  [-.016,.064],[0,.064],[.016,.064],
  ...[.030,.039,.048,.057].flatMap(x=>[[-x,.064],[x,.064]]),
  [-.072,.05],[.072,.05]
]
const off=0,red=1,amber=2,green=3,blue=4,ice=5
const hues=[0x17191b,0xff4120,0xffad00,0x0bff88,0x238bff,0x93eaff]

// No frame-count dependence. The three status lamps do not disappear
// between gears. The shift cue precedes the automatic upshift (~12,500).
export function lampState(c,seconds,reduced){
  const warning=!!(c.control?.level||c.limiter||c.service||c.lockSmoke>.15)
  const phase=seconds%.8
  const side=warning?(reduced||phase<.36?amber:off):c.drs?green:c.boost?blue:off
  const n=c.shift>0||c.gear<1?0:c.rpm>=12150?4:c.rpm>=11600?3:c.rpm>=10850?2:c.rpm>=9900?1:0
  const centre=c.rpm>0?(n===4?ice:red):off
  return (side<<8)|(centre<<4)|n
}
export function lampHue(state,i){
  if(i<3)return hues[state>>4&15]
  if(i>=11)return hues[state>>8]
  const stage=(i-3)>>1,n=state&15
  return hues[stage>=n?off:n===4?ice:stage===0?green:stage===1?amber:red]
}

export function steeringLights(wheel){
  const halo=surface(64,64,g=>{
    const radial=g.createRadialGradient(32,32,0,32,32,32)
    for(const [r,a] of [[0,1],[.14,.88],[.24,.32],[.43,.115],[.72,.035],[1,0]])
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
    const r=i<3||i>=11?.00312:.00225
    core.setMatrixAt(i,pose.makeScale(r,r,.00158).setPosition(x,y,.0261))
    bloom.setMatrixAt(i,pose.makeScale(10*r,10*r,1).setPosition(x,y,.0278))
  })
  wheel.add(core,bloom)
  let prev=-1
  return (car,reduced)=>{
    const state=lampState(car,performance.now()*.001,reduced)
    if(prev===state)return
    prev=state
    for(let i=0;i<lamps.length;i++){
      const hue=lampHue(state,i)
      core.setColorAt(i,tint.setHex(hue))
      bloom.setColorAt(i,hue===hues[off]?tint.setScalar(0):tint.multiplyScalar(.92))
    }
    core.instanceColor.needsUpdate=bloom.instanceColor.needsUpdate=true
  }
}
