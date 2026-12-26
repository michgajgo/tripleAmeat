import * as T from 'three'

// Separate status pair and sequential shift strip, in metres on the fascia.
export const shiftRPM=[9600,10250,10750,11150,11550,11900,12200,12400]
export const lamps=[
  [-.059,.065],[-.050,.065],
  ...shiftRPM.map((_,i)=>[-.014+i*.009,.065]),
  [-.074,.05],[.074,.05]
]
const off=0,red=1,amber=2,green=3,blue=4
const hues=[0x101115,0xff2408,0xff8c00,0x00e85c,0x0a50ff]
// The die in the middle of a lit lens is paler than its saturated rim.
const dies=[0,0xff9145,0xffdc6a,0x9dffbf,0x35e4ff]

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

const spread=8
const vertexShader=`attribute vec3 rim,die;varying vec3 vRim,vDie;varying vec2 at;
void main(){vRim=rim;vDie=die;at=position.xy*${2*spread}.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`
// at is measured in lens radii: a filled lens, a tight halo and a wide pool of
// light that reaches the fascia and the bezel of the display.
const fragmentShader=`varying vec3 vRim,vDie;varying vec2 at;
void main(){
  float r=length(at),soft=max(fwidth(r),.04),out_=max(r-1.,0.);
  float lens=1.-smoothstep(1.-soft,1.+soft,r);
  float halo=(.36*exp(-out_*2.8)+.12*exp(-out_*.62))*(1.-smoothstep(${spread-3}.,${spread}.,r));
  gl_FragColor=vec4(mix(vRim*halo,mix(vDie,vRim,smoothstep(.3,1.,r)),lens),1.);
  #include <colorspace_fragment>
}`

export function steeringLights(wheel){
  const core=new T.InstancedMesh(new T.SphereGeometry(1,16,10),
    new T.MeshBasicMaterial({color:hues[off],toneMapped:false,fog:false}),lamps.length)
  const plane=new T.PlaneGeometry(1,1)
  const tint=()=>new T.InstancedBufferAttribute(new Float32Array(lamps.length*3),3)
  const rim=tint(),die=tint()
  plane.setAttribute('rim',rim);plane.setAttribute('die',die)
  const glow=new T.InstancedMesh(plane,new T.ShaderMaterial({vertexShader,fragmentShader,
    blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false}),lamps.length)
  core.name='steeringLenses';glow.name='steeringDiffusion'
  const pose=new T.Matrix4(),color=new T.Color()
  lamps.forEach(([x,y],i)=>{
    const r=i<10?.0037:.0028
    core.setMatrixAt(i,pose.makeScale(r,r,.00163).setPosition(x,y,.0261))
    glow.setMatrixAt(i,pose.makeScale(2*spread*r,2*spread*r,1).setPosition(x,y,.0279))
  })
  wheel.add(core,glow)
  let prev=-1
  return (car,reduced)=>{
    const state=lampState(car,performance.now()*.001,reduced)
    if(prev===state)return
    prev=state
    for(let i=0;i<lamps.length;i++){
      const hue=lampHue(state,i),lit=hue!==hues[off]
      color.setHex(lit?hue:0).toArray(rim.array,i*3)
      color.setHex(lit?dies[hues.indexOf(hue)]:0).toArray(die.array,i*3)
    }
    rim.needsUpdate=die.needsUpdate=true
  }
}
