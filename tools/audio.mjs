// Render the actual engine graph, stepped on a 60 Hz control clock.
// No system output or microphone. Serve the bundle with a real asset base.
import {build} from 'vite'
import {createRequire} from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const dir=process.argv[2]||'dist/audio'
fs.mkdirSync(dir,{recursive:true})
const built=await build({configFile:false,logLevel:'error',build:{write:false,lib:{entry:'engine.js',formats:['iife'],name:'sound'}}})
const {output}=Array.isArray(built)?built[0]:built
const browser=await chromium.launch({channel:process.env.BROWSER||'msedge',headless:true})
try{
  const page=await browser.newPage()
  await page.route('https://mix.test/sound.js',r=>r.fulfill({contentType:'application/javascript',body:output[0].code}))
  await page.addScriptTag({url:'https://mix.test/sound.js'})
  const data=await page.evaluate(async()=>{
    const rate=48000,duration=12,ctx=new OfflineAudioContext(2,rate*duration,rate)
    let seed=180121
    Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
    // OfflineAudioContext suspends between blocks. The graph's audible()
    // guard normally sees 'running' during these control callbacks.
    let decoded=false
    const proxy=new Proxy(ctx,{get(target,name){
      if(name==='decodeAudioData')return async bytes=>{
        const pcm=await target.decodeAudioData(bytes)
        decoded=pcm.numberOfChannels===2&&pcm.duration>2
        return pcm
      }
      if(name==='state')return 'running'
      const value=target[name]
      return typeof value==='function'?value.bind(target):value
    }})
    let opens=0
    window.AudioContext=function(){opens++;return proxy}
    await sound.unlock();await sound.unlock()
    const suspensions=Array.from({length:duration*60-1},(_,i)=>ctx.suspend((i+1)/60))
    const rendered=ctx.startRendering()
    for(const event of suspensions){
      await event
      const t=ctx.currentTime
      const s=t-.65,up=s<6.4
      const speed=Math.max(0,up?s*13:83.2-(s-6.4)*16)
      const gear=Math.min(6,Math.floor(speed/15)+1)
      const rpm=gear===1?3800+speed*537:8100+speed%15*268
      const camera=t<5?'cockpit':'chase'
      const car={rpm,gear,gas:+(up&&s>=0),accel:s<0?0:up?13:-16,speed,brake:up?0:.5,shift:0,skid:0,impact:0,lockSmoke:0,release:t<.65}
      // A right-side brush, then grass, gravel and a loaded kerb crossing.
      Object.assign(car,{s:t>3.6&&t<4.2?2180:t>4.2&&t<4.9?240:1460,
        x:t<2.1||t>4.9?0:t<2.5?5.88:t<4.2?10:6.6,yaw:0,condition:{broken:0}})
      const tunnel=Math.max(0,Math.min(1,(t-5.5)*4,(9.4-t)*4))
      if(t>=10.4&&t<11.15)sound.quiet()
      else{
        sound.motor(car,{rain:t>8?.65:0,wet:t>8?.7:0},tunnel,{camera,volume:.81,engine:1,sfx:1,muted:t>=11.5})
        sound.rival(3,(t-4)*16,49,16)
      }
      await ctx.resume()
    }
    const buffer=await rendered
    const pcm=new Int16Array(2*buffer.length)
    let peak=0,idle=0,paused=0,resumed=0,muted=0,energy=0,clip=0,stereo=0
    for(let ear=0;ear<2;ear++){
      const samples=buffer.getChannelData(ear)
      for(let i=0;i<samples.length;i++){
        const v=samples[i],a=Math.abs(v)
        if(i>.2*rate&&i<.6*rate)idle=Math.max(idle,a)
        if(i>10.7*rate&&i<11.1*rate)paused=Math.max(paused,a)
        if(i>11.3*rate&&i<11.5*rate)resumed=Math.max(resumed,a)
        if(i>11.85*rate)muted=Math.max(muted,a)
        if(!Number.isFinite(v)||a>=1)clip++
        peak=Math.max(peak,a);energy+=a*a
        if(ear===1)stereo+=Math.abs(v-buffer.getChannelData(0)[i])
        pcm[i*2+ear]=Math.round(Math.max(-1,Math.min(1,v))*32767)
      }
    }
    let binary=''
    const bytes=new Uint8Array(pcm.buffer)
    for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384))
    return {audio:btoa(binary),stats:{opens,decoded,rate,peak,idle,paused,resumed,muted,clip,stereo:stereo/buffer.length,rms:Math.sqrt(energy/pcm.length)}}
  })
  const {stats}=data
  console.log(stats)
  fs.writeFileSync(path.join(dir,'audio.json'),JSON.stringify(stats,null,2))
  assert.equal(stats.opens,1)
  assert.ok(stats.decoded)
  assert.ok(stats.idle>.01&&stats.idle<stats.peak&&stats.resumed>.01)
  assert.ok(stats.paused<.00001&&stats.muted<.00001)
  assert.ok(stats.rms>.015&&stats.stereo>.001)
  assert.equal(stats.clip,0)
  const raw=Buffer.from(data.audio,'base64'),header=Buffer.alloc(44)
  header.write('RIFF');header.writeUInt32LE(36+raw.length,4);header.write('WAVEfmt ',8)
  header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(2,22)
  header.writeUInt32LE(stats.rate,24);header.writeUInt32LE(stats.rate*4,28)
  header.writeUInt16LE(4,32);header.writeUInt16LE(16,34);header.write('data',36)
  header.writeUInt32LE(raw.length,40)
  fs.writeFileSync(path.join(dir,'V6.wav'),Buffer.concat([header,raw]))
}finally{await browser.close()}
