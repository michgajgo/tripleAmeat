// Exercise the uninstrumented production build served by the packaged launcher.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const out=process.argv[2]||'reports/controls'
fs.mkdirSync(out,{recursive:true})
const child=spawn(process.execPath,[fileURLToPath(new URL('./serve.mjs',import.meta.url))],{env:{...process.env,PORT:'0'},windowsHide:true})
let browser
try{
  const [banner]=await once(child.stdout,'data')
  const url=String(banner).match(/http:\/\/127\.0\.0\.1:\d+\/tripleAmeat\//)[0]
  browser=await chromium.launch({headless:true,channel:process.env.BROWSER||'msedge'})
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:1})
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const snap=async id=>page.screenshot({path:path.join(out,id+'.png'),animations:'disabled'})
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await snap('loading')
  await page.waitForSelector('#loading',{state:'hidden',timeout:60000})
  const cdp=await page.context().newCDPSession(page)
  async function pad(name,id){
    const {x,y,width,height}=await page.locator('[data-input='+name+']').boundingBox()
    return {id,x:x+width/2,y:y+height/2}
  }
  const steer=await pad('left',1),gas=await pad('gas',2)
  const dispatch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  await dispatch('touchStart',[steer,gas])
  await page.waitForSelector('[data-input=gas].held')
  assert.equal(await page.locator('.pads .held').count(),2)
  await snap('two-fingers')
  await dispatch('touchEnd',[])
  await page.waitForSelector('.pads .held',{state:'detached'})
  await page.click('#fitted');await snap('tyres')
  await page.click('#fitted');await page.click('#healthToggle');await snap('durability')
  await page.click('#healthToggle')
  await page.evaluate(()=>{
    const buttons=Array.from({length:16},()=>({pressed:false,value:0}))
    buttons[3].pressed=true
    const pad={connected:true,buttons,axes:[.48,0]}
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]})
  })
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('triple-settings')).camera==='tcam')
  await snap('gamepad-camera')
  await page.click('#pause');await page.click('#prefs')
  const scroll=await page.evaluate(()=>{
    const el=document.querySelector('#panel')
    el.scrollTop=el.scrollHeight
    return {top:el.scrollTop,height:el.clientHeight,content:el.scrollHeight}
  })
  await snap('scroll')
  assert.ok(scroll.top>0)
  const result={scroll,simulatedGamepad:'tcam',touches:2,errors,browser:browser.version()}
  fs.writeFileSync(path.join(out,'controls.json'),JSON.stringify(result,null,2))
  console.log(result)
  assert.equal(errors.length,0)
}finally{
  await browser?.close()
  child.kill()
}