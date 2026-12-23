// What the main picture spends its time on. One thing is switched off at a
// time at the same spot, interleaved with the untouched frame. On a software
// renderer only the ratios carry over to a phone or tablet.
//   SIZE=640x446 TRACK=spa SKY=clear,storm node tools/cost-lab.mjs reports/cost [rounds]
import {build,preview} from 'vite'
import config from '../vite.config.js'
import fs from 'node:fs'
import path from 'node:path'
import {createRequire} from 'node:module'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const [dest='reports/cost',rounds='3']=process.argv.slice(2)
fs.mkdirSync(dest,{recursive:true})
const probes={name:'cost-probe',enforce:'pre',transform(code,id){
  const patch=(a,b)=>{if(!code.includes(a))throw Error('Missing probe '+a);code=code.replace(a,b)}
  if(id.endsWith('/main.js'))patch('start();await game.firstFrame();',`if(window.setup.ai){solo={level:1,laps:3};tower.hidden=false}
    start();await game.firstFrame();window.readyMs=performance.now();`)
  else if(id.endsWith('/game.js')){
    patch(/const software=.*/.exec(code)[0],'const software=false')
    patch('if(!frameRate.allow(stamp))','if(window.readyMs)return;if(!frameRate.allow(stamp))')
    patch('const conditions=createConditions()',`const conditions=createConditions()
    window.place=async(weather,night,view,pos)=>{
      const sky=createConditions({weather,time:night?.02:.5})
      for(let i=0;i<400;i++)sky.advance(.1)
      conditions.applySnapshot(sky.snapshot());atmosphere.clear()
      options.camera=view;c.s=prevS=pos;c.x=prevX=0;c.speed=80;drivingView=null
      const until=performance.now()+30000
      do{chunks(pos,5,false,0,0,80);await new Promise(r=>setTimeout(r,32))}while(!chunks.streamed()&&performance.now()<until)
      for(let i=0;i<3;i++){dirty=true;c.s=prevS=pos;c.speed=80;draw(1/60)}
    }
    window.inner=()=>({T,picture,renderer,scene,camera,sun,atmosphere,car,cockpit,chunks,gl})`)
  }else if(id.endsWith('/scenery.js'))patch('update.field=field',`update.field=field
      update.streamed=()=>Array.from(wanted).every(n=>chunks.has(n))
      update.surfaces={mat,solidMat,groundMat,road,grass,sand,aggregate}`)
  else return
  return code
}}
const outDir='.replay-dist/cost'
await build({...config,configFile:false,plugins:[probes,...config.plugins],build:{...config.build,outDir},logLevel:'warn'})
const server=await preview({configFile:false,base:'/tripleAmeat/',build:{outDir},preview:{host:'127.0.0.1',port:0}})
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
const [width,height]=(process.env.SIZE||'640x446').split('x').map(Number),rows=[]
for(const course of (process.env.TRACK||'spa').split(',')){
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,hasTouch:true,isMobile:true})
  page.on('pageerror',e=>console.error(String(e)))
  page.on('console',m=>{if(m.type()==='error')console.error(m.text())})
  await page.addInitScript(data=>{
    window.setup=data
    localStorage.setItem('triple-settings',JSON.stringify({quality:'high',version:9,fixTime:false,fixWeather:false}))
  },{ai:course==='monaco'})
  page.setDefaultTimeout(900000)
  await page.goto(server.resolvedUrls.local[0]+'?circuit='+course,{timeout:180000})
  await page.waitForFunction(()=>window.readyMs||!document.querySelector('#loadActions').hidden,null,{timeout:180000})
  for(const sky of (process.env.SKY||'clear,storm').split(','))for(const view of (process.env.VIEW||'cockpit').split(',')){
    const result=await page.evaluate(async([sky,view,pos,rounds])=>{
      await place(sky,sky==='storm',view,pos)
      const {picture,renderer,scene,camera,sun,atmosphere,cockpit,chunks,car,gl}=inner()
      const pixel=new Uint8Array(4),aniso=gl.getExtension('EXT_texture_filter_anisotropic')
      const filter=n=>{
        for(const tex of [chunks.surfaces.road,chunks.surfaces.grass,chunks.surfaces.sand]){
          renderer.state.bindTexture(gl.TEXTURE_2D,renderer.properties.get(tex).__webglTexture)
          gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,n)
        }
      }
      const {mat,solidMat,groundMat}=chunks.surfaces
      const made=(...of)=>{const list=[];scene.traverse(o=>{if(o.isMesh&&of.includes(o.material))list.push(o)});return list}
      const hide=list=>()=>{const was=list.map(o=>o.visible);for(const o of list)o.visible=false;return()=>list.forEach((o,i)=>o.visible=was[i])}
      const matrix=sun.shadow.matrix.clone(),saved=sun.shadow.matrix
      const look={scale:1,glow:.4,glass:atmosphere.glass},change=(k,v)=>()=>{const was=look[k];look[k]=v;return()=>{look[k]=was}}
      const tests={
        aniso8:()=>{filter(8);return()=>filter(16)},aniso4:()=>{filter(4);return()=>filter(16)},aniso1:()=>{filter(1);return()=>filter(16)},
        shadowTaps:()=>{saved.set(0,0,0,2,0,0,0,2,0,0,0,2,0,0,0,1);return()=>saved.copy(matrix)},
        lean:()=>{const u=chunks.uniforms.lean;u.value=1;return()=>{u.value=0}},
        ground:hide(made(groundMat)),built:hide(made(solidMat)),holes:hide(made(mat)),
        cockpit:hide([cockpit.mesh]),car:hide([car]),dome:hide([atmosphere.sky]),
        noGlow:change('glow',0),noGlass:change('glass',null),scale85:change('scale',.85),scale70:change('scale',.7),
      }
      const time=()=>{
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
        const t=performance.now();picture.render(scene,camera,look);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
        return performance.now()-t
      }
      const out={base:[]}
      time()
      for(let r=0;r<rounds;r++)for(const [name,set] of Object.entries(tests)){
        out.base.push(time());const back=set();(out[name]??=[]).push(time());back()
      }
      return out
    },[sky,view,course==='monaco'?250:900,+rounds])
    const median=a=>a.slice().sort((x,y)=>x-y)[a.length>>1],base=median(result.base)
    const row={course,sky,view,base:Math.round(base)}
    for(const [k,a] of Object.entries(result))if(k!=='base')row[k]=((median(a)/base-1)*100).toFixed(1)+'%'
    rows.push(row);console.log(JSON.stringify(row))
    fs.writeFileSync(path.join(dest,'cost.json'),JSON.stringify(rows,null,1))
  }
  await page.close()
}
await browser.close();await server.close()
