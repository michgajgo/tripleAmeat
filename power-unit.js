// Six firings per two revolutions. Generate several hundred cycles once,
// then let Web Audio resample both load states on the same crank clock.
const referenceRPM=10000
const sampleRate=48000
export const firingHz=rpm=>rpm/60*3
const firingInterval=sampleRate/firingHz(referenceRPM)

// Estimate torque at the contact patch including drag at steady top speed.
// Filtering and boost decay live on the audio clock, independent of render FPS.
export function torqueDemand(car){
  const drag=.43+.00102*car.speed*car.speed
  const tractive=Math.max(0,car.accel+drag)
  return Math.min(1,car.gas*(.35+.65*Math.min(1,tractive/10))*(1-.64*car.brake))
}
const cylinders=[1,.89,1.05,.84,.97,.92]
const lengths=[0,7,2,6,-2,9]

function pressureWave(coast){
  const wave=new Float32Array(240)
  for(let i=0;i<wave.length;i++){
    const ms=i*1000/sampleRate
    const opening=1-Math.exp(-ms*43)
    // The positive blowdown pulse is followed by a rarefaction and a
    // decaying pressure wave returning from the exhaust collector.
    const pulse=1.6*Math.exp(-ms*5.8)-.49*Math.exp(-ms*1.54)
    const collector=Math.sin(ms*(coast?4.15:5.55))*Math.exp(-ms*1.17)
    const edge=Math.sin(ms*14.4)*Math.exp(-ms*2.2)
    wave[i]=opening*(pulse+.57*collector+(coast?.12:.31)*edge)
  }
  return wave
}

function makeCombustion(coast){
  const firings=256*cylinders.length
  const size=firings*firingInterval
  const left=new Float32Array(size),right=new Float32Array(size)
  const wave=pressureWave(coast)
  let flutter=0
  for(let n=0;n<firings;n++){
    const cylinder=n%6,bank=n%2
    flutter=flutter*.86+(Math.random()-.5)*(coast?3:1.4)
    const jitter=(Math.random()-.5)*(coast?7:2.4)
    const start=Math.round(n*firingInterval+lengths[cylinder]+flutter+jitter)+size
    const strength=cylinders[cylinder]*(coast?.26+.95*Math.random():.86+.28*Math.random())
    const near=bank?left:right,far=bank?right:left
    // Slight differences in runner length and a short crossfeed give the
    // banks width without losing the firing rhythm on a mono speaker.
    const echo=bank?53:45
    let turbulence=0
    for(let j=0;j<wave.length;j++){
      const i=start+j
      turbulence=.67*turbulence+.33*(Math.random()*2-1)
      const pressure=strength*wave[j]*(1+turbulence*(coast?.82:.54))
      near[i%size]+=pressure
      far[(i+5)%size]+=pressure*.72
      near[(i+echo)%size]-=pressure*.33
      far[(i+echo+9)%size]-=pressure*.23
    }
  }
  // Periodic low-pass before pitch conversion. Keep loop boundaries seamless.
  for(const data of [left,right]){
    const tmp=data.slice()
    for(let i=0;i<size;i++)data[i]=.25*(tmp[(i+size-1)%size]+2*tmp[i]+tmp[(i+1)%size])
  }
  return [left,right]
}

// Prepare PCM during circuit loading. Only the Web Audio graph needs to
// wait for a user gesture, which can be the first press of the throttle.
let samples,recording
export function preparePowerUnit(){
  samples??=[makeCombustion(false),makeCombustion(true)]
  // 2.4 s of the supplied onboard take, between shifts. Resampled in
  // crank angle to 190 Hz, with an integer-cycle crossfade at the seam.
  // The road-speed whine is removed here and driven separately below.
  recording??=fetch(new URL('./onboard-load.wav',import.meta.url))
    .then(r=>r.ok?r.arrayBuffer():null).catch(()=>null)
}

export function powerUnit(ctx,output){
  const exhaust=ctx.createGain()
  const body=ctx.createBiquadFilter()
  body.type='peaking';body.frequency.value=295;body.Q.value=1.4;body.gain.value=5
  const collector=ctx.createBiquadFilter()
  collector.type='peaking';collector.frequency.value=1620;collector.Q.value=1.2;collector.gain.value=3
  const highPass=ctx.createBiquadFilter()
  highPass.type='highpass';highPass.frequency.value=57
  const tone=ctx.createBiquadFilter()
  tone.type='lowpass';tone.Q.value=-2
  const cut=ctx.createGain(),synth=ctx.createGain(),mic=ctx.createGain()
  synth.connect(cut);mic.connect(cut);cut.connect(output)
  exhaust.connect(highPass).connect(body).connect(collector).connect(tone).connect(synth)
  const onLoad=ctx.createGain(),offLoad=ctx.createGain()
  onLoad.gain.value=offLoad.gain.value=0
  onLoad.connect(exhaust);offLoad.connect(exhaust)

  function bank(channels,gain){
    const buffer=ctx.createBuffer(2,channels[0].length,sampleRate)
    channels.forEach((data,i)=>buffer.copyToChannel(data,i))
    const src=ctx.createBufferSource()
    src.buffer=buffer;src.loop=true;src.connect(gain)
    return src
  }
  preparePowerUnit()
  const power=bank(samples[0],onLoad)
  const coast=bank(samples[1],offLoad)
  samples=null
  const now=ctx.currentTime
  power.start(now);coast.start(now)
  let take
  mic.gain.value=0
  recording.then(async bytes=>{
    if(!bytes)return
    const buffer=await ctx.decodeAudioData(bytes.slice(0))
    if(ctx.state==='closed')return
    take=ctx.createBufferSource();take.buffer=buffer;take.loop=true
    take.connect(mic);take.start()
  }).catch(()=>{take=null}) // The generated banks cover an uncached/offline start.

  // Order 1.5 is the pulse rate of one bank. The higher orders are the
  // inlet and transmission, carried much more strongly through the cockpit.
  const drive=ctx.createOscillator(),driveGain=ctx.createGain()
  const weights=new Float32Array(21)
  weights[1]=.065;weights[2]=.079;weights[4]=.036;weights[7]=.018
  weights[9]=.012;weights[13]=.008;weights[16]=.006;weights[20]=.004
  drive.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(weights.length),weights,{disableNormalization:true}))
  driveGain.gain.value=0
  drive.connect(driveGain).connect(synth);drive.start()
  const turbo=ctx.createOscillator(),spool=ctx.createGain()
  spool.gain.value=0
  turbo.connect(spool).connect(output);turbo.start()

  const gearbox=ctx.createOscillator(),meshGain=ctx.createGain()
  const teeth=new Float32Array([0,1,.21,.065])
  gearbox.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(4),teeth))
  meshGain.gain.value=0
  gearbox.connect(meshGain).connect(synth);gearbox.start()
  let boost=0,last=now
  function update(car,camera,change,fresh){
    const t=ctx.currentTime,gas=car.gas,rpm=car.rpm
    const speed=Math.min(1,Math.abs(car.speed)/96)
    const cockpit=camera==='cockpit',behind=camera==='chase'
    const target=(param,value,tau=.024)=>param.setTargetAtTime(value,t,tau)
    const follow=fresh?.002:car.shift>0?.009:.014
    const ratio=rpm/referenceRPM,load=torqueDemand(car)
    // Keep the low-speed firing pulses and the overrun. Cross into the
    // microphone at high revs, including free revs on the starting grid.
    const high=Math.min(1,Math.max(0,(rpm-5400)/4700))
    const blend=take?high*high*(3-2*high)*gas*(cockpit?.96:behind?.38:.76):0
    if(take){
      const hz=rpm/60-Math.min(12,Math.max(0,(12600-rpm)*.016))
      target(take.playbackRate,hz/190,follow)
      target(mic.gain,blend*(.91+.12*load),.022)
      target(synth.gain,(.53+.24*high)*(1-.94*blend),.022)
    }
    const pressure=load*Math.min(1,ratio*ratio)
    if(fresh)boost=0
    boost+=(pressure-boost)*-Math.expm1(-Math.min(.1,t-last)/(pressure>boost?.19:.36))
    last=t
    const mesh=16+Math.min(8,Math.abs(car.gear))
    target(gearbox.frequency,Math.min(ctx.sampleRate*.144,mesh*rpm/60),.029)
    target(meshGain.gain,(cockpit?.022:.008)*speed*(.41+.59*load+.45*car.brake),.035)
    target(collector.frequency,1150+460*ratio+245*load,.045)
    target(collector.gain,1.4+2.9*load,.04)
    target(power.playbackRate,ratio,follow)
    target(coast.playbackRate,ratio,follow)
    target(drive.frequency,rpm/40,follow)
    target(driveGain.gain,(cockpit?1:.55)*(.45+speed*.55+car.brake*.18))
    target(turbo.frequency,1750+Math.min(2300,Math.abs(car.speed)*27.8)+95*boost+Math.sin(34*t)*boost*3,.051)
    target(spool.gain,(.013+.023*blend)*boost*(.51+.49*speed),.075)
    target(tone.frequency,(cockpit?3450:4400)+load*2990+speed*1050,.035)
    target(onLoad.gain,(.1+.27*gas+.61*load)*(behind?1.1:.9),.016)
    target(offLoad.gain,(.125+.43*(1-load)+car.brake*.11),.025)
    // Schedule the interruption on the audio clock so the whole shift
    // is audible even if the graphics thread skips a frame.
    if(fresh||change){
      cut.gain.cancelScheduledValues(t)
      cut.gain.setValueAtTime(1,t)
      if(change>0){
        cut.gain.linearRampToValueAtTime(.23,t+.007)
        cut.gain.setTargetAtTime(1,t+.038,.018)
      }else if(change<0){
        cut.gain.linearRampToValueAtTime(1.27,t+.014)
        cut.gain.setTargetAtTime(1,t+.055,.025)
      }
      for(const source of [power,coast,drive]){
        source.detune.cancelScheduledValues(t)
        source.detune.setValueAtTime(0,t)
        if(change<0){
          source.detune.linearRampToValueAtTime(106,t+.022)
          source.detune.setTargetAtTime(0,t+.036,.022)
        }
      }
    }
  }
  return update
}
