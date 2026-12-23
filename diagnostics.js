// Opt in with ?diagnostics=1. CPU submit time is not GPU or scanout time.
export function summary(values){
  const a=Array.from(values).sort((x,y)=>x-y),n=a.length
  if(!n)return null
  const q=p=>a[Math.ceil(p*n)-1],slow=a.slice(-Math.ceil(n*.01))
  return {fps:1000*n/a.reduce((x,y)=>x+y),low:1000*slow.length/slow.reduce((x,y)=>x+y),
    p50:q(.5),p95:q(.95),p99:q(.99),over33:a.filter(t=>t>33.3).length,over50:a.filter(t=>t>50).length}
}
export function diagnostics(renderer,rate){
  if(!new URLSearchParams(location.search).has('diagnostics'))return
  const gl=renderer.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const panel=document.createElement('pre'),pending=[],frames=new Float32Array(600)
  panel.style.cssText='position:fixed;top:22%;left:1%;z-index:20;background:#080b11dc;color:#fff;padding:6px;font:11px/1.45 monospace;pointer-events:none'
  document.body.append(panel)
  let start,prev,total=0,stamp=0,active,gpu=null,input,latency=null,long=0
  const observer=globalThis.PerformanceObserver?.supportedEntryTypes.includes('longtask')?new PerformanceObserver(list=>{long+=list.getEntries().length}):null
  observer?.observe({type:'longtask'})
  renderer.info.autoReset=false
  function clear(){while(pending.length)gl.deleteQuery(pending.shift());gpu=null;active=null}
  renderer.domElement.addEventListener('webglcontextlost',clear)
  return {
    input(t){input??=t},
    begin(){
      renderer.info.reset();start=performance.now()
      if(!ext||total%6||gl.isContextLost())return
      if(gl.getParameter(ext.GPU_DISJOINT_EXT))return clear()
      while(pending.length&&gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE)){
        const q=pending.shift();gpu=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6;gl.deleteQuery(q)
      }
      if(pending.length<6){active=gl.createQuery();if(active)gl.beginQuery(ext.TIME_ELAPSED_EXT,active)}
    },
    end(){
      if(active){gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push(active);active=null}
      const now=performance.now(),cpu=now-start
      if(input!=null){latency=now-input;input=null}
      if(prev&&now>prev)frames[total++%frames.length]=now-prev
      prev=now
      if(now-stamp<700||!total)return
      stamp=now
      const s=summary(frames.subarray(0,Math.min(total,frames.length))),r=renderer.info.render
      const ms=v=>v==null?'—':v.toFixed(1)
      panel.textContent=`${ms(s.fps)}/${rate.target} FPS · 1% ${ms(s.low)} · ×${rate.scale.toFixed(2)}${rate.level?' −'+rate.level:''}${rate.capped?' (기기 제한)':''} ${gl.drawingBufferWidth}×${gl.drawingBufferHeight}\n50/95/99 ${[s.p50,s.p95,s.p99].map(ms).join('/')} ms · >33/50 ${s.over33}/${s.over50}\n제출 ${ms(cpu)} · GPU ${ms(gpu)} · 입력→제출 ${ms(latency)} ms · 긴 작업 ${long}\n호출 ${r.calls} · 삼각형 ${r.triangles} · 텍스처 ${renderer.info.memory.textures}`
    },
    reset(){prev=0;input=null;total=0;latency=null;long=0},
    dispose(){clear();observer?.disconnect();panel.remove()}
  }
}
