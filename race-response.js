import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {at,wrap,length,barrierX,tracksideX,clamp,ease,steeringCurve,roadHalf,pitEntry,apronEnd} from './track.js'
import {parked} from './race-control.js'

const gap=(a,b)=>wrap(a-b+length/2)-length/2
const up=new T.Vector3(0,1,0),look=new T.Vector3()
function place(obj,s,x,offset=0){
  at(s,x,.025,obj.position);obj.lookAt(at(s+1.3,x+offset,.025,look))
}
const names=['녹색기','황색기','더블 황색기','VSC','세이프티 카']
const orders={ending:'곧 재개 · 추월 금지',wait:'투입 대기 · 추월 금지',out:'합류 중 · 추월 금지',train:'대열 유지 · 추월 금지',unlap:'언랩 진행 · 대열 유지',in:'이번 랩 피트 복귀',return:'계측선까지 추월 금지'}
export const hoistHeight=work=>2.25*ease(((work||0)-.42)/.38)

function message(el,state,rule,c){
  const level=state?.level||0,show=!!(state&&(state.green>0||rule||level>=3))
  if(el.hidden===show)el.hidden=!show
  if(!show)return
  const job=state.job,clear=!level||!!rule?.pass
  let detail=orders[state.phase]||`${rule?.limit||120} km/h · 추월 금지`
  if(!level)detail='레이스 재개'
  else if(rule?.hoist!=null)detail='견인 중 · 피트로 이동'
  else if(rule?.pass)detail=rule.pass==='wave'?'왼쪽으로 통과':'언랩 · 대열 뒤로 복귀'
  else if(c.pit)detail='피트레인 · 100 km/h'
  else if(job&&gap(job.s,c.s)>-10&&gap(job.s,c.s)<125)detail=`${job.tow?'견인':job.kind==='barrier'?'방호벽 수리':'사고 수습'} · ${job.x>=0?'왼쪽':'오른쪽'} 통과`
  else if(state.wet)detail='폭우 · 추월 금지'
  else if(state.phase==='train'&&rule?.scGap!=null)detail=`앞차 간격 ${rule.scGap} m · 추월 금지`
  if(el.firstChild.textContent!==names[level])el.firstChild.textContent=names[level]
  if(el.lastChild.textContent!==detail)el.lastChild.textContent=detail
  if(el.dataset.clear!==String(clear))el.dataset.clear=String(clear)
}

// Source is Y-up, the nose points along +Z. Bake the authored transforms
// once, combining static meshes by material, not across moving wheel hubs.
async function amg(root,redraw){
  const {scene}=await new GLTFLoader().loadAsync(new URL('./art/safety.glb',import.meta.url).href)
  scene.updateMatrixWorld(true)
  const groups=new Map(),wheels=[],brakes=[]
  scene.traverse(o=>{
    if(!o.isMesh)return
    const name=o.parent.name,m=o.material,geo=o.geometry.clone().applyMatrix4(o.matrixWorld)
    let holder=root
    if(/^LOD_A_(TYRE|WHEEL)/.test(name)){
      geo.computeBoundingBox()
      const center=geo.boundingBox.getCenter(new T.Vector3()),x=Math.sign(center.x)*.858,z=center.z>0?1.378:-1.255
      holder=wheels.find(w=>w.position.x===x&&w.position.z===z)
      if(!holder){holder=new T.Group();root.add(holder);wheels.push(holder);holder.position.set(x,.334,z)}
      geo.translate(-x,-.334,-z)
    }
    const part=name.includes('BRAKES_')?'brake':name.includes('LIT_HEADLIGHT')?'head':m.name
    const id=holder.id+':'+part
    if(!groups.has(id))groups.set(id,{holder,part,mat:m.clone(),geos:[]})
    groups.get(id).geos.push(geo)
  })
  for(const {holder,part,mat,geos} of groups.values()){
    const body=part.includes('_ext'),glass=part.includes('window')
    mat.roughness=body?.26:glass?.17:part.includes('tyre')?.88:.43
    mat.metalness=body?.48:glass?.25:part.includes('wheel')?.65:.09
    if(glass)mat.depthWrite=false
    if(part==='brake'){mat.emissive.set(0xff1706);brakes.push(mat)}
    if(part==='head'){mat.emissiveMap=mat.map;mat.emissive.set(0xdaf3ff);mat.emissiveIntensity=2.3}
    const mesh=new T.Mesh(mergeGeometries(geos),mat)
    mesh.castShadow=!glass;mesh.receiveShadow=true;holder.add(mesh)
    for(const g of geos)g.dispose()
  }
  const light=new T.MeshBasicMaterial({toneMapped:false}),bar=new T.Group()
  root.add(bar)
  const canvas=document.createElement('canvas');canvas.width=canvas.height=96
  const ctx=canvas.getContext('2d'),glow=ctx.createRadialGradient(48,48,0,48,48,48)
  glow.addColorStop(0,'#fff');glow.addColorStop(.22,'#ffffff75');glow.addColorStop(1,'#ffffff00');ctx.fillStyle=glow;ctx.fillRect(0,0,96,96)
  const map=new T.CanvasTexture(canvas),flare=new T.SpriteMaterial({map,toneMapped:false,blending:T.AdditiveBlending,depthWrite:false})
  for(const sign of [-1,1]){
    const led=new T.Mesh(new T.BoxGeometry(.41,.091,.207),light),halo=new T.Sprite(flare)
    led.position.set(sign*.29,1.385,-.75);halo.position.set(sign*.29,1.435,-.75);halo.scale.setScalar(1.06);bar.add(led,halo)
  }
  const shadow=new T.Mesh(new T.PlaneGeometry(3.35,6.7),new T.MeshBasicMaterial({map,color:0,transparent:true,opacity:.95,depthWrite:false}))
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.015;root.add(shadow)
  let last=0,spin=0
  redraw()
  return (sc,dt,t,reduced)=>{
    const green=sc.signal==='green',lit=green||reduced||t%.68<.13||t%.68>.21&&t%.68<.36
    bar.visible=sc.signal!=='off'&&lit
    light.color.set(green?0x31ff64:0xffbc10);flare.color.copy(light.color)
    for(const mat of brakes)mat.emissiveIntensity=sc.v<last-.05||sc.v<1?2.1:.34
    last=sc.v;spin=(spin+sc.v*dt/.334)%(2*Math.PI)
    for(const hub of wheels)hub.rotation.set(spin,hub.position.z>0?-steeringCurve[Math.floor(sc.s)]*2.65:0,0,'YXZ')
  }
}

// One pooled crew. A single draw per shape covers all suits, joints, face
// shields, tools and the recovery arm, even with both yellow flags flying.
function marshals(scene){
  const group=new T.Group();scene.add(group)
  const paint=new T.MeshStandardMaterial({roughness:.64}),bright=new T.MeshBasicMaterial({toneMapped:false})
  function batch(geo,m=paint){
    const mesh=new T.InstancedMesh(geo,m,224);mesh.frustumCulled=false;mesh.castShadow=m===paint;mesh.receiveShadow=true;group.add(mesh);return mesh
  }
  const ball=batch(new T.SphereGeometry(.5,12,9)),box=batch(new T.BoxGeometry()),rod=batch(new T.CylinderGeometry(.49,.5,1,10)),flag=batch(new T.BoxGeometry(),bright)
  const color=new T.Color(),pose=new T.Object3D(),base=new T.Matrix4(),mat=new T.Matrix4(),vec=new T.Vector3()
  const suit=0xfc4909,vest=0xff7922,strip=0xe6eddc,ink=0x192027,steel=0xa7b0b9,amber=0xffb520
  function part(mesh,tint,x,y,z,w,h,d,angle=0){
    pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.rotation.set(angle,0,0);put(mesh,tint)
  }
  function put(mesh,tint){
    pose.updateMatrix();mat.multiplyMatrices(base,pose.matrix)
    const i=mesh.count++;mesh.setMatrixAt(i,mat);mesh.setColorAt(i,color.set(tint))
  }
  function link(tint,w,x,y,z,a,b,c,mesh=rod){
    vec.set(a-x,b-y,c-z);pose.scale.set(w,vec.length()+.012,w);pose.position.set((a+x)/2,(b+y)/2,(c+z)/2)
    pose.quaternion.setFromUnitVectors(up,vec.normalize());put(mesh,tint)
  }
  function human(t,task,run,work,double){
    const wave=task==='flag',pickup=task==='pick',blower=task==='blow'
    const swing=Math.sin(t*12)*run,lean=work*(pickup?.64:.23)+.15*run,bob=.047*run*Math.abs(swing),hip=.91-.24*lean+bob
    const chest=hip+.44-.41*lean,nose=lean*.72
    for(const side of [-1,1]){
      const x=side*.115,step=swing*side,k=.51-.14*lean+bob,heel=.085+Math.max(0,-Math.cos(t*12)*side)*run*.22
      const foot=.075*side+.36*step,joint=.105+.2*step+.24*lean
      link(suit,.186,x,hip,0,x,k,joint);link(suit,.15,x,k,joint,x,heel,foot)
      link(strip,.156,x,k*.5+heel*.5,(joint+foot)*.5,x,k*.39+heel*.61,joint*.39+foot*.61)
      part(ball,suit,x,k,joint,.168,.18,.172);part(box,ink,x,heel,foot+.045,.16,.136,.29)
      const shoulder=side*.213,ex=side*.29,ez=nose+.055-.24*step
      const waving=wave&&(double||side>0),twist=.6*Math.sin(6*t+side*.4)
      let hx=side*.25,hz=nose+.32-.22*step,hy=chest-.32
      if(waving){hx=side*.57;hy=chest+.21+twist*.45;hz=.14}
      else if(work){hx=side*.07+.16*Math.sin(t*6);hy=chest-.24+(pickup?-.24:side*.12);hz=nose+.4}
      const ey=waving?chest+twist*.23:chest-.27
      link(suit,.147,shoulder,chest,nose,ex,ey,ez);part(ball,suit,ex,ey,ez,.151,.154,.153)
      link(vest,.133,ex,ey,ez,hx,hy,hz);part(ball,ink,hx,hy,hz,.12,.146,.136)
      if(waving){
        const tip=hx+side*.46,top=hy+.75+twist*.42
        link(steel,.026,hx,hy,hz,tip,top,.3)
        for(let i=0;i<9;i++)part(flag,0xffdc05,tip+side*i*.088,top-.22+.11*Math.sin(i*.6-t*8),.3+.068*Math.sin(i*.94-t*10),.103,.5,.065)
      }
    }
    part(ball,suit,0,hip+.055,.035,.428,.35,.34)
    part(ball,vest,0,chest-.14,nose*.72,.498,.62,.367,lean)
    part(rod,ink,0,hip+.12,.09*lean,.446,.066,.355,lean)
    for(const h of [0,.104])part(rod,strip,0,chest-.165+h,nose*.72+h*lean,.49,.043,.385,lean)
    part(ball,ink,0,chest+.16,nose+.05,.27,.29,.29)
    part(ball,0xeff3f4,0,chest+.295,nose+.088,.345,.353,.361)
    part(ball,0x202a32,0,chest+.282,nose+.185,.32,.173,.218,-.14)
    part(ball,strip,0,chest+.347,nose+.189,.354,.045,.28)
    part(box,ink,-.172,chest+.27,nose+.076,.053,.126,.1)
    if(wave||pickup)return
    const sweep=work*Math.sin(t*6),end=.49*sweep,h=work?.064:.33
    if(blower){
      part(box,ink,0,chest-.12,nose-.263,.34,.44,.23,lean);part(ball,suit,0,chest-.11,nose-.35,.32,.32,.16)
      link(ink,.094,-.1,chest-.2,nose+.29,end,h+.08,1.2);link(ink,.13,end,h+.08,1.2,end,h,1.38)
    }else{
      link(steel,.034,-sweep*.09,chest+.17,nose+.3,end,h,1.01)
      part(box,amber,end,h+.046,1.01,.54,.06,.13);part(box,ink,end,h-.008,1.01,.527,.09,.135)
    }
  }
  const anchor=new T.Group()
  function origin(s,x,yaw){place(anchor,wrap(s),x);anchor.rotateY(yaw);anchor.updateMatrix();base.copy(anchor.matrix)}
  function edge(s,sign){return (s>=pitEntry||s<apronEnd)&&sign>0?roadHalf+.4:tracksideX(s,sign*barrierX)-sign*.72}
  function crane(job,side){
    origin(job.s,side,0)
    const d=side-job.x,height=hoistHeight(job.work)
    part(box,ink,0,.47,0,2.24,.62,4.5);part(box,amber,0,1.12,0,2.28,.79,3.96)
    for(const x of [-1,1])for(const z of [-1.45,1.45])part(ball,ink,x,.45,z,.58,.93,.93)
    part(box,amber,0,1.99,1.45,2.1,1.36,1.15);part(box,0x294354,0,2.1,1.46,2.14,.77,1.18)
    link(amber,.43,0,1.23,0,d,6.3,0,box);link(steel,.21,0,.95,0,d*.62,4.48,0)
    link(ink,.043,d,6.32,0,d,2+height,0);part(box,amber,d,2+height,0,.24,.38,.27)
    for(const z of [-1.36,1.36])link(amber,.055,d,2+height,0,d,.39+height,z)
  }
  return (state,s,t)=>{
    const job=state?.job,near=job&&Math.abs(gap(job.s,s))<235
    group.visible=!!state
    if(!state)return
    for(const mesh of group.children)mesh.count=0
    // Fixed posts repeat around the lap. Render only the nearest ones.
    const spacing=length/Math.ceil(length/235),start=Math.floor(s/spacing)
    for(let i=start;i<=start+1;i++){
      const p=wrap(i*spacing)
      if(Math.abs(gap(p,s))>185)continue
      const alert=state.level>=3||job&&gap(job.s,p)>0&&gap(job.s,p)<270
      origin(p,edge(p,-1),-2.6)
      human(t,alert?'flag':'pick',0,0,state.level===2)
    }
    if(near){
      const sign=Math.sign(job.x)||1,side=edge(job.s,sign),access=ease(job.access),work=ease((job.access-.78)/.22)
      const target=sign*Math.min(Math.abs(side),Math.abs(job.x)+(job.tow?1.5:.82))
      const fixing=job.kind==='barrier'
      const post=wrap(job.s-32)
      origin(post,edge(post,sign),Math.PI+sign*.58);human(t,'flag',0,0,job.level>1)
      for(let i=0;i<(job.level<3?1:2);i++){
        const x=side+(target-side)*access,ds=(i?1:-1)*(4.3-3.05*access)
        origin(job.s+ds,x,(fixing?-1:1)*sign*1.57+(i?.34:-.34))
        human(t+i,fixing||job.tow||job.level<3?'pick':i?'blow':'sweep',Math.sin(access*Math.PI),work,false)
      }
      if(job.tow&&job.access>.2)crane(job,side+sign*2.45)
      if(fixing){
        origin(job.s,side+sign*.56,0)
        const dent=.58*(1-ease((job.work-.12)/.84))
        for(let h=.32;h<1.1;h+=.28)for(const z of [-2.7,2.7])link(steel,.2,0,h,z,sign*dent,h-.18*dent,0,box)
        for(const z of [-3,0,3])part(box,ink,0,.56,z,.22,1.12,.2)
      }
      // Small chips follow the sweep of the broom. Detached full-size parts
      // are removed separately from the actual collision pool on clearance.
      if(job.kind!=='stopped'&&!job.tow&&job.elapsed>1.1){
        origin(job.s,job.x,0)
        const n=job.level<3?5:27
        for(let i=0;i<n;i++){
          const f=ease(job.work*1.8-i/n*.8)
          if(f>=1)continue
          const x=Math.sin(51*i)*1.07*(1-f)+f*(job.x-side)
          const size=.052+.13*(i%7)/7
          part(box,job.kind==='foam'?strip:i%4?ink:steel,x,.03+f*(1-f)*.2,Math.cos(17*i)*2.4*(1-f),size,.039,size*.65,i*.7)
        }
      }
    }
    for(const mesh of group.children){mesh.visible=!!mesh.count;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true}
  }
}

export function raceResponse(scene,el,redraw,reduced){
  const car=new T.Group(),idle=parked();scene.add(car);car.visible=false
  let crew,animate,loading=false,t=0,pos=idle.s,side=idle.x,previous=null,last=0,tSinceSample=0
  return (state,c,dt)=>{
    message(el,state,c.control,c)
    if(!state){car.visible=false;crew?.(null);previous=null;return false}
    if(!loading){
      loading=true;crew=marshals(scene)
      amg(car,redraw).then(fn=>{animate=fn}).catch(error=>{
        console.warn('세이프티 카 모델을 불러오지 못했어요.',error)
        const body=new T.MeshStandardMaterial({color:0xabb4bc,metalness:.4,roughness:.29})
        const shape=(w,h,d,y,mat)=>{const part=new T.Mesh(new T.BoxGeometry(w,h,d),mat);part.position.y=y;car.add(part);return part}
        shape(1.96,.68,4.54,.49,body);shape(1.58,.53,2.38,1,new T.MeshStandardMaterial({color:0x1b2c38}))
        const lamp=shape(1,.12,.24,1.32,new T.MeshBasicMaterial())
        animate=sc=>{lamp.material.color.set(sc.signal==='green'?0x42ff72:0xffb800);lamp.visible=sc.signal!=='off'};redraw()
      })
    }
    t+=dt
    const sc=state.sc||idle
    if(!previous||Math.abs(gap(sc.s,pos))>12||sc.v===0){pos=sc.s;side=sc.x}
    else {
      // Extrapolate only between fresh updates, then close the network residual.
      if(sc.s!==previous.s||sc!==previous||last!==sc.s)tSinceSample=0
      tSinceSample+=dt
      if(tSinceSample<.14)pos=wrap(pos+sc.v*dt)
      pos=wrap(pos+gap(sc.s,pos)*Math.min(1,dt*12));side+=(sc.x-side)*Math.min(1,dt*15)
    }
    previous=sc;last=sc.s
    car.visible=!!animate&&Math.abs(gap(pos,c.s))<305
    if(car.visible){place(car,pos,side,clamp((sc.x-side)*.36,-.44,.44));animate(sc,dt,t,reduced)}
    crew(state,c.s,reduced?0:t)
    return !!state.level&&(car.visible||!!state.job&&Math.abs(gap(state.job.s,c.s))<230)
  }
}
