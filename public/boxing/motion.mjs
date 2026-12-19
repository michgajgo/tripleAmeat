const clip=(v,m=1)=>Math.max(-m,Math.min(m,v))
const mean=(a,k)=>a.reduce((s,x)=>s+x[k],0)/a.length
const length=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const visible=(p,t=.58)=>p && (p.visibility??1)>=t && p.x>.01 && p.x<.99 && p.y>.01 && p.y<.99
const axis=v=>clip((Math.abs(v)-.055)*6,1)*Math.sign(v)*(Math.abs(v)>.055)
export class Motion{
 constructor(){this.reset()}
 reset(keep=false){
   this.samples=[];this.base=null;this.history=[];this.armed=[false,false]
   this.last=[-1e5,-1e5]; if(!keep)this.lead=null
 }
 read({landmarks:poses,worldLandmarks:world},t,aspect=1){
   if(poses.length!==1)return this.lost(poses.length?'한 명만 화면 안에':'화면 가운데로')
   const p=poses[0],q=world[0]
   if(!q||![0,11,12,23,24].every(i=>visible(p[i],.56)))return this.lost('한 걸음 뒤로')
   let x=(p[11].x+p[12].x)/2,y=(p[11].y+p[12].y)/2,h=((p[23].y+p[24].y)/2-y)
   const w=(p[11].x-p[12].x)*aspect
   if(h<.145||w<.08)return this.lost('조금 더 가까이')
   if(h>.54||p[0].y<.08||x<.17||x>.83)return this.lost('한 걸음 뒤로')
   const arms=[0,1].map(i=>{
     const s=q[11+i],e=q[13+i],r=q[15+i],a=p[15+i]
     const ok=visible(p[13+i],.55)&&visible(a,.6)
     const dx=(a.x-x)*aspect/h,up=(y-a.y)/h,z=(s.z-r.z)/.55
     return {ok,dx,up,z,ez:(s.z-e.z)/.55,rot:-s.z/.55,
       reach:length(s,r)/Math.max(.25,length(s,e)+length(e,r)),high:ok&&up>-.08&&Math.abs(dx)<.61&&z<.83}
   })
   const frame={x,y,w,h,t,arms,bias:q[12].z-q[11].z}
   if(!this.base){
     if(!arms.every(a=>a.ok))return this.lost('두 손을 보여 주세요')
     const f=this.samples[0]
     if(f&&(Math.abs(f.x-x)+Math.abs(f.y-y)+Math.abs(f.h-h)>.07 || arms.some((a,i)=>Math.abs(a.up-f.arms[i].up)>.34)))this.samples=[]
     this.samples.push(frame)
     if(this.samples.length<7||t-this.samples[0].t<780)return {hint:'앞손을 조금 내밀고 잠시 멈추세요'}
     const b=this.samples
     this.base={x:mean(b,'x'),h:mean(b,'h'),w:mean(b,'w')}
     this.lead??=(mean(b,'bias')+.23*mean(b.map(f=>({d:f.arms[0].z-f.arms[1].z})),'d')>=0?0:1)
     this.samples=[]
   }
   const events=[]
   this.history=this.history.filter(f=>t-f.t<320)
   for(const [i,a] of arms.entries()){
     if(!a.ok){this.armed[i]=false;continue}
     const prior=this.history.filter(f=>t-f.t>=55&&t-f.t<310&&f.arms[i].ok)
     if(!this.armed[i]&&t-this.last[i]>245&&a.z<.69&&(a.reach<.84||a.up<-.24))this.armed[i]=true
     if(!this.armed[i]||a.up<-.99||a.up>.69||prior.length<2)continue
     for(const f of prior){
       const b=f.arms[i],dt=t-f.t,dz=a.z-b.z,across=(b.dx-a.dx)*(i?-1:1),elbow=a.ez-b.ez,turn=a.rot-b.rot
       const drive=elbow>.085||turn>.045
       const straight=drive&&a.z>.68&&a.reach>.842&&dz>.27&&dz/dt>.00135&&a.reach-b.reach>.074&&Math.abs(a.dx)<.8
       const hook=drive&&across>.38&&across/dt>.0021&&a.reach<.94&&a.z>.29&&a.up>-.33&&b.up>-.4&&Math.abs(a.dx)<.57&&elbow>.02
       if((straight===hook)||this.history.some(v=>v.t>f.t&&!v.arms[i].ok))continue
       events.push({i,type:hook?'hook':i===this.lead?'jab':'cross',low:a.up<-.72,body:a.up<-.29,ms:dt})
       this.armed[i]=false;this.last[i]=t;break
     }
   }
   this.history.push(frame)
   const b=this.base
   return {t,arms,lead:this.lead,events,guard:arms.every(a=>a.high),side:axis((b.x-x)*aspect/b.h),
     step:axis((h/b.h-1)*.8+(w/b.w-1)*.2),uncertain:arms.some(a=>!a.ok)}
 }
 lost(hint){this.reset(true);return {hint}}
}