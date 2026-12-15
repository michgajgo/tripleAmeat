// Engine harmonics, wind, road rumble and gear-cut envelope share a single audio context.
let ctx,master,load,wind,road,filter,tones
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
  ctx.onstatechange=()=>document.dispatchEvent(new Event('motorstate'))
  master=ctx.createGain();master.gain.value=0
  const comp=ctx.createDynamicsCompressor();comp.threshold.value=-15;comp.ratio.value=5;comp.attack.value=.004;comp.release.value=.15
  comp.connect(ctx.destination);master.connect(comp)
  filter=ctx.createBiquadFilter();filter.type='lowpass';filter.Q.value=1.15;filter.connect(master)
  load=ctx.createGain();load.connect(filter)
  tones=[.5,1,1.5,3,6,9,12,15,18].map((mul,i)=>{
    const osc=ctx.createOscillator(),g=ctx.createGain()
    osc.type=i===3?'triangle':i===2?'sawtooth':'sine';g.gain.value=[.14,.22,.105,.38,.24,.17,.08,.048,.04][i]
    osc.connect(g);g.connect(load);osc.start();return {osc,mul}
  })
  const noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),data=noise.getChannelData(0)
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
  function hiss(freq){
    const source=ctx.createBufferSource(),g=ctx.createGain(),f=ctx.createBiquadFilter()
    source.buffer=noise;source.loop=true;source.connect(f);f.type='bandpass';f.frequency.value=freq;f.connect(g);g.connect(master);source.start();return g
  }
  wind=hiss(1170);road=hiss(104)
}
export function quiet(){if(ctx)master.gain.setTargetAtTime(0,ctx.currentTime,.014)}
export function motor(car,on){
  if(!audible())return
  const t=ctx.currentTime,rate=car.rpm/60*(1+.015*Math.sin(t*26)*(1-car.gas))
  master.gain.setTargetAtTime(on?.71:0,t,.018)
  for(const {osc,mul} of tones)osc.frequency.setTargetAtTime(rate*mul*(1+.0025*Math.sin(t*73)),t,.012)
  filter.frequency.setTargetAtTime(780+rate*5+car.gas*2200,t,.033)
  load.gain.setTargetAtTime((.58+.39*car.gas)*(car.shift>.033?.29:1),t,.015)
  wind.gain.setTargetAtTime(.006+car.speed*.0035,t,.05)
  road.gain.setTargetAtTime(.08+car.speed*.006+(car.rough?1.8:0)+(car.impact>0?2:0),t,.021)
}
