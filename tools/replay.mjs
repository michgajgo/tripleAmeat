// Build-time instrumentation. Never imported by index.html or the production build.
import assert from 'node:assert/strict'
import {build,preview} from 'vite'
import config from '../vite.config.js'
import fs from 'node:fs'
import path from 'node:path'
import {createRequire} from 'node:module'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const [dest='dist/report',mode='shots',seconds='60',runs='3']=process.argv.slice(2)
const target=path.resolve(dest)
fs.mkdirSync(target,{recursive:true})
const bench=mode==='bench',plain=mode==='plain'
const probes={name:'local-replay',enforce:'pre',transform(code,id){
  const patch=(a,b)=>{if(!code.includes(a))throw Error('Missing probe '+a);code=code.replace(a,b)}
  if(id.endsWith('/scenery.js')&&mode==='winter'){
    patch('update.field=field',`update.field=field
      update.streamed=()=>Array.from(wanted).every(n=>chunks.has(n))`)
  }else if(id.endsWith('/main.js')){
    patch('start();await game.firstFrame();',`if(window.setup.ai){solo={level:1,laps:3};tower.hidden=false}
    start();await game.firstFrame();window.readyMs=performance.now();window.menuTest={pause,settings,maps,setupRace,help,paintMulti,startSolo,game};`)
  }else if(id.endsWith('/game.js')){
    patch('const conditions=createConditions()',`const conditions=createConditions()
    const {night,rain}=window.setup, sky=rain?{cloud:1,rain:1,wind:.92}:{cloud:.15,rain:0,wind:.18}
    conditions.applySnapshot({time:night?.02:.5,current:rain?'storm':'clear',from:sky,to:sky,blend:1,wet:+rain})
    let submit=0
    window.inspectRace=()=>({gpu:debug&&gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),size:[gl.drawingBufferWidth,gl.drawingBufferHeight],...renderer.info.memory,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,programs:renderer.info.programs.length,bots:ghosts.size,s:c.s,v:c.speed})
    window.changeView=(camera,pos)=>{options.camera=camera;if(pos!=null){c.s=prevS=pos;c.x=prevX=0;drivingView=null}dirty=true;draw(0)}
    window.winterScene=async(weather,night,view,pos)=>{
      const sky=createConditions({weather,time:night?.02:.5})
      for(let i=0;i<400;i++)sky.advance(.1)
      conditions.applySnapshot(sky.snapshot());atmosphere.clear()
      if(pos!=null){
        c.s=prevS=pos;c.x=prevX=0;drivingView=null
        // Teleports skip normal prefetch: don't capture a road before its worker replies.
        const deadline=performance.now()+30000
        do{
          chunks(pos,3);await new Promise(resolve=>setTimeout(resolve,32))
          if(performance.now()>deadline)throw Error('missing geometry at '+pos)
        }while(!chunks.streamed())
      }
      for(let i=0;i<44;i++)atmosphere.glass.update(sky.env,.075,view==='cockpit',1-rainExposure(c.s,c.x),0,0,false)
      options.camera=view;dirty=true;draw(0)
      return {png:renderer.domElement.toDataURL('image/png'),info:inspectRace(),weather:env.weather}
    }
    window.samples=[]
    window.fixture=(night,rain)=>{
      const sky=rain?{cloud:1,rain:1,wind:.92}:{cloud:.15,rain:0,wind:.18}
      conditions.applySnapshot({time:night?.02:.5,current:rain?'storm':'clear',from:sky,to:sky,blend:1,wet:+rain})
      dirty=true;draw(0)
    }
    window.serviceFrame=(damage,progress)=>{
      c.condition.broken=damage
      c.service=progress!==null
      if(progress!==null){
        c.s=prevS=c.box;c.x=prevX=17.7;c.pit=true
        repair={duration:2,progress,phase:progress,elapsed:2*progress}
      }else{repair=null;crew.hide();c.lift=c.install=c.wheelOut=0}
      dirty=true;draw(0)
      return pieces.map(p=>p.visible)
    }
    window.inspectRig=()=>{
      let visible=0,medium=0
      scene.traverseVisible(o=>{if(o.isMesh){visible++;if(o.name==='Paint')medium++}})
      return {visible,medium}
    }`)
    patch('conditions.advance(delta,events.isGuest())','conditions.advance(0)')
    const render=code.match(/live\.update\(car\.position,[\s\S]*?atmosphere\.glass\.render\(renderer\)/)?.[0]
    if(!render)throw Error('render probe missing')
    patch(render,`renderer.info.autoReset=false;renderer.info.reset();const tSend=performance.now();${render};submit=performance.now()-tSend;renderer.info.autoReset=true`)
    if(process.env.GPU){
      // Never block the driver. Poll completed queries every fourth render,
      // discard disjoint intervals and cap the number of outstanding queries.
      patch('let submit=0',`let submit=0
      const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2'),queries=[]
      let drawNumber=0
      window.gpuMs=ext?[]:null
      function timedRender(){
        if(!ext){${render};return}
        if(gl.getParameter(ext.GPU_DISJOINT_EXT)){
          while(queries.length)gl.deleteQuery(queries.shift())
        }
        while(queries.length&&gl.getQueryParameter(queries[0],gl.QUERY_RESULT_AVAILABLE)){
          const done=queries.shift()
          window.gpuMs.push(gl.getQueryParameter(done,gl.QUERY_RESULT)/1e6)
          gl.deleteQuery(done)
        }
        const q=++drawNumber%4===0&&queries.length<8?gl.createQuery():null
        if(q)gl.beginQuery(ext.TIME_ELAPSED_EXT,q)
        ${render}
        if(q){gl.endQuery(ext.TIME_ELAPSED_EXT);queries.push(q)}
      }`)
      patch(`const tSend=performance.now();${render};`,'const tSend=performance.now();timedRender();')
    }
    patch('const frameStart=t-delta*1000','const tPhysics=performance.now(),frameStart=t-delta*1000')
    patch('local?.advance((t-', 'const tAI=performance.now();local?.advance((t-')
    patch('if(local?.finished)return','const tEnd=performance.now();if(local?.finished)return')
    patch('const scale=frameRate.scale,moving=',`window.samples.push([stamp,tAI-tPhysics,tEnd-tAI,submit,renderer.info.render.calls,renderer.info.render.triangles,renderer.info.memory.textures,renderer.info.memory.geometries,gl.drawingBufferWidth,c.s,c.speed,performance.memory?.usedJSHeapSize])
    const scale=frameRate.scale,moving=`)
    if(bench)patch('advance(c,input,options',`{
      const v=Math.abs(c.speed),look=7+v*.36,curve=heading(c.s+look)-heading(c.s)
      const error=Math.atan2(Math.sin(curve),Math.cos(curve))-c.yaw-Math.atan(c.x/look)
      input.steer=clamp(error*(2+v*.07),-1,1)
      input.gas=clamp((42-v)*.25,0,1);input.brake=0
    }advance(c,input,options`)
    else if(mode==='winter'){
      patch('if(!frameRate.allow(stamp))','if(window.readyMs)return;if(!frameRate.allow(stamp))')
    }else if(mode!=='cycle'){
      patch('const elapsed=performance.now()-gridEpoch','const elapsed=100')
      patch('if(!frameRate.allow(stamp))','if(window.readyMs){dirty=true;draw(0);raf=requestAnimationFrame(tick);return}if(!frameRate.allow(stamp))')
    }
  }else return
  return code
}}
const outDir=plain?'dist':process.env.REPLAY_DIST||'.replay-dist'
if(!plain)await build({...config,configFile:false,plugins:[probes,...config.plugins],build:{...config.build,outDir},logLevel:'warn'})
const server=await preview({configFile:false,base:'/tripleAmeat/',build:{outDir},preview:{host:'127.0.0.1',port:0}})
const url=server.resolvedUrls.local[0]
console.log(url)
const browser=await chromium.launch({channel:process.env.BROWSER||undefined,headless:!process.env.HEADED,args:['--enable-precise-memory-info','--enable-unsafe-swiftshader']})
const errors=[]
const save=(file,value)=>fs.writeFileSync(path.join(target,file+'.json'),JSON.stringify(value,null,2))
const cameras=['cockpit','chase','tcam','hood']
async function open(course,quality,night=false,rain=false,ai=false,mobile=false){
  const page=await browser.newPage({serviceWorkers:mode==='fallback'?'block':'allow',viewport:mobile?{width:844,height:390}:process.env.SMALL?{width:640,height:360}:{width:1280,height:720},deviceScaleFactor:1,hasTouch:mobile,isMobile:mobile})
  page.on('pageerror',e=>{console.error(e);errors.push(String(e))})
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text());errors.push(m.text())}})
  page.on('response',r=>{if(r.status()>=400)errors.push([r.url(),r.status()])})
  await page.addInitScript(data=>{
    window.setup=data
    let seed=47291
    Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
    localStorage.setItem('triple-settings',JSON.stringify({quality:data.quality,version:9,fixTime:false,fixWeather:false,stick:data.wheel?'wheel':'buttons'}))
  },{quality,night,rain,ai,wheel:mode==='winter'})
  if(mode==='fallback'){
    await page.route('**/*.glb',route=>route.fulfill({status:200,body:'invalid model for fallback test'}))
  }
  if(mode==='cycle')await page.addInitScript(()=>{
    const count=window.count={workers:0,audio:0,audioNodes:0}
    const WorkerBase=window.Worker
    window.Worker=class extends WorkerBase{
      constructor(...args){super(...args);count.workers++}
      terminate(){count.workers--;super.terminate()}
    }
    const AudioBase=window.AudioContext
    window.AudioContext=class extends AudioBase{
      constructor(...args){super(...args);count.audio++}
    }
    for(const key of ['createGain','createOscillator','createBufferSource','createBiquadFilter','createPanner','createDynamicsCompressor','createConvolver']){
      const create=AudioBase.prototype[key]
      window.AudioContext.prototype[key]=function(...args){count.audioNodes++;return create.apply(this,args)}
    }
  })
  await page.goto(url+'?circuit='+course,{timeout:90000})
  await page.locator('#loading').waitFor({state:'hidden',timeout:150000})
  if(!plain)console.log(course,quality,await page.evaluate(()=>[readyMs,inspectRace()]))
  return page
}
function stats(rows){
  const dt=rows.slice(1).map((r,i)=>r[0]-rows[i][0]).sort((a,b)=>a-b)
  const avg=a=>a.reduce((s,x)=>s+x,0)/a.length
  const q=p=>dt[Math.ceil(dt.length*p)-1]
  const result={frames:dt.length,span:rows.at(-1)[0]-rows[0][0],fps:1000/avg(dt),low1:1000/avg(dt.slice(-Math.ceil(dt.length*.01))),p50:q(.5),p95:q(.95),p99:q(.99),over33:dt.filter(x=>x>33.3).length,over50:dt.filter(x=>x>50).length}
  for(const [i,key] of ['stamp','physics','ai','submit','calls','triangles','textures','geometries','width','s','speed','heap'].entries()){
    if(!i)continue
    const a=rows.map(r=>r[i]);result[key]=[a[0],avg(a),a.at(-1),Math.max(...a)]
  }
  return result
}
async function measure(quality){
  const page=await open(process.env.TRACK||'spa',quality,!!process.env.STORM,!!process.env.STORM,!!process.env.AI)
  const data=await page.evaluate(()=>({browser:navigator.userAgent,readyMs,initial:inspectRace(),results:[]}))
  await page.screenshot({path:path.join(target,quality+'.png')})
  for(let i=0;i<+runs;i++){
    if(i){await page.keyboard.press('Escape');await page.click('#restart')}
    await page.keyboard.down('ArrowUp')
    await page.waitForFunction(()=>samples.length>0&&inspectRace().v>2)
    await page.waitForTimeout(4000)
    await page.evaluate(()=>{window.samples.length=0;if(window.gpuMs)window.gpuMs.length=0})
    await page.waitForTimeout(+seconds*1000+100)
    const rows=await page.evaluate(sec=>window.samples.filter(r=>r[0]-window.samples[0][0]<=sec*1000),+seconds)
    const summary=stats(rows)
    save(quality+'-trace-'+i,rows)
    if(process.env.GPU)summary.gpuMs=await page.evaluate(()=>{
      if(!window.gpuMs?.length)return null
      const a=window.gpuMs.slice().sort((a,b)=>a-b)
      return {samples:a.length,mean:a.reduce((x,y)=>x+y,0)/a.length,p95:a[Math.ceil(a.length*.95)-1]}
    })
    console.log(quality,i,summary);data.results.push(summary);save(quality,data)
    await page.keyboard.up('ArrowUp')
  }
  await page.close()
}
async function shot(page,name){
  await page.waitForTimeout(name==='tunnel'||name==='hill-cockpit'?1700:350)
  await page.screenshot({path:path.join(target,name+'.png'),animations:'disabled',timeout:30000})
  if(/^(ui|mobile)-/.test(name))await page.screenshot({path:path.join(target,'mask-'+name+'.png'),animations:'disabled',style:'#world{visibility:hidden!important}'})
  save(name,await page.evaluate(()=>({race:inspectRace(),bounds:[...document.querySelectorAll('button,input,select,[role=button],.pad,#race *,dialog *')].filter(el=>el.getClientRects().length).map(el=>{const {x,y,width,height}=el.getBoundingClientRect();return [el.id||el.tagName,x,y,width,height]})})))
}
async function matrix(){
  for(const course of ['spa','suzuka','silverstone','yas','monaco']){
    const page=await open(course,'medium',false,false,course==='monaco')
    for(const [night,rain] of [[false,false],[false,true],[true,false],[true,true]]){
      await page.evaluate(([n,r])=>fixture(n,r),[night,rain])
      for(const view of cameras){
        await page.evaluate(v=>changeView(v),view)
        const name=[course,+night,+rain,view].join('-')
        await shot(page,name)
        const info=await page.evaluate(()=>inspectRace())
        assert.ok(info.calls>5&&info.triangles>10000,name)
      }
    }
    if(course==='spa'){
      await page.evaluate(()=>{fixture(false,false);changeView('cockpit')})
      const parts=await page.evaluate(()=>serviceFrame(1|16|32,null))
      assert.ok(!parts[0]&&parts[1]&&!parts[4]&&!parts[5])
      await shot(page,'wheel-off')
      await page.evaluate(()=>{changeView('chase');serviceFrame(49,.34)})
      await shot(page,'service')
      await page.evaluate(()=>serviceFrame(0,.9))
      await shot(page,'fitted')
    }
    if(course==='monaco'){
      const rig=await page.evaluate(()=>inspectRig())
      assert.ok(rig.medium>0);save('rig',rig)
    }
    if(course==='suzuka'||course==='yas'){
      for(const pos of course==='suzuka'?[2321,4691]:[4208]){
        await page.evaluate(p=>{fixture(false,false);changeView('chase',p)},pos)
        await page.waitForTimeout(1650);await shot(page,course+'-'+pos)
      }
    }
    await page.close()
  }
}
async function winter(){
  const matrix=[]
  for(const course of (process.env.TRACK||'spa,monaco,suzuka,yas,silverstone').split(',')){
    const page=await open(course,process.env.QUALITY||'low',false,false,course==='monaco')
    const capture=async(weather,night,view,pos)=>{
      const name=[course,weather,night?'night':'day',view,pos].filter(Boolean).join('-')
      const shot=await page.evaluate(args=>winterScene(...args),[weather,night,view,pos])
      assert.equal(shot.weather,weather);assert.ok(shot.info.calls>5&&shot.info.triangles>10000,name)
      const png=Buffer.from(shot.png.split(',')[1],'base64');assert.ok(png.length>3500,name)
      fs.writeFileSync(path.join(target,name+'.png'),png)
      matrix.push({name,...shot.info})
    }
    if(process.env.SHELTER_ONLY){
      if(course==='monaco')await capture('snowHeavy',true,'chase')
    }else if(process.env.FULL_MATRIX){
      for(const weather of ['clear','cloudy','light','rain','storm','snowLight','snowMedium','snowHeavy'])
        for(const night of [false,true])for(const view of cameras)await capture(weather,night,view)
    }else{
      for(const view of cameras)await capture('snowHeavy',course==='yas'||course==='monaco',view)
      for(const w of ['snowLight','snowMedium','storm'])await capture(w,false,'cockpit')
    }
    if(course==='suzuka')for(const s of [2321,4691])await capture('snowHeavy',false,'chase',s)
    if(course==='monaco'){
      assert.equal(matrix.at(-1).bots,21)
      const rig=await page.evaluate(()=>inspectRig());save('winter-rig',rig)
      await capture('snowHeavy',false,'cockpit',1600)
    }
    if(course==='spa'){
      const parts=await page.evaluate(()=>serviceFrame(49,null))
      assert.ok(!parts[0]&&parts[1]&&!parts[4]&&!parts[5])
      await page.evaluate(()=>serviceFrame(49,.34));await page.screenshot({path:path.join(target,'service.png')})
      await page.evaluate(()=>serviceFrame(0,.9));await page.screenshot({path:path.join(target,'fitted.png')})
    }
    save('winter',matrix);await page.close()
  }
}
async function cycle(){
  const page=await open('spa','medium')
  const cdp=await page.context().newCDPSession(page)
  const read=async()=>({
    ...await page.evaluate(()=>({...inspectRace(),...count,readyMs})),
    ...await cdp.send('Memory.getDOMCounters')
  })
  const rows=[]
  await page.keyboard.down('ArrowUp')
  await page.waitForFunction(()=>inspectRace().v>4)
  await page.keyboard.up('ArrowUp')
  await page.keyboard.press('c')
  await page.waitForTimeout(300)
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
  await page.waitForSelector('#continue')
  await page.click('#continue')
  for(let i=0;i<10;i++){
    await page.keyboard.press('Escape')
    await page.click('#restart')
    await page.waitForTimeout(270)
    await cdp.send('HeapProfiler.collectGarbage')
    rows.push(await read())
  }
  save('restart',rows)
  for(const key of ['audio','audioNodes','workers','programs','textures','geometries']){
    assert.equal(rows.at(-1)[key],rows[1][key],key)
  }
  const courses=[]
  for(const course of ['monaco','spa','suzuka','silverstone','yas','spa','monaco','spa','suzuka','spa']){
    await page.keyboard.press('Escape')
    await page.click('#pickMap')
    await Promise.all([page.waitForEvent('domcontentloaded'),page.click('[data-map="'+course+'"]')])
    await page.waitForFunction(()=>window.readyMs>0,null,{timeout:60000})
    await page.waitForTimeout(350)
    await cdp.send('HeapProfiler.collectGarbage')
    courses.push({course,...await read()})
    save('courses',courses)
  }
  await page.close()
}
async function fallback(){
  const page=await open('monaco','medium',true,true,true)
  await page.evaluate(()=>changeView('chase'))
  await shot(page,'fallback')
  const details=await page.evaluate(()=>({...inspectRig(),...inspectRace()}))
  assert.equal(details.medium,0);assert.equal(details.bots,21)
  assert.ok(details.calls>100)
  save('fallback-rig',details)
  await page.close()
}
async function shots(){
  for(const course of ['spa','monaco']){
    for(const [night,rain] of [[course==='monaco',course==='monaco']]){
      const ai=course==='monaco'&&night&&rain
      const page=await open(course,'medium',night,rain,ai)
      for(const view of cameras){
        await page.evaluate(v=>changeView(v),view)
        await shot(page,[course,+night,+rain,view].join('-'))
      }
      if(course==='spa'&&!night&&!rain){
        for(const view of cameras.slice(0,2)){
          await page.evaluate(v=>changeView(v,580),view)
          await shot(page,'hill-'+view)
        }
      }
      if(ai){await page.evaluate(()=>changeView('chase',1670));await shot(page,'tunnel')}
      await page.close()
    }
  }
  for(const mobile of [false,true]){
    const page=await open('spa','medium',false,false,false,mobile)
    for(const menu of ['hud','pause','settings','maps','help','setupRace','paintMulti']){
      if(menu!=='hud')await page.evaluate(key=>menuTest[key](),menu)
      await shot(page,(mobile?'mobile-':'ui-')+menu)
    }
    await page.close()
  }
}
try{
  if(bench)for(const q of (process.env.QUALITY||'medium,auto').split(','))await measure(q)
  else if(mode==='winter')await winter()
  else if(mode==='matrix')await matrix()
  else if(mode==='cycle')await cycle()
  else if(mode==='fallback')await fallback()
  else if(plain){
    const page=await open('spa','auto')
    await page.keyboard.down('ArrowUp')
    await page.waitForTimeout(1900)
    const speed=()=>page.locator('#velocity .speed').innerText().then(Number)
    assert.equal(await speed(),0)
    await page.waitForTimeout(5750)
    assert.ok(await speed()>30)
    await page.screenshot({path:path.join(target,'production.png')})
    await page.keyboard.up('ArrowUp')
    for(let i=0;i<4;i++){await page.keyboard.press('c');await page.waitForTimeout(300)}
    await page.keyboard.press('Escape');await page.click('#soloMode');await page.click('#goRace')
    await page.keyboard.down('ArrowUp')
    await page.waitForTimeout(7500)
    await page.screenshot({path:path.join(target,'production-ai.png')})
    assert.ok(await speed()>5)
    await page.keyboard.up('ArrowUp');await page.close()
  }else await shots()
}finally{save('errors-'+mode,errors);await browser.close();await server.close()}
if(errors.length)process.exitCode=1
