// Synthesis only. Both exhaust banks, gear mesh and intake follow crank speed;
// road, shift and slip noise have independent envelopes.
let spatial,remoteGain,remoteTone
let effects,whistle,boost,crash,lastCrash=-1
let ctx,master,load,road,filter,tones,intake,scrub,shift,previousGear,overrun,tunnelSend
export const audible=()=>ctx?.state==='running'
export async function unlock(){
  try{
    try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
    if(!ctx||ctx.state==='closed')init()
    if(!ctx)return
    // Unlock on the input event itself, before any asynchronous graphics or network work.
    if(!audible()){
      const silence=ctx.createBufferSource()
      silence.buffer=ctx.createBuffer(1,16,ctx.sampleRate);silence.connect(ctx.destination);silence.start()
      await ctx.resume()
    }
  }catch{ctx=null}
}
function init(){
  const Audio=window.AudioContext||window.webkitAudioContext
  if(!Audio)return
  ctx=new Audio({latencyHint:'interactive'})
  tunnelSend=null
  master=ctx.createGain();master.gain.value=0
  const comp=ctx.createDynamicsCompressor();comp.threshold.value=-11;comp.knee.value=13;comp.ratio.value=5;comp.attack.value=.003;comp.release.value=.16
  const eq=ctx.createBiquadFilter(),limiter=ctx.createDynamicsCompressor()
  eq.type='highshelf';eq.frequency.value=6200;eq.gain.value=-2
  limiter.threshold.value=-3;limiter.knee.value=0;limiter.ratio.value=20
  limiter.attack.value=.001;limiter.release.value=.09
  master.connect(eq);eq.connect(comp);comp.connect(limiter);limiter.connect(ctx.destination)
  effects=ctx.createGain();effects.connect(master)
  spatial=ctx.createPanner();spatial.panningModel='equalpower';spatial.refDistance=6
  remoteTone=ctx.createOscillator();remoteTone.type='triangle'
  remoteGain=ctx.createGain();remoteGain.gain.value=0
  remoteTone.connect(remoteGain);remoteGain.connect(spatial);spatial.connect(effects);remoteTone.start()
  whistle=ctx.createOscillator();boost=ctx.createGain();boost.gain.value=0
  whistle.connect(boost);boost.connect(master);whistle.start()
  filter=ctx.createBiquadFilter();filter.type='lowpass';filter.Q.value=.68;filter.connect(master)
  load=ctx.createGain();load.connect(filter)
  const noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),samples=noise.getChannelData(0)
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
  function noiseBand(type,freq,q,volume=0){
    const src=ctx.createBufferSource(),gain=ctx.createGain(),band=ctx.createBiquadFilter()
    src.buffer=noise;src.loop=true;src.connect(band);band.type=type;band.frequency.value=freq;band.Q.value=q
    gain.gain.value=volume;band.connect(gain);src.start(0,Math.random()*2)
    return {gain,band}
  }
  // Small combustion fluctuations break up otherwise perfect tones.
  const cycle=noiseBand('lowpass',73,.65,31)
  function voice(multiple,harmonics,pan,detune){
    const osc=ctx.createOscillator(),a=new Float32Array(40),b=new Float32Array(40)
    for(const [key,amplitude] of Object.entries(harmonics)){
      const i=Number(key),phase=Math.sin(i*3.83)*2.33
      a[i]=Math.cos(phase)*amplitude;b[i]=Math.sin(phase)*amplitude
    }
    osc.setPeriodicWave(ctx.createPeriodicWave(a,b,{disableNormalization:true}))
    osc.detune.value=detune;cycle.gain.connect(osc.detune)
    const level=ctx.createGain();osc.connect(level)
    if(ctx.createStereoPanner){const p=ctx.createStereoPanner();p.pan.value=pan;level.connect(p);p.connect(load)}
    else level.connect(load)
    osc.start();return {osc,multiple,gain:level.gain}
  }
  tones=[
    voice(1,{1:.201,2:.145,3:.037,4:.067,5:.093,6:.035,7:.028,8:.065,9:.024,10:.027,11:.021,12:.016,14:.009,17:.012},-.13,0),
    voice(.5,{1:.109,2:.04,3:.048,4:.063,5:.025,6:.031,7:.021,8:.034,9:.015,10:.018,12:.042,14:.023,16:.024,19:.021},.19,2),
    voice(1/3,{2:.053,4:.023,5:.017,10:.028,11:.015,16:.028,17:.029,20:.02,23:.016,25:.02,29:.016,31:.011,38:.008},.1,-2),
    voice(2,{1:.064,2:.029,3:.012,5:.006,7:.003},-.08,4)
  ]
  function hiss(freq,q=1){
    const {gain,band}=noiseBand('bandpass',freq,q)
    gain.connect(effects);return {node:gain,level:gain.gain,pitch:band.frequency}
  }
  road=hiss(122,.75);intake=hiss(1420,1.55);scrub=hiss(840,3.1)
  crash=hiss(120,1);shift=hiss(190,.73);overrun=hiss(410,1.67)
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
  damp.type='lowpass';damp.frequency.value=4900;damp.Q.value=.62
  for(const source of [filter,intake.node,shift.node,overrun.node])source.connect(send)
  send.connect(echo);echo.connect(damp);damp.connect(master)
  return send.gain
}
let playing=false
export function quiet(){
  if(!ctx||!playing)return
  playing=false
  const t=ctx.currentTime
  if(tunnelSend)tunnelSend.setTargetAtTime(0,t,.01)
  master.gain.cancelScheduledValues(t);master.gain.setValueAtTime(master.gain.value,t);master.gain.linearRampToValueAtTime(0,t+.015)
  previousGear=undefined
}
// A single spatial voice follows the nearest rival to bound the mix in a pack.
export function rival(lateral,along,speed,relative){
  if(!playing||!audible())return
  const t=ctx.currentTime,d=Math.hypot(lateral,along)
  remoteGain.gain.setTargetAtTime(d<70?.048*(1-d/70):0,t,.045)
  if(d>=70)return
  const radial=relative*along/Math.max(1,d)
  remoteTone.frequency.setTargetAtTime((145+Math.abs(speed)*2.1)*343/(343+radial),t,.04)
  spatial.positionX.setTargetAtTime(lateral,t,.04)
  spatial.positionZ.setTargetAtTime(-along,t,.04)
}
export function motor(car,env,tunnel=0,mix={}){
  if(car.release||car.service||Math.abs(car.speed)<.05){quiet();return}
  if(!audible())return
  const t=ctx.currentTime,v=Math.abs(car.speed),pedal=car.gas
  // Around 250–275 Hz under load, with a second peak an octave above it.
  const rate=car.rpm/40*(1+.0017*Math.sin(t*45)+.004*(1-pedal)*Math.sin(t*27))
  const set=(param,value,time=.024)=>param.setTargetAtTime(value,t,time)
  if(!playing){playing=true;master.gain.cancelScheduledValues(t);}
  set(master.gain,mix.muted?0:.78*(mix.volume??1))
  set(effects.gain,mix.sfx??1)
  set(whistle.frequency,650+rate*4.5)
  set(boost.gain,.005*pedal*Math.min(1,v/60)*(mix.engine??1))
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
  if(tunnelSend)set(tunnelSend,.91*tunnel,.033)
  if(previousGear!==undefined&&previousGear!==car.gear){
    const down=previousGear>car.gear
    set(shift.pitch,down?240:129,.009)
    if(down){
      for(const {osc,multiple} of tones){
        osc.detune.cancelScheduledValues(t)
        osc.detune.setTargetAtTime(125+multiple*22,t,.012)
        osc.detune.setTargetAtTime(0,t+.046,.035)
      }
    }
    // Soften the cut and let the short shift transient finish even on slow frames.
    shift.level.cancelScheduledValues(t)
    set(shift.level,down?.46:.54,.003)
    shift.level.setTargetAtTime(0,t+.013,.027)
  }
  previousGear=car.gear
  for(const {osc,multiple} of tones)set(osc.frequency,rate*multiple,car.shift>0?.029:.018)
  set(tones[1].gain,.83+.25*(1-pedal))
  set(tones[2].gain,.23+pedal*.76+Number(car.gear<0)*.36)
  const cut=car.shift>.041
  set(filter.frequency,870+rate*4.8+pedal*(cut?950:2600),.038)
  set(load.gain,(mix.engine??1)*(.43+pedal*.5)*(cut?.43:1),cut?.009:.034)
  set(intake.pitch,rate*2.2);set(intake.level,.028*pedal*pedal)
  // Only moving, loaded parts contribute. No continuous broadband wind bed.
  set(tones[3].gain,(.18+.3*pedal)*Math.min(1,v/26),.043)
  set(road.pitch,car.kerb?74+v*1.4:car.gravel?810+v*4:car.rough?225+v:112+v*.3)
  set(road.level,.014+v*(.00065+.0009*(env?.wet||0))+(car.kerb?.39*(.7+.3*Math.sin(car.s*3.14)):0)+(car.rough&&!car.kerb?.42:0)+car.impact*.6,.028)
  set(scrub.pitch,460+v*4.9);set(scrub.level,Math.max(0,car.skid-.12)*.48+car.lockSmoke*.25)
  set(overrun.pitch,255+rate*.83);set(overrun.level,(1-pedal)*Math.min(v/35,1)*(.08+.09*car.brake),.042)
}

if(typeof window!=='undefined')window.addEventListener('pagehide',e=>{if(!e.persisted)ctx?.close()})
