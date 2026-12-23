// Cost of every render pass at the iPad Air 11" drawing buffer, on the code
// path a hardware GPU takes. Synchronised with a one-pixel read after each
// pass. On a software renderer only the ratio between passes is meaningful.
//   node tools/pass-bench.mjs reports/passes [frames]
//   TRACK=spa,monaco QUALITY=high VIEW=cockpit,chase SKY=clear,storm,snowHeavy
//   SIZE=1180x820 DPR=2 (smaller is quicker) LOSSLESS=1 (PNG, to compare pixels)
import {build,preview} from 'vite'
import config from '../vite.config.js'
import fs from 'node:fs'
import path from 'node:path'
import {createRequire} from 'node:module'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const [dest='reports/passes',frames='4']=process.argv.slice(2)
fs.mkdirSync(dest,{recursive:true})
const quality=process.env.QUALITY||'high'
const probes={name:'pass-probe',enforce:'pre',transform(code,id){
  const patch=(a,b)=>{if(!code.includes(a))throw Error('Missing probe '+a);code=code.replace(a,b)}
  if(id.endsWith('/main.js'))patch('start();await game.firstFrame();',`if(window.setup.ai){solo={level:1,laps:3};tower.hidden=false}
    start();await game.firstFrame();window.readyMs=performance.now();`)
  else if(id.endsWith('/game.js')){
    // Same branches as a hardware GPU, whatever this machine has.
    patch(/const software=.*/.exec(code)[0],'const software=false')
    patch('const conditions=createConditions()',`const conditions=createConditions()
    const pixel=new Uint8Array(4),passes={};let mark=0,seen=[0,0]
    renderer.info.autoReset=false
    const split=name=>{
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
      const now=performance.now(),r=renderer.info.render,p=passes[name]??={ms:0,calls:0,triangles:0,runs:0}
      if(name!=='idle'){p.ms+=now-mark;p.calls+=r.calls-seen[0];p.triangles+=r.triangles-seen[1];p.runs++}
      seen=[r.calls,r.triangles];mark=performance.now()
    }
    const shadows=renderer.shadowMap.render
    renderer.shadowMap.render=(...args)=>{
      const draw=()=>shadows.apply(renderer.shadowMap,args)
      if(!renderer.shadowMap.needsUpdate||!args[0].length)return draw()
      split('scene');passes.scene.runs--;draw();split('shadow')
    }
    window.runPasses=async(weather,night,view,pos,count)=>{
      const sky=createConditions({weather,time:night?.02:.5})
      for(let i=0;i<400;i++)sky.advance(.1)
      conditions.applySnapshot(sky.snapshot());atmosphere.clear()
      options.camera=view;c.s=prevS=pos;c.x=prevX=0;c.speed=80;drivingView=null
      const until=performance.now()+30000
      do{chunks(pos,5,false,0,0,80);await new Promise(r=>setTimeout(r,32))}while(!chunks.streamed()&&performance.now()<until)
      const cpu=[]
      for(let i=-3;i<count;i++){
        c.s=prevS=c.s+80/60;c.speed=80
        if(!i){for(const k in passes)delete passes[k]}
        renderer.info.reset();seen=[0,0];split('idle')
        window.now60=(window.now60??performance.now())+1000/60
        const start=performance.now();dirty=true;draw(1/60)
        if(i>=0)cpu.push(performance.now()-start)
      }
      delete passes.idle
      for(const p of Object.values(passes)){p.ms/=count;p.calls/=count;p.triangles/=count;p.every=count/p.runs;delete p.runs}
      return {size:[gl.drawingBufferWidth,gl.drawingBufferHeight],total:cpu.reduce((a,b)=>a+b)/count,passes,png:renderer.domElement.toDataURL(window.setup.lossless?'image/png':'image/webp',.8)}
    }`)
    patch('if(!frameRate.allow(stamp))','if(window.readyMs)return;if(!frameRate.allow(stamp))')
    code=code.replace(/(\n\s*)(if\(settle\|\|warming\)chunks\.reflect\([^\n]*)/,"$1split('idle');$2;split('water')")
      .replace(/(\n\s*)(live\.update\(car\.position[^\n]*)/,"$1$2;split('surroundings')")
      .replace(/(\n\s*)(renderer\.render\(scene,camera\))(\n[^\n]*(?:shin|glow))/,"$1$2;split('scene')$3")
      .replace(/(\n\s*)(if\([^\n]*bloom\.render\([^\n]*)/,"$1$2;split('glow')")
      .replace(/(\n\s*)(atmosphere\.glass\.render\(renderer\))/,"$1$2;split('visor')")
  }else if(id.endsWith('/scenery.js'))patch('update.field=field',`update.field=field
      update.streamed=()=>Array.from(wanted).every(n=>chunks.has(n))`)
  else return
  return code
}}
const outDir='.replay-dist/passes'
await build({...config,configFile:false,plugins:[probes,...config.plugins],build:{...config.build,outDir},logLevel:'warn'})
const server=await preview({configFile:false,base:'/tripleAmeat/',build:{outDir},preview:{host:'127.0.0.1',port:0}})
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
const rows=[],[width,height]=(process.env.SIZE||'1180x820').split('x').map(Number),lossless=!!process.env.LOSSLESS
const skies=(process.env.SKY||'clear,storm,snowHeavy').split(',')
for(const course of (process.env.TRACK||'spa,monaco').split(',')){
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:+(process.env.DPR||2),hasTouch:true,isMobile:true})
  page.on('pageerror',e=>console.error(String(e)))
  page.on('console',m=>{if(m.type()==='error')console.error(m.text())})
  await page.addInitScript(data=>{
    window.setup=data
    localStorage.setItem('triple-settings',JSON.stringify({quality:data.quality,version:9,fixTime:false,fixWeather:false}))
  },{quality,lossless,ai:course==='monaco'})
  page.setDefaultTimeout(600000)
  await page.goto(server.resolvedUrls.local[0]+'?circuit='+course,{timeout:180000})
  await page.waitForFunction(()=>window.readyMs||!document.querySelector('#loadActions').hidden,null,{timeout:600000})
  for(const [weather,night] of skies.map(sky=>[sky,sky==='storm']))for(const view of (process.env.VIEW||'cockpit,chase').split(',')){
    const {png,...row}=await page.evaluate(a=>runPasses(...a),[weather,night,view,course==='monaco'?250:900,+frames])
    const name=[course,weather,night?'night':'day',view].join('-')
    fs.writeFileSync(path.join(dest,name+(lossless?'.png':'.webp')),Buffer.from(png.split(',')[1],'base64'))
    rows.push({name,...row});fs.writeFileSync(path.join(dest,'passes.json'),JSON.stringify(rows,null,1))
    console.log(name,row.size.join('×'),Math.round(row.total)+'ms',Object.entries(row.passes).map(([k,p])=>`${k} ${Math.round(p.ms)}ms/${Math.round(p.calls)}/${Math.round(p.triangles/1000)}k`).join(' · '))
  }
  await page.close()
}
await browser.close();await server.close()
