import {serviceCue} from './damage.js'
import {shoulderAudio} from './surface-audio.js'
import {powerUnit} from './power-unit.js'

let spatial,remoteGain,remoteTone,wind,rain,foamNoise
let effects,engine,updateEngine,crash,lastCrash=-1,tools
let ctx,master,road,intake,scrub,shift,previousGear,overrun,tunnelSend
let shoulder,wetTyres,kerb,kerbGain,previousGas=0,lift
export const audible=()=>ctx?.state==='running'
export async function unlock(gesture=true){
  if(audible())return
  if(!ctx||ctx.state==='closed'){
    if(!gesture)return
    try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
    try{init()}catch{
      // Never leave a half-built graph connected to the speakers.
      ctx?.close().catch(()=>{});ctx=null;return
    }
  }
  if(!ctx||audible())return
  // Some mobile browsers grant playback on release, not press. Retry on
  // both edges even if a previous resume is still waiting for permission.
  const audio=ctx
  if(gesture)try{
    const silence=audio.createBufferSource()
    silence.buffer=audio.createBuffer(1,16,audio.sampleRate);silence.connect(audio.destination);silence.start()
  }catch{}
  // A transient interruption (e.g. an incoming call) doesn't invalidate
  // the graph. In particular an old rejected resume must not clear a new one.
  try{await audio.resume()}catch{}
}
function init(){
  const Audio=window.AudioContext||window.webkitAudioContext
  if(!Audio)return
  try{ctx=new Audio({latencyHint:'interactive'})}catch{ctx=new Audio()}
  ctx.addEventListener('statechange',()=>{
    if(ctx?.state==='interrupted'&&!document.hidden)unlock(false)
  })
  tunnelSend=null;playing=false;previousGear=undefined;lastCrash=-1
  master=ctx.createGain();master.gain.value=0
  const comp=ctx.createDynamicsCompressor();comp.threshold.value=-11;comp.knee.value=13;comp.ratio.value=5;comp.attack.value=.003;comp.release.value=.16
  const eq=ctx.createBiquadFilter(),limiter=ctx.createDynamicsCompressor()
  eq.type='highshelf';eq.frequency.value=6200;eq.gain.value=-2
  limiter.threshold.value=-3;limiter.knee.value=0;limiter.ratio.value=20
  limiter.attack.value=.001;limiter.release.value=.09
  master.connect(eq);eq.connect(comp);comp.connect(limiter);limiter.connect(ctx.destination)
  effects=ctx.createGain();effects.connect(master)
  engine=ctx.createGain();engine.connect(master)
  updateEngine=powerUnit(ctx,engine)
  spatial=ctx.createPanner();spatial.panningModel='equalpower';spatial.refDistance=6
  remoteTone=ctx.createOscillator();remoteTone.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(9),new Float32Array([0,.31,1,.19,.43,.07,.18,0,.065])))
  remoteGain=ctx.createGain();remoteGain.gain.value=0
  remoteTone.connect(remoteGain);remoteGain.connect(spatial);spatial.connect(effects);remoteTone.start()
  const noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),samples=noise.getChannelData(0)
  foamNoise=noise
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
  function noiseBand(type,freq,q,volume=0){
    const src=ctx.createBufferSource(),gain=ctx.createGain(),band=ctx.createBiquadFilter()
    src.buffer=noise;src.loop=true;src.connect(band);band.type=type;band.frequency.value=freq;band.Q.value=q
    gain.gain.value=volume;band.connect(gain);src.start(0,Math.random()*2)
    return {gain,band}
  }
  function hiss(freq,q=1,bus=effects){
    const {gain,band}=noiseBand('bandpass',freq,q)
    gain.connect(bus);return {node:gain,level:gain.gain,pitch:band.frequency}
  }
  shoulder=shoulderAudio(ctx,effects,hiss)
  wind=hiss(310,.53);rain=hiss(3850,.86)
  road=hiss(122,.75);scrub=hiss(840,3.1);wetTyres=hiss(2180,.78)
  intake=hiss(1420,1.1,engine);overrun=hiss(410,1.67,engine)
  lift=hiss(2300,1.45,engine)
  crash=hiss(120,1);shift=hiss(190,.73)
  tools=hiss(900,1.4,eq)
  kerb=ctx.createOscillator();kerbGain=ctx.createGain();kerbGain.gain.value=0
  kerb.type='triangle';kerb.connect(kerbGain).connect(effects);kerb.start()
}

// The direct engine stays in the centre. Each ear hears the soffit, the
// near and far walls and progressively more diffuse concrete reflections.
// Build this path only on first entering the gallery, never on open courses.
function makeTunnel(){
  const send=ctx.createGain(),echo=ctx.createConvolver(),damp=ctx.createBiquadFilter()
  send.gain.value=0
  const rate=ctx.sampleRate,ir=ctx.createBuffer(2,Math.ceil(rate*1.08),rate)
  const taps=[[.023,.025,.31],[.034,.041,.43],[.049,.046,.28],[.067,.079,.24],[.102,.094,.19],[.139,.151,.115],[.191,.177,.078]]
  let seed=701
  for(let ear=0;ear<2;ear++){
    const samples=ir.getChannelData(ear)
    for(const tap of taps)samples[Math.round(tap[ear]*rate)]+=tap[2]
    // High frequencies die away faster with each bounce. Keep the total
    // reflected energy comparable across different device sample rates.
    let diffuse=0
    for(let i=Math.floor(rate*.04);i<samples.length;i++){
      const t=i/rate-.04
      seed=seed*16807%2147483647
      diffuse+=(seed/1073741824-1-diffuse)*(.5/(1+4*t))
      samples[i]+=diffuse*Math.min(1,t*26)*Math.exp(-5.9*t)*Math.sqrt(35/rate)
    }
  }
  echo.normalize=false;echo.buffer=ir
  damp.type='lowpass';damp.frequency.value=4150;damp.Q.value=.62
  // Take the send after the channel gains, including the shift transient.
  engine.connect(send)
  const gearSend=ctx.createGain()
  shift.node.connect(gearSend).connect(send)
  send.connect(echo);echo.connect(damp);damp.connect(master)
  return {level:send.gain,gear:gearSend.gain,cutoff:damp.frequency}
}
let playing=false
export function quiet(){
  if(ctx&&tools){
    tools.pitch.cancelScheduledValues(ctx.currentTime)
    tools.level.cancelScheduledValues(ctx.currentTime)
    tools.level.setTargetAtTime(0,ctx.currentTime,.006)
  }
  if(!ctx||!playing)return
  playing=false
  const t=ctx.currentTime
  shoulder.silence(t);kerbGain.gain.setTargetAtTime(0,t,.008)
  if(tunnelSend)tunnelSend.level.setTargetAtTime(0,t,.01)
  for(const bus of [wind,rain,road,scrub,wetTyres,intake,overrun]){
    bus.level.cancelScheduledValues(t);bus.level.setTargetAtTime(0,t,.009)
  }
  for(const param of [lift.level,shift.level,crash.level,remoteGain.gain]){
    param.cancelScheduledValues(t)
    param.setTargetAtTime(0,t,.006)
  }
  master.gain.cancelScheduledValues(t);master.gain.setValueAtTime(master.gain.value,t);master.gain.linearRampToValueAtTime(0,t+.015)
  previousGear=undefined
}
// Route the gantry signal through the existing mute, pause and SFX gains.
export function signalSound(light,mix){
  if(!playing||!audible()||mix.muted||document.hidden)return
  const t=ctx.currentTime,osc=ctx.createOscillator(),gain=ctx.createGain()
  const release=light===6?.16:.077
  osc.frequency.value=light===6?1030:760
  gain.gain.setValueAtTime(0,t)
  gain.gain.linearRampToValueAtTime(.088,t+.005)
  gain.gain.exponentialRampToValueAtTime(.0001,t+release)
  osc.connect(gain);gain.connect(effects)
  osc.onended=()=>{osc.disconnect();gain.disconnect()}
  osc.start(t);osc.stop(t+release)
}
// Short pneumatic bursts follow the jack, wheel nuts and release. Schedule
// on the audio clock so the ratchet cadence survives slow rendering.
export function pitSounds(duration,progress,mix){
  if(!audible()||mix.muted)return
  const {level,pitch}=tools,t=ctx.currentTime,volume=(mix.volume??1)*(mix.sfx??1)
  for(const [phase,freq,count] of [[.14,230,2],[.205,1540,7],[.69,1240,7],[.845,170,2]]){
    for(let i=0;i<count;i++){
      const when=t+serviceCue(duration,phase)-duration*progress+i*Math.min(.022,duration*.012)
      if(when<t)continue
      pitch.setValueAtTime(freq*(1+i*.09),when)
      level.setValueAtTime(.001,when)
      level.linearRampToValueAtTime(volume*(count===2?.67:.245),when+.002)
      level.setTargetAtTime(0,when+.005,i===count-1?.027:.005)
    }
  }
}
// A single spatial voice follows the nearest rival to bound the mix in a pack.
export function rival(lateral,along,speed,relative){
  if(!playing||!audible())return
  const t=ctx.currentTime,d=Math.hypot(lateral,along)
  remoteGain.gain.setTargetAtTime(d<70?.048*(1-d/70):0,t,.045)
  if(d>=70)return
  const radial=relative*along/Math.max(1,d)
  remoteTone.frequency.setTargetAtTime((106+Math.min(1,Math.abs(speed)/72)*181)*343/(343+Math.max(-145,Math.min(145,radial))),t,.04)
  spatial.positionX.setTargetAtTime(lateral,t,.04)
  spatial.positionZ.setTargetAtTime(-along,t,.04)
}
// A hollow slap, several short fibre snaps, then a thin trailing air sound.
export function foamSound({speed,side}){
  if(!audible()||!foamNoise)return
  const now=ctx.currentTime,level=Math.min(1,speed/48)
  const pan=ctx.createStereoPanner();pan.connect(effects)
  pan.pan.setValueAtTime(side*.18,now);pan.pan.linearRampToValueAtTime(side*.83,now+.2)
  for(const [offset,hz,gain,duration] of [[0,355,1.44,.072],[.008,2240,.45,.021],[.027,3700,.29,.034],[.049,1590,.28,.025],[.06,880,.18,.24]]){
    const t=now+offset,src=ctx.createBufferSource(),band=ctx.createBiquadFilter(),amp=ctx.createGain()
    src.buffer=foamNoise;band.type='bandpass';band.Q.value=.82
    band.frequency.setValueAtTime(hz,t);band.frequency.exponentialRampToValueAtTime(hz*.46,t+duration)
    amp.gain.setValueAtTime(0,t);amp.gain.linearRampToValueAtTime(gain*level,t+.002)
    amp.gain.exponentialRampToValueAtTime(.0001,t+duration)
    src.connect(band).connect(amp).connect(pan);src.start(t,Math.random(),duration)
    if(offset===.06)src.onended=()=>pan.disconnect()
  }
}
export function motor(car,env,tunnel=0,mix={},revving=false){
  if(car.service||document.hidden){quiet();return}
  if(!audible())return
  const t=ctx.currentTime,v=Math.abs(car.speed),pedal=car.gas
  const set=(param,value,time=.024)=>param.setTargetAtTime(value,t,time)
  const fresh=!playing
  if(fresh){
    playing=true
    master.gain.cancelScheduledValues(t)
    previousGas=pedal
  }
  set(master.gain,mix.muted?0:.83*(mix.volume??1),.012)
  // The clutch opens at rest, the engine doesn't stop. Ease smoothly from
  // the quieter idle into free revs, then bring in the road as we launch.
  const idle=1-Math.min(1,Math.max(pedal*2,v/3,(car.rpm-3800)/1800))
  set(effects.gain,mix.sfx??1)
  set(engine.gain,(mix.engine??1)*(revving?.78:1)*(1-.56*idle),.032)
  const change=revving||previousGear===undefined?0:Math.sign(car.gear-previousGear)
  updateEngine(car,mix.camera,change,fresh)
  if(car.hit&&t-lastCrash>.3){
    lastCrash=t
    set(crash.pitch,car.wall===1?640:car.wall===2?85:162)
    crash.level.cancelScheduledValues(t)
    set(crash.level,car.hit*2,.003)
    crash.level.setTargetAtTime(0,t+.025,.073)
    car.hit=0
  }
  if(tunnel>0&&!tunnelSend)tunnelSend=makeTunnel()
  // Fade the input, not the return: the last shift rings out past the exit.
  if(tunnelSend){
    set(tunnelSend.cutoff,3100+1050*tunnel+v*8,.087)
    set(tunnelSend.level,.75*tunnel*(mix.camera==='cockpit'?.84:1),.055)
    set(tunnelSend.gear,mix.sfx??1)
  }
  if(change){
    const down=change<0
    set(shift.pitch,down?280:159,.008)
    shift.level.cancelScheduledValues(t)
    set(shift.level,down?.68:.92,.002)
    shift.level.setTargetAtTime(0,t+.012,.024)
  }
  previousGear=revving?undefined:car.gear

  // A short release of boost when lifting at speed, and an induction
  // rasp that follows the air flow instead of a constant noise floor.
  const fast=Math.min(1,v/90)
  if(previousGas>.55&&pedal<=.55&&v>20){
    lift.level.cancelScheduledValues(t)
    set(lift.level,.13*fast,.009)
    lift.level.setTargetAtTime(0,t+.048,.08)
  }
  previousGas=pedal
  const inside=mix.camera==='cockpit'
  set(wind.pitch,(inside?238:395)+v*3.1,.081)
  set(wind.level,(fast*fast+.47*(env?.snowRate||0)*(env?.wind||0))*(inside?.112:.157)*(1-.67*tunnel),.075)
  set(rain.level,(env?.rain||0)*(1-.97*tunnel)*(.032+.041*fast),.092)
  set(intake.pitch,650+car.rpm*.115)
  set(intake.level,(.025+.115*pedal*pedal)*(.46+.54*fast))
  set(overrun.pitch,180+car.rpm*.043)
  set(overrun.level,(1-pedal)*Math.min(v/32,1)*(.12+.13*car.brake))
  const rolling=car.air&&!car.air.settling?0:1
  const onKerb=shoulder.update(car,v*rolling,env?.wet||0,set,inside)
  set(road.pitch,112+v*.3)
  set(road.level,(.016*Math.min(1,v/3)+fast*.071+car.impact*.6)*rolling,.028)
  set(kerb.frequency,Math.max(22,v*1.55),.01)
  set(kerbGain.gain,onKerb*.22*Math.min(1,v/22),.009)
  set(scrub.pitch,460+v*4.9)
  set(scrub.level,rolling*(Math.max(0,car.skid-.12)*.48+car.lockSmoke*.25))
  set(wetTyres.pitch,1250+v*17)
  set(wetTyres.level,rolling*(env?.wet||0)*fast*(.08+.09*(env?.rain||0))*(1-.95*tunnel),.055)

}

if(typeof window!=='undefined')window.addEventListener('pagehide',e=>{if(!e.persisted)ctx?.close()})
