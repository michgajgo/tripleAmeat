export function summary(values){
 const a=Array.from(values).sort((x,y)=>x-y),n=a.length
 if(!n)return null
 const q=p=>a[Math.ceil(n*p)-1],fps=b=>1000*b.length/b.reduce((x,y)=>x+y,0)
 return {fps:fps(a),low:fps(a.slice(-Math.ceil(n*.01))),low01:fps(a.slice(-Math.ceil(n*.001))),p50:q(.5),p95:q(.95),p99:q(.99),over33:a.filter(x=>x>33.3).length,over50:a.filter(x=>x>50).length}
}
// Return the most recent window even when the next write crosses index 0.
export function recentFrames(frames,count,limit=1200){
 const n=Math.min(count,limit,frames.length),end=count%frames.length||frames.length
 if(end>=n)return frames.subarray(end-n,end)
 const samples=new Float32Array(n)
 samples.set(frames.subarray(frames.length-(n-end)))
 samples.set(frames.subarray(0,end),n-end)
 return samples
}
export function diagnostics(renderer,rate,streaming,pictureScale=()=>rate.scale){
 const gl=renderer.getContext(),canvas=renderer.domElement,info=renderer.info,auto=info.autoReset
 const panel=document.createElement('pre'),pending=[],frames=new Float32Array(450000)
 panel.style.cssText='position:fixed;top:max(34%,132px);right:max(2.6vw,env(safe-area-inset-right));margin:0;z-index:20;background:#080b11dc;color:white;padding:6px;font:11px monospace;pointer-events:none'
 let enabled=false,ext,active,count,prev,start,input,last,stats,longTasks
 function clear(){
  while(pending.length)gl.deleteQuery(pending.pop())
  active=null;prev=input=null
 }
 function reset(){
  clear();count=last=0;panel.textContent=''
  stats={course:canvas.getAttribute('aria-label'),intervals:0,durationMs:0,scaleLevelMs:{},cpuSubmitMs:null,gpuMs:null,inputToSubmitMs:null,longTasks:null}
 }
 function toggle(on){
  enabled=on;info.autoReset=on?false:auto
  if(on){
   reset();document.body.append(panel);ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
   if(globalThis.PerformanceObserver?.supportedEntryTypes?.includes('longtask')){
    stats.longTasks=0;longTasks=new PerformanceObserver(list=>stats.longTasks+=list.getEntries().length);longTasks.observe({type:'longtask'})
   }
  }else{clear();panel.remove();longTasks?.disconnect()}
 }
 function report(){return JSON.stringify({...stats,intervals:count,frameMsAndFps:summary(frames.subarray(0,count)),windowLimit:frames.length},null,2)}
 function install(){
  const row=document.querySelector('[data-toggle="meter"]')
  if(!row||row.parentNode.querySelector('.raceReport'))return
  const box=document.createElement('div');box.className='raceReport'
  box.innerHTML='<button type="button" class="prefRow prefToggle" role="switch"><span>주행 성능 진단<small>켜면 새 측정 시작 · 외부 전송 없음</small></span><span class="switch"></span></button><button type="button" class="prefRow">진단 결과 복사</button><textarea readonly aria-label="진단 결과" hidden style="width:100%;height:9em;font-size:16px;user-select:text;-webkit-user-select:text"></textarea>'
  const [button,copy,text]=box.children
  function sync(){button.setAttribute('aria-checked',String(enabled));copy.hidden=!count;copy.style.display=count?'':'none';text.hidden=true}
  button.onclick=()=>{toggle(!enabled);sync()}
  copy.onclick=async()=>{text.value=report();text.hidden=false;try{await navigator.clipboard.writeText(text.value);copy.textContent='복사 완료'}catch{text.focus();text.select();copy.textContent='선택한 내용을 직접 복사하세요'}}
  sync();row.after(box)
 }
 function hotkey(event){
  if(event.key!=='F11'||event.ctrlKey||event.altKey||event.metaKey||event.shiftKey)return
  event.preventDefault()
  if(event.repeat)return
  toggle(!enabled)
  const row=document.querySelector('.raceReport')
  if(row){row.remove();install()}
 }
 window.addEventListener('keydown',hotkey)
 const observer=new MutationObserver(install)
 observer.observe(document.querySelector('dialog')?.parentElement||document.body,{childList:true,subtree:true})
 function restore(){clear();if(enabled)ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')}
 canvas.addEventListener('webglcontextlost',clear);canvas.addEventListener('webglcontextrestored',restore)
 document.addEventListener('visibilitychange',clear)
 reset();if(new URLSearchParams(location.search).has('diagnostics'))toggle(true)
 return {
  input(t){if(enabled)input??=t},
  reset(){prev=input=null},
  begin(){
   if(!enabled)return
   info.reset();start=performance.now()
   if(!ext||count%6||gl.isContextLost())return
   if(gl.getParameter(ext.GPU_DISJOINT_EXT)){stats.gpuMs=null;return clear()}
   while(pending.length&&gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE)){
    const q=pending.shift();stats.gpuMs=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6;gl.deleteQuery(q)
   }
   if(pending.length<6){active=gl.createQuery();if(active)gl.beginQuery(ext.TIME_ELAPSED_EXT,active)}
  },
  end(){
   if(!enabled)return
   if(active){gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push(active);active=null}
   const now=performance.now(),dt=now-prev,scale=pictureScale()
   if(input!=null){stats.inputToSubmitMs=now-input;input=null}
   if(prev!=null&&dt>0){
    frames[count++%frames.length]=dt;stats.durationMs+=dt
    const key=scale.toFixed(3)+'/'+rate.level
    stats.scaleLevelMs[key]=(stats.scaleLevelMs[key]||0)+dt
   }
   prev=now
   if(now-last<750||!count)return
   last=now
   Object.assign(stats,{cpuSubmitMs:now-start,canvas:[canvas.width,canvas.height],estimatedPicture:[Math.round(canvas.width*scale),Math.round(canvas.height*scale)],scale,level:rate.level,capped:rate.capped,calls:info.render.calls,triangles:info.render.triangles,textures:info.memory.textures,geometries:info.memory.geometries,chunks:streaming?.()})
   const s=summary(recentFrames(frames,count))
   panel.textContent=`${s.fps.toFixed(1)} FPS · 1% ${s.low.toFixed(1)} · 0.1% ${s.low01.toFixed(1)}\n프레임 ${s.p50.toFixed(1)} · p99 ${s.p99.toFixed(1)} ms\n≈${stats.estimatedPicture.join('×')} · ×${scale.toFixed(2)} −${rate.level} ${rate.capped?'기기 제한':''}\n제출 ${stats.cpuSubmitMs.toFixed(1)} · GPU ${stats.gpuMs?.toFixed(1)??'—'} ms\n호출 ${stats.calls} · 삼각형 ${(stats.triangles/1000).toFixed(0)}k\n구간 ${stats.chunks?.resident??'—'} · 로딩 ${stats.chunks?.loading??'—'}`
  },
  dispose(){toggle(false);observer.disconnect();window.removeEventListener('keydown',hotkey);canvas.removeEventListener('webglcontextlost',clear);canvas.removeEventListener('webglcontextrestored',restore);document.removeEventListener('visibilitychange',clear)}
 }
}
