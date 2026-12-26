// A stock Pages build, with actual browser input and no added game hooks.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const out=process.argv[2]||'reports/winter-controls'
fs.mkdirSync(out,{recursive:true})
const child=spawn(process.execPath,[fileURLToPath(new URL('./serve.mjs',import.meta.url))],{env:{...process.env,PORT:'0'}})
let browser
const errors=[]
try{
  const [banner]=await once(child.stdout,'data'),url=String(banner).match(/http:\/\/127\.0\.0\.1:\d+\/tripleAmeat\//)[0]
  browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']})
  const page=await browser.newPage({viewport:{width:740,height:360},isMobile:true,hasTouch:true,deviceScaleFactor:1})
  page.setDefaultTimeout(150000)
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
  const snap=name=>page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'})
  await page.addInitScript(()=>{
    localStorage.setItem('triple-settings',JSON.stringify({version:10,quality:'low',stick:'wheel'}))
    const counts=window.resourceCounts={workers:0}
    window.Worker=class extends Worker{
      constructor(...args){super(...args);counts.workers++}
      terminate(){counts.workers--;super.terminate()}
    }
    const gl=WebGL2RenderingContext.prototype
    for(const name of ['Program','Texture','Framebuffer','Buffer','VertexArray']){
      const live=new WeakSet(),create=gl['create'+name],drop=gl['delete'+name]
      counts[name]=0
      gl['create'+name]=function(...args){const item=create.apply(this,args);if(item){live.add(item);counts[name]++}return item}
      gl['delete'+name]=function(item){if(live.delete(item))counts[name]--;return drop.call(this,item)}
    }
  })
  await page.goto(url)
  await page.waitForSelector('#loading',{state:'hidden'})
  assert.ok(await page.locator('[data-input=left]').isVisible())
  assert.equal(await page.locator('#steeringWheel,#stick').count(),0)
  assert.equal(await page.evaluate(()=>Object.hasOwn(JSON.parse(localStorage.getItem('triple-settings')),'stick')),false)
  const cdp=await page.context().newCDPSession(page)
  const point=async(selector,id)=>{
    const {x,y,width,height}=await page.locator(selector).boundingBox()
    return {id,x:x+width/2,y:y+height/2}
  }
  const gas=await point('[data-input=gas]',2),left=await point('[data-input=left]',1)
  const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  await send('touchStart',[left,gas])
  await page.waitForSelector('[data-input=left].held')
  await page.waitForSelector('[data-input=gas].held')
  await snap('turn');await send('touchEnd',[])
  await page.waitForSelector('.pads .held',{state:'detached'})
  await page.keyboard.down('ArrowUp');await page.waitForFunction(()=>+document.querySelector('#velocity .speed').textContent>4)
  await page.keyboard.up('ArrowUp');await snap('buttons')
  for(const [key,label] of [['snowLight','적은 눈'],['snowMedium','중간 눈'],['snowHeavy','많은 눈']]){
    await page.tap('#weather');await page.waitForSelector('#weatherMenu')
    if(key==='snowLight')await snap('picker')
    await page.tap(`#weatherMenu [data-key=${key}]`)
    assert.equal(await page.textContent('#weather'),label)
  }
  await page.keyboard.press('Escape');await page.waitForSelector('#continue');await page.click('#continue')
  await page.waitForFunction(()=>document.querySelector('#weatherMenu').hidden)
  const memory=[]
  for(let i=0;i<10;i++){
    await page.keyboard.press('Escape');await page.waitForSelector('#restart');await page.click('#restart')
    await page.waitForSelector('#panel',{state:'hidden'})
    await cdp.send('HeapProfiler.collectGarbage')
    memory.push({...await cdp.send('Memory.getDOMCounters'),...await cdp.send('Runtime.getHeapUsage'),...await page.evaluate(()=>resourceCounts)})
  }
  fs.writeFileSync(path.join(out,'restart.json'),JSON.stringify(memory,null,2))
  await snap('snow')
  const model=await page.evaluate(async()=>{
    await navigator.serviceWorker.ready
    const manifest=await (await fetch('./asset-cache.js')).text()
    const url=manifest.match(/assets\/formula-apex-[\w-]+\.glb/)[0]
    const response=await fetch(url)
    return {url,length:(await response.arrayBuffer()).byteLength}
  })
  await page.waitForFunction(async url=>!!(await caches.match(url)),model.url)
  await page.context().setOffline(true)
  const cached=await page.evaluate(async url=>{
    const data=await (await fetch(url)).arrayBuffer()
    return {length:data.byteLength,magic:new TextDecoder().decode(data.slice(0,4))}
  },model.url)
  assert.deepEqual(cached,{length:model.length,magic:'glTF'})
  await page.context().setOffline(false)
  console.log('offline cache',cached)
  const loss=await page.evaluate(()=>{
    const gl=document.querySelector('#world').getContext('webgl2')
    const ext=gl.getExtension('WEBGL_lose_context')
    if(!ext)return false
    window.recoverTest=()=>ext.restoreContext();ext.loseContext();return true
  })
  if(loss){
    await page.waitForSelector('#continue');await page.evaluate(()=>recoverTest())
    await page.waitForFunction(()=>!document.querySelector('#world').getContext('webgl2').isContextLost())
    await page.click('#continue');await page.tap('#camera');await snap('restored')
  }
  console.log('context recovery:',loss,'heap:',memory[0].usedSize,memory.at(-1).usedSize)
  assert.deepEqual(errors,[])
  // A signal in progress holds 8 more for a moment. A leak adds some every time.
  const listeners=memory.map(m=>m.jsEventListeners)
  assert.ok(Math.max(...listeners)-Math.min(...listeners)<=12,listeners.join())
  assert.ok(memory.at(-1).nodes<=memory[1].nodes+50)
}finally{
  fs.writeFileSync(path.join(out,'errors.json'),JSON.stringify(errors,null,2));await browser?.close();child.kill()
}
