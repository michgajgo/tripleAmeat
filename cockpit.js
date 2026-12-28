import {twill} from './finishes.js'
import {brass} from './apx-livery.js'
import {teamMap,reskin} from './team-paint.js'
import {teams} from './teams.js'
import * as T from 'three'
import {assembly,grid,material,surface,V} from './cockpit-mesh.js'
import {driver,backPanel} from './driver-hands.js'
import {controls} from './steering-wheel.js'
import {shaft} from './steering-layout.js'
import {clamp,ease} from './track.js'

function finishes(id){
  // 2x2 twill carbon weave. Alternating warp and weft highlights give the
  // material readable depth under the floodlights instead of a flat black fill.
  const fibres=surface(256,256,g=>{
    g.fillStyle='#0d0f14';g.fillRect(0,0,256,256)
    const cell=16
    for(let y=0;y<256;y+=cell)for(let x=0;x<256;x+=cell){
      const row=y/cell,col=x/cell,warp=(row+col)%4<2
      const grad=warp?g.createLinearGradient(x,y,x+cell,y):g.createLinearGradient(x,y,x,y+cell)
      if(warp){grad.addColorStop(0,'#191d24');grad.addColorStop(.5,'#303640');grad.addColorStop(1,'#191d24')}
      else{grad.addColorStop(0,'#111419');grad.addColorStop(.5,'#222730');grad.addColorStop(1,'#111419')}
      g.fillStyle=grad;g.fillRect(x+1,y+1,cell-2,cell-2)
      g.strokeStyle='rgba(255,255,255,.05)';g.lineWidth=1
      for(let k=3;k<cell-2;k+=4){
        g.beginPath()
        if(warp){g.moveTo(x+1,y+k);g.lineTo(x+cell-1,y+k)}else{g.moveTo(x+k,y+1);g.lineTo(x+k,y+cell-1)}
        g.stroke()
      }
    }
    const sheen=g.createLinearGradient(0,0,256,256)
    sheen.addColorStop(0,'#ffffff0b');sheen.addColorStop(.5,'#ffffff00');sheen.addColorStop(1,'#ffffff07')
    g.fillStyle=sheen;g.fillRect(0,0,256,256)
  })
  fibres.wrapS=fibres.wrapT=T.RepeatWrapping;fibres.repeat.set(3,3);fibres.anisotropy=8
  const weave=twill(5,5)
  const carbon=new T.MeshPhysicalMaterial({color:0xe4e9f1,map:fibres,normalMap:weave,normalScale:new T.Vector2(.36,.36),roughness:.42,metalness:.07,clearcoat:.43,clearcoatRoughness:.29,envMapIntensity:.9})
  const halo=new T.MeshStandardMaterial({color:0xb2b6bf,map:fibres,normalMap:weave,normalScale:new T.Vector2(.23,.23),roughness:.635,metalness:.055,envMapIntensity:.54})
  const podMat=new T.MeshPhysicalMaterial({color:0xd5dbe3,map:fibres,normalMap:weave,normalScale:new T.Vector2(.28,.28),roughness:.32,metalness:.08,clearcoat:.64,clearcoatRoughness:.18,envMapIntensity:.91})
  // Soft alcantara grain for the cockpit padding and dash brow.
  const suede=surface(128,128,g=>{
    g.fillStyle='#111318';g.fillRect(0,0,128,128)
    for(let i=0;i<7500;i++){
      const v=18+Math.random()*54
      g.fillStyle=`rgba(${v},${v+2},${v+8},${.13+Math.random()*.24})`
      g.fillRect(Math.random()*128,Math.random()*128,1+Math.random()*2,1)
    }
  })
  suede.wrapS=suede.wrapT=T.RepeatWrapping;suede.repeat.set(9,7);suede.anisotropy=4
  const lining=new T.MeshStandardMaterial({color:0x8d95a4,map:suede,roughness:.94,metalness:.02,envMapIntensity:.14,bumpMap:suede,bumpScale:.00065})
  // Dark alcantara for the dashboard binnacle and cockpit cavity.
  const dashMat=new T.MeshStandardMaterial({color:0x9da4b4,map:suede,roughness:.93,metalness:.05,envMapIntensity:.16,bumpMap:suede,bumpScale:.0007,side:T.DoubleSide})
  const rubber=material(0x1c1e25,.65,.09,{envMapIntensity:.34})
  const rim=material(0x2c313a,.3,.78,{envMapIntensity:.95})
  const metal=material(0xa9b0ba,.24,.82,{envMapIntensity:1.08}),white=material(0xfdf5e9,.34,.16,{envMapIntensity:.6})
  const gold=material(brass,.31,.49,{envMapIntensity:.92})
  const visor=new T.MeshStandardMaterial({color:0xc5dfef,metalness:.96,roughness:.103,envMapIntensity:1.9})
  const livery=new T.MeshPhysicalMaterial({map:teamMap(id,'cockpit'),roughness:.22,metalness:.31,clearcoat:.88,clearcoatRoughness:.115,envMapIntensity:1.16})
  livery.side=T.DoubleSide
  // Matte black canopy underside. Pure black and unlit, so the top of the
  // viewport stays dark like the helmet/halo surround in the photo.
  const shell=new T.MeshBasicMaterial({color:0x000000,side:T.DoubleSide,fog:false,toneMapped:false})
  return {id,carbon,lining,dashMat,rubber,rim,metal,white,gold,visor,halo,podMat,livery,shell}
}

function tub(group,m){
  const {add,skin,block,tube,finish}=assembly(group)
  const {carbon,dashMat,visor,halo,livery,shell}=m
  // Lift the canopy and flatten its dip so the exit of a corner is visible
  // without changing the eye line, wheel or dashboard framing.
  const crownLift=.146
  const Y_H=x=>1.046+crownLift+.082*(1-Math.exp(-Math.pow(Math.abs(x)/.32,1.32)))-.042*Math.max(0,Math.abs(x)-.62)
  const Z_H=x=>-.82+.38*Math.pow(Math.min(Math.abs(x),1.05),1.65)+.32*Math.max(0,Math.abs(x)-1.05)
  const arch=[]
  for(let i=-14;i<=14;i++){
    const x=i/14*1.8
    arch.push([x,Y_H(x),Z_H(x)])
  }
  tube(halo,arch,.023,52,18)
  // Matte black canopy underside fills the top of the view above the halo.
  group.add(new T.Mesh(grid(84,9,(u,v)=>{
    const x=-1.8+3.6*u,zf=Z_H(x)+.008,yf=Y_H(x),yb=yf+2.25,zb=zf+.075
    return [x,yf+(yb-yf)*Math.pow(v,.9),zf+(zb-zf)*v]
  }),shell))
  // Centre pillar flares into the arch at the top and widens into the cowl at
  // its base, with the small oval recess just below the arch junction.
  skin(halo,[
    [0,.774,-.556,.013,.015],
    [0,.805,-.578,.018,.024],
    [0,.861,-.598,.012,.022],
    [0,.92,-.621,.010,.021],
    [0,.975,-.654,.011,.021],
    [0,1.001,-.69,.021,.024],
    [0,1.027,-.748,.067,.034],
    [0,1.061,-.805,.146,.045],
  ].map(([x,y,z,w,d])=>[x,y+crownLift*clamp((y-.85)/.211,0,1),z,w,d]),36,true)
  block(halo,[0,1.065+crownLift,-.705],.046,.057,.023,.011)
  block(shell,[0,1.065+crownLift,-.692],.034,.04,.007,.009)
  block(m.rim,[0,1.066+crownLift,-.686],.009,.009,.006,.003)
  // Rolled gold trim around the cockpit opening, sharing the lining's edge.
  const edge=x=>.774-.34*x*x-.031*(1-Math.exp(-x*x*17))
  const back=x=>-.556+.48*x*x
  add(livery,grid(74,20,(u,v)=>{
    const x=(u-.5)*1.27*(1+.28*v)
    return [x,edge(x)+(.022+.085*x*x)*Math.sin(v*Math.PI)-.028*v*v,back(x)-.33*v]
  }))
  add(dashMat,grid(74,8,(u,v)=>{
    const x=(u-.5)*1.27
    return [x,edge(x)-v*.85,back(x)+.018*v]
  },true))
  // Rolled carbon edge and fasteners sit below the unchanged sight line.
  const seal=[]
  for(let i=-28;i<=28;i++){
    const x=i*.022
    seal.push([x,edge(x)-.005,back(x)+.001])
  }
  tube(carbon,seal,.005,60,8)
  tube(m.gold,seal.map(([x,y,z])=>[x,y+.007,z-.002]),.0024,60,7)
  for(const side of [-1,1]){
    for(const x of [.115,.314]){
      add(m.rim,new T.CylinderGeometry(.006,.006,.004,14).rotateX(Math.PI/2),x*side,edge(x)-.017,back(x)+.003)
      add(m.metal,new T.CylinderGeometry(.003,.003,.004,6).rotateX(Math.PI/2),x*side,edge(x)-.017,back(x)+.004)
    }
  }
  // Close the return at each shoulder when looking through a hairpin.
  for(const sign of [-1,1]){
    add(dashMat,grid(12,3,(u,v)=>{
      const x=.631+.1*u
      return [x*sign,edge(.631)+.05*u-v*.84,back(.631)+u*.46+.018*v]
    },sign>0))
    add(livery,grid(12,3,(u,v)=>[
      sign*(.631+.1*u+v*.13),edge(.631)+.05*u-.018*v,back(.631)+u*.46-.27*v
    ],sign>0))
  }
  // Steering column behind the wheel.
  tube(carbon,[[0,.672,-.67],[0,.741,-.34]],.021,12,12)
  for(const side of [-1,1]){
    tube(m.gold,[[side*.285,.692,-.72],[side*.364,.71,-.893],[side*.72,.742,-1.01],[side*.91,.755,-1.01]],.012,20,12)
    block(m.podMat,[side*.912,.76,-1.025],.285,.071,.106,.028,side*.045)
    // Convex glass resolves the sky gradient at the edges without scene reflections.
    add(visor,grid(24,8,(u,v)=>{
      const x=(u-.5)*.25,y=(v-.5)*.046
      return [side*.913+x,.762+y+x*side*.045,-.956-.68*x*x-4*y*y]
    }))
    tube(m.gold,[[side*.786,.793,-1.023],[side*.839,.803,-1.016],[side*.996,.807,-1.012],[side*1.032,.797,-1.016]],.003,14,7)
    tube(m.rim,[[side*.453,.73,-.965],[side*.62,.707,-.985],[side*.842,.732,-1.01]],.006,12,6)
    block(m.gold,[side*.915,.729,-1.015],.277,.009,.09,.004,side*.045)
    for(const y of [.28,.455])for(const z of [-1.12,-1.83])tube(carbon,[[side*.19,y,z],[side*.68,.372,-1.54]],.018,2,8)
  }
  finish()
}

export function makeCockpit(initial='apex'){
  const cabin=new T.Group(),wheel=new T.Group(),m=finishes(initial)
  tub(cabin,m);cabin.add(wheel)
  const updateDisplay=controls(wheel,m),moveArms=driver(wheel,cabin,m)
  function setTeam(id){
    const t=teams[id],gloves=m.gloves,apex=id==='apex'
    if(m.id!==id){
      reskin(m.livery.map,teamMap(id,'cockpit'))
      reskin(gloves.back.map,backPanel(id))
    }
    m.id=id
    m.gold.color.setHex(apex||id==='mclaren'?t.trim:t.paint)
    m.podMat.color.setHex(apex||id==='mclaren'?0xd5dbe3:id==='ferrari'?0xff4653:0x788aba)
    gloves.leather.color.setHex(t.suit)
    gloves.thread.color.setHex(apex?0xe9ae5c:0xffffff)
  }
  setTeam(initial)
  wheel.name='steeringWheel'
  wheel.position.set(0,shaft.y,shaft.z);wheel.rotation.order='XZY';wheel.rotation.x=shaft.tilt
  const motion={right:'pit',drs:0,tyre:0,pit:0,es:0,up:0,down:0,leftReach:0,rightReach:0}
  let left=1,right=1,pullUp=1,pullDown=1,previous,limiter,lastGear
  let nextRight=null,nextLeft=false
  let lean=0,dive=0,flutter=0
  const sway=V()
  function press(key){
    // Never teleport an extended thumb to a second switch.
    if(key==='drs'){
      if(left<1)nextLeft=true
      else left=0
    }else if(right<1)nextRight=key
    else{motion.right=key;right=0}
  }
  const reach=t=>ease(t/.36)*(1-ease((t-.62)/.38))
  // A second shift before the finger is home pulls again from where it is.
  const again=t=>t>=1?0:t>.62?.36*(1-(t-.62)/.38):Math.min(t,.36)
  const push=t=>ease((t-.36)/.085)*(1-ease((t-.53)/.09))
  function animate(car,gear,dt,aspect,reduced,clock){
    const wet=car.wet||0
    m.livery.clearcoatRoughness=.105-.05*wet
    m.livery.roughness=.214-.084*wet
    m.livery.envMapIntensity=1.18+.24*wet
    m.podMat.clearcoatRoughness=.149-.075*wet
    m.carbon.clearcoatRoughness=.235-.088*wet
    if(previous!==car){previous=car;left=right=pullUp=pullDown=1;nextRight=null;nextLeft=false;lean=dive=flutter=0}
    else{
      if(car.limiter!==limiter)press('pit')
      if(lastGear!==car.gear&&car.shift>0){
        if(car.gear>lastGear)pullUp=again(pullUp)
        else pullDown=again(pullDown)
      }
    }
    limiter=car.limiter;lastGear=car.gear
    const active=left<1||right<1||pullUp<1||pullDown<1
    left=Math.min(1,left+dt/.43);right=Math.min(1,right+dt/.43);pullUp=Math.min(1,pullUp+dt/.15);pullDown=Math.min(1,pullDown+dt/.15)
    if(right===1&&nextRight){motion.right=nextRight;nextRight=null;right=0}
    if(left===1&&nextLeft){left=0;nextLeft=false}
    motion.leftReach=reach(left);motion.rightReach=reach(right)
    motion.drs=push(left);motion.pit=motion.tyre=motion.es=0;motion[motion.right]=push(right)
    motion.up=reach(pullUp);motion.down=reach(pullDown)
    // Millimetres of compliance in the grip; never perturb camera or controls.
    const response=-Math.expm1(-dt*16)
    lean+=(clamp(car.load,-1,1)-lean)*response
    dive+=(clamp(-car.accel/34,-1,1)-dive)*response
    flutter+=(Math.min(1,Math.abs(car.speed)/48)*(car.kerb?1:.22)-flutter)*response
    wheel.position.x=reduced?0:-lean*.0017
    wheel.position.z=shaft.z-(reduced?0:.0024*dive)
    wheel.position.y=shaft.y-.006+.012*clamp((aspect-1.42)/.67,0,1)+(reduced?0:flutter*.0015*Math.sin(car.s*.79)-dive*.0016)
    const lock=clamp((Math.abs(car.steer)-.94)/.06,0,1)
    const rumble=lock*.009*Math.sin(performance.now()*.082)+car.lockSmoke*.007*Math.sin(car.spin*2)
    wheel.rotation.z=-clamp(car.wheelAngle*4.4,-1.31,1.31)-(reduced?0:rumble)
    // Load and road texture reach the shoulders, never the grip.
    sway.set(reduced?0:-lean*.014,reduced?0:flutter*.0022*Math.sin(car.s*1.13),reduced?0:-dive*.012)
    moveArms(motion,sway);updateDisplay(car,gear,motion,clock,reduced)
    return active||(!reduced&&(lock>0||car.limiter||car.service||!!car.control?.level))
  }
  return {mesh:cabin,animate,press,setTeam}
}
