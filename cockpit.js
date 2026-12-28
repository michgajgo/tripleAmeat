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
  const halo=new T.MeshStandardMaterial({color:0xb2b6bf,map:fibres,normalMap:weave,normalScale:new T.Vector2(.23,.23),roughness:.48,metalness:.12,envMapIntensity:.68})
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
  // The centre mark follows the metalwork, including under braking.
  const mark=surface(384,72,g=>{
    g.fillStyle='#f6f5ef';g.font='bold 51px Arial';g.textAlign='center'
    g.fillText('1Password',220,54,289)
    g.beginPath();g.arc(43,36,30,0,Math.PI*2);g.fill()
    g.clearRect(37,17,12,38)
  })
  // Perforated side padding stays readable in the footwell. Bake the
  // soft occlusion and the release label together on a single cloth sheet.
  const padding=surface(512,384,g=>{
    const fade=g.createLinearGradient(0,0,0,384)
    for(const [at,c] of [[0,'#0a0c10'],[.13,'#30333a'],[.34,'#1b1e23'],[1,'#050609']])fade.addColorStop(at,c)
    g.fillStyle=fade;g.fillRect(0,0,512,384)
    g.fillStyle='#04050a9c'
    for(let y=0;y<384;y+=6)for(let x=(y%12)/2;x<512;x+=7){
      g.beginPath();g.ellipse(x,y,1.6,2,.18,0,Math.PI*2);g.fill()
    }
    for(let i=0;i<2;i++){
      g.save();g.translate(i?428:84,75);g.rotate(i?1.22:-1.22)
      g.fillStyle='#0b0f18';g.fillRect(-46,-14,92,28)
      g.fillStyle='#bec2ce';g.font='bold 16px Arial';g.textAlign='center';g.fillText('PULL',0,6)
      g.restore()
    }
  })
  const liner=new T.MeshBasicMaterial({map:padding,toneMapped:false})
  const badge=new T.MeshBasicMaterial({map:mark,transparent:true,depthWrite:false,toneMapped:false})
  return {id,carbon,lining,dashMat,rubber,rim,metal,white,gold,visor,halo,podMat,livery,badge,liner}
}

function tub(group,m){
  const {add,skin,block,tube,finish}=assembly(group)
  const {carbon,dashMat,visor,halo,livery}=m
  // A closed aerofoil leaves a sightline above the halo. Keep the crest
  // continuous at the centre stay and sweep both ends back to the driver.
  const crownLift=.071
  const Y_H=x=>1.046+crownLift+.064*(1-Math.exp(-((x/.49)**2)))
  const Z_H=x=>-.82+.292*Math.pow(Math.min(Math.abs(x),1.15),1.75)+.28*Math.max(0,Math.abs(x)-1.15)
  const height=x=>.081-.024*Math.min(x*x,1)
  add(halo,grid(64,14,(u,v)=>{
    const x=(u-.5)*3.6,a=v*2*Math.PI
    return [x,Y_H(x)+height(x)*(1-Math.cos(a)),Z_H(x)+.044*Math.sin(a)]
  }))
  add(m.badge,grid(12,2,(u,v)=>{
    const x=(u-.5)*.242
    return [x,Y_H(x)+height(x)+.046*(.5-v),Z_H(x)+.046]
  },true))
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
  ].map(([x,y,z,w,d])=>[x,y+crownLift*clamp((y-.85)/.211,0,1),z,w,d]),22,true)
  block(halo,[0,1.013+crownLift,-.734],.032,.035,.021,.008)
  block(m.rim,[0,1.013+crownLift,-.721],.009,.009,.006,.003)
  // Tall lacquered shoulders and a concave carbon return.
  const edge=x=>.777-.063*x*x-.024*(1-Math.exp(-x*x*17))
  const back=x=>-.556+.68*x*x
  add(livery,grid(52,10,(u,v)=>{
    const x=(u-.5)*1.42*(1+.28*v)
    return [x,edge(x)+(.019+.044*x*x)*Math.sin(v*Math.PI)-.028*v*v,back(x)-.33*v]
  }))
  add(dashMat,grid(52,2,(u,v)=>{
    const x=(u-.5)*1.42
    return [x,edge(x)-v*.85,back(x)+.018*v]
  },true))
  // Rolled carbon edge and fasteners sit below the unchanged sight line.
  const seal=[]
  for(let i=-28;i<=28;i++){
    const x=i*.025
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
    const panel=grid(20,6,(u,v)=>{
      const t=sign>0?u:1-u,x=.183+.52*t
      return [sign*(x-.06*v),edge(x)-.041-.376*v-.042*t*t,
        back(x)+.022+(.274-.16*t)*v]
    },true)
    const uv=panel.attributes.uv
    for(let j=0;j<uv.count;j++)uv.setX(j,.5*uv.getX(j)+(sign<0?.5:0))
    add(m.liner,panel)
    add(dashMat,grid(12,3,(u,v)=>{
      const x=.707+.1*u
      return [x*sign,edge(.707)+.023*u-v*.84,back(.707)+u*.46+.018*v]
    },sign>0))
    add(livery,grid(12,3,(u,v)=>[
      sign*(.707+.1*u+v*.13),edge(.707)+.023*u-.018*v,back(.707)+u*.46-.27*v
    ],sign>0))
  }
  // Steering column behind the wheel.
  tube(carbon,[[0,.672,-.67],[0,.741,-.34]],.021,12,12)
  for(const side of [-1,1]){
    // Polished return below the mirror stalk. An inboard bead catches low sun.
    const rail=Array.from({length:16},(_,i)=>{
      const u=i/15,x=.28+.423*u
      return [side*x,edge(x)-.016-.048*u*u,back(x)+.022+.185*u*u]
    })
    tube(m.podMat,rail,.011,20,8)
    tube(m.gold,[[side*.285,.692,-.72],[side*.364,.71,-.893],[side*.79,.756,-.92],[side*1.059,.775,-.891]],.012,20,12)
    block(m.podMat,[side*1.064,.783,-.898],.285,.071,.106,.028,side*.045)
    // Convex glass resolves the sky gradient at the edges without scene reflections.
    add(visor,grid(24,8,(u,v)=>{
      const x=(u-.5)*.25,y=(v-.5)*.046
      return [side*1.065+x,.785+y+x*side*.045,-.829-.68*x*x-4*y*y]
    }))
    tube(m.gold,[[side*.938,.816,-.896],[side*.991,.826,-.889],[side*1.148,.830,-.885],[side*1.184,.820,-.889]],.003,14,7)
    tube(m.rim,[[side*.453,.73,-.965],[side*.62,.707,-.985],[side*.991,.754,-.898]],.006,12,6)
    block(m.gold,[side*1.067,.752,-.888],.277,.009,.09,.004,side*.045)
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
    m.livery.clearcoatRoughness=.083-.035*wet
    m.livery.roughness=.214-.084*wet
    m.livery.envMapIntensity=1.31+.29*wet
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
    wheel.rotation.z=-clamp(car.wheelAngle*4.4+car.steer*.31*clamp(Math.abs(car.speed)/50,0,1),-1.31,1.31)-(reduced?0:rumble)
    // Load and road texture reach the shoulders, never the grip.
    sway.set(reduced?0:-lean*.014,reduced?0:flutter*.0022*Math.sin(car.s*1.13),reduced?0:-dive*.012)
    moveArms(motion,sway);updateDisplay(car,gear,motion,clock,reduced)
    return active||(!reduced&&(lock>0||car.limiter||car.service||!!car.control?.level))
  }
  return {mesh:cabin,animate,press,setTeam}
}
