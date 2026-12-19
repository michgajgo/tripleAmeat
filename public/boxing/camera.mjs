import {Motion} from './motion.mjs'
import {FilesetResolver,PoseLandmarker} from './pose/vision_bundle.mjs'
export function connect(hooks){
 const $=s=>document.querySelector(s),ui=$('main'),button=$('button'),status=$('p'),v=$('video'),motion=new Motion()
 let model,stream,turn=0,last=0,tracked=false,starting=false,hidden=false
 function show(msg,action,preview=false){
   ui.hidden=false;v.className=preview?'':'off';status.textContent=msg;button.hidden=!action;button.textContent=action||''
 }
 function pause(msg){
   if(tracked)hooks.pause?.()
   tracked=false;motion.reset(true);show(msg,null,true)
 }
 function close(){turn++;stream?.getTracks().forEach(x=>x.stop());stream=null;v.srcObject=null;starting=false}
 function fail(msg){pause('');close();show(msg,'다시 연결')}
 function loop(id){
   let stamp=-1
   last=performance.now()
   function frame(now){
     if(id!==turn)return
     if(v.readyState>=2&&v.videoWidth&&v.currentTime!==stamp&&!document.hidden){
       stamp=v.currentTime
       if(now-last>450)pause('잠시 멈추세요')
       last=now
       try{
         const res=model.detectForVideo(v,now)
         const packet=motion.read(res,now,v.videoWidth/v.videoHeight)
         if(packet.hint){if(tracked)pause(packet.hint);else show(packet.hint,null,true)}
         else if(performance.now()-now>420)pause('잠시 멈추세요')
         else{
           if(!tracked){tracked=true;v.className='off';ui.hidden=true;hooks.ready(packet)}
           hooks.pose(packet)
         }
       }catch(e){hooks.error?.(e);fail('동작 인식 오류');return}
     }
     if(v.requestVideoFrameCallback)v.requestVideoFrameCallback(frame)
     else requestAnimationFrame(frame)
   }
   requestAnimationFrame(frame)
 }
 const timer=setInterval(()=>{
   if(!stream||starting||document.hidden)return
   if(performance.now()-last>350&&tracked)pause('카메라 확인 중')
   if(performance.now()-last>4500)fail('카메라 연결이 끊겼습니다')
 },120)
 document.addEventListener('visibilitychange',()=>{
   if(!stream&&!starting)return
   if(document.hidden){hidden=true;pause('잠시 멈추세요')}
   else if(hidden){hidden=false;last=performance.now();v.play().catch(()=>{if(stream)fail('카메라를 다시 연결하세요')})}
 })
 window.addEventListener('pagehide',()=>{if(stream||starting)fail('카메라를 다시 연결하세요')})
 let first=true
 button.onclick=async()=>{
   if(first){first=false;hooks.prime?.();show('','카메라 연결');return}
   const id=++turn;starting=true;show('연결 중')
   try{
     hooks.audio?.()
     const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'user'},width:{ideal:640},height:{ideal:480},frameRate:{ideal:30,max:30}}})
     if(id!==turn){s.getTracks().forEach(t=>t.stop());return}
     stream=s;const track=s.getVideoTracks()[0]
     if(track.getSettings().facingMode==='environment')throw Error('rear')
     track.onended=()=>{if(turn===id)fail('카메라 연결이 끊겼습니다')}
     track.onmute=()=>{if(turn===id)pause('카메라 확인 중')}
     v.muted=true;v.srcObject=s;await v.play()
     show('준비 중',null,true)
     const init=async()=>{
       if(!model)model=await PoseLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(new URL('./pose/wasm',import.meta.url).href),
        {baseOptions:{modelAssetPath:new URL('./pose/lite.task',import.meta.url).href,delegate:'CPU'},runningMode:'VIDEO',numPoses:2,minPoseDetectionConfidence:.57,minTrackingConfidence:.55})
     }
     await Promise.all([init(),hooks.load?.()])
     if(id===turn){starting=false;loop(id)}
   }catch(e){hooks.error?.(e);if(turn===id)fail(e.name==='NotAllowedError'?'카메라 접근을 허용하세요':stream?'준비 실패 · 다시 시도하세요':'전면 카메라를 확인하세요')}
 }
 return ()=>{close();clearInterval(timer);ui.hidden=true}
}