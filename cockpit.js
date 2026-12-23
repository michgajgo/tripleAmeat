import {armReach,FOREARM,UPPER} from './arm-reach.js'
import {twill} from './finishes.js'
import {wordmark,brass} from './apx-livery.js'
import {teamMap,reskin} from './team-paint.js'
import {teams} from './teams.js'
import * as T from 'three'
import {energyPercent} from './drive.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {clamp,ease} from './track.js'

const V=(...p)=>new T.Vector3(...p)
const material=(color,roughness=.55,metalness=.14,extra={})=>new T.MeshStandardMaterial({color,roughness,metalness,...extra})
function surface(w,h,paint){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
  paint?.(canvas.getContext('2d'))
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  return map
}
// Curved panel helper. u runs along the panel, v runs from its rear edge forward.
function grid(nu,nv,paint,flip=false){
  const pos=[],uv=[],idx=[]
  for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
    const u=i/nu,v=j/nv,[x,y,z]=paint(u,v)
    pos.push(x,y,z);uv.push(u,1-v)
  }
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
    const a=j*(nu+1)+i,b=a+1,c=a+nu+1,d=c+1
    if(flip)idx.push(a,c,b,b,c,d)
    else idx.push(a,b,c,b,d,c)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(idx);g.computeVertexNormals()
  return g
}

// Assemble each rigid part in local metres, then batch the small pieces by finish.
function assembly(parent){
  const pieces=new Map()
  function add(mat,geo,x=0,y=0,z=0){
    if(!pieces.has(mat))pieces.set(mat,[])
    geo.translate(x,y,z)
    if(!geo.index)geo.setIndex(Array.from({length:geo.attributes.position.count},(_,i)=>i))
    if(!mat.map&&!mat.bumpMap&&!mat.normalMap)geo.deleteAttribute('uv')
    pieces.get(mat).push(geo)
  }
  function block(mat,p,w,h,d,r=0,tilt=0){
    const box=r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d)
    add(mat,box.rotateZ(tilt),...p)
  }
  function dome(mat,p,w,h,d,tilt=0){add(mat,new T.SphereGeometry(1,13,8).scale(w,h,d).rotateZ(tilt),...p)}
  function tube(mat,points,r,n=12,segments=9){
    const path=points.length===2?new T.LineCurve3(...points.map(p=>V(...p))):new T.CatmullRomCurve3(points.map(p=>V(...p)))
    add(mat,new T.TubeGeometry(path,points.length===2?1:n,r,segments))
  }
  // Cross sections are ordered from far to near. Used for fairings and the soft glove shells.
  function skin(mat,sections,count=24,vertical=false){
    const xyz=[],uv=[],idx=[]
    sections.forEach(([x,y,z,w,h],i)=>{
      for(let j=0;j<=count;j++){
        const a=j*Math.PI*2/count,u=Math.cos(a)*w,v=Math.sin(a)*h
        xyz.push(x+u,vertical?y:y+v,vertical?z-v:z);uv.push(j/count,i/(sections.length-1))
        const k=xyz.length/3-1
        if(i&&j)idx.push(k-count-2,k-count-1,k-1,k-1,k-count-1,k)
      }
    })
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(idx);g.computeVertexNormals();add(mat,g)
  }
  function finish(){
    for(const [mat,list] of pieces){
      const piece=new T.Mesh(mergeGeometries(list),mat)
      piece.receiveShadow=true;parent.add(piece)
      for(const geo of list)geo.dispose()
    }
    pieces.clear()
  }
  return {add,block,dome,tube,skin,finish}
}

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
    [0,.861,-.598,.014,.022],
    [0,.92,-.621,.012,.021],
    [0,.975,-.654,.013,.021],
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
  // Steering column behind the wheel.
  tube(carbon,[[0,.67,-.67],[0,.67,-.46]],.021,12,12)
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

// The LCD is the only dynamic texture. Its glass, surround, keys, dials and
// driver all turn on the steering shaft, rather than tracking the viewport.
function instrument(wheel,m){
  const lcd=surface(384,184),g=lcd.image.getContext('2d')
  lcd.generateMipmaps=false;lcd.minFilter=T.LinearFilter
  const glass=new T.Mesh(new T.PlaneGeometry(.143,.0685),new T.MeshBasicMaterial({map:lcd,toneMapped:false}))
  glass.position.set(0,.018,.0275);wheel.add(glass)
  const row=new T.InstancedMesh(new T.SphereGeometry(.00365,12,8),new T.MeshBasicMaterial({toneMapped:false}),15)
  for(let i=0;i<15;i++)row.setMatrixAt(i,new T.Matrix4().makeTranslation((i-7)*.0092,.061,.026))
  wheel.add(row)
  const color=new T.Color()
  const polarizer=g.createLinearGradient(0,0,90,210)
  polarizer.addColorStop(0,'#cce5ff29');polarizer.addColorStop(.37,'#bdd7fa0a');polarizer.addColorStop(.375,'#92c9ef02');polarizer.addColorStop(1,'#18315b15')
  let previous='',lit=-1,lastGear,nextRefresh=0
  function text(s,x,y,size,tone='#f4f7ff'){
    g.font=`800 ${size}px 'Barlow Condensed',sans-serif`;g.fillStyle=tone;g.fillText(s,x,y)
  }
  return (car,gear)=>{
    const speed=Math.round(Math.abs(car.speed)*3.6),rpm=Math.round(car.rpm/100)*100
    const n=clamp(Math.round((car.rpm-6200)/418),0,15)
    if(n!==lit){
      for(let i=0;i<15;i++)row.setColorAt(i,color.setHex(i>=n?0x343942:i<5?0x2dff84:i<11?0xff3734:0x79cfff))
      row.instanceColor.needsUpdate=true;lit=n
    }
    // LEDs and gear shifts are immediate. The LCD upload is independent
    // of steering and of the display's presentation frequency.
    const now=performance.now()
    if(gear===lastGear&&now<nextRefresh)return
    const charge=energyPercent(car)
    const clock=Math.floor((car.elapsed||0)*10)
    const tyres=car.condition.rubber,life=Math.round(100*Math.min(tyres[0],tyres[1],tyres[2],tyres[3]))
    const key=`${m.id}/${life}/${clock}/${speed}/${gear}/${rpm}/${car.drs}/${car.eligible}/${car.limiter}/${car.tyre.code}/${car.lap}/${Math.round(car.gas*16)}/${Math.round(car.brake*16)}/${charge}/${car.boost}`
    if(previous===key)return
    previous=key;lastGear=gear;nextRefresh=now+32
    g.fillStyle='#04060a';g.fillRect(0,0,384,184)
    const ferrari=m.id==='ferrari'
    const mode=car.limiter?'PIT':car.drs||car.eligible?'DRS':car.boost?'OVT':'ERS'
    const light=car.limiter||car.boost?'#ffc157':car.drs?'#36ff90':car.eligible?'#7bffbf':'#72dfff'
    g.textAlign='center'
    g.fillStyle=ferrari?'#67707a':'#283340';g.fillRect(0,0,384,168)
    for(const x of [0,128,256]){
      g.fillStyle='#07090f';g.fillRect(x+2,2,124,33);g.fillRect(x+2,37,124,128)
    }
    g.fillStyle=ferrari?'#bc1725':'#1e334d';g.fillRect(2,119,124,46)
    g.fillStyle=ferrari?'#22ce77':'#213a50';g.fillRect(258,119,124,46)
    g.fillStyle=light;g.fillRect(130,157,124*charge/100,8)
    text(Math.floor(clock/600)+':'+String(Math.floor(clock/10)%60).padStart(2,'0')+'.'+clock%10,64,29,31,'#67ff9e')
    text(rpm,192,29,32,n>=12?'#ff5751':'#d7ebff')
    text('LAP '+car.lap,320,29,29)
    text(speed,64,102,72);text('KM/H',64,151,30)
    text(gear,192,139,122,gear==='R'?'#ff7258':n>=14?'#ffda42':'#fcfcff')
    text(mode,320,68,31,light);text(charge+'%',320,110,46)
    text(car.tyre.code+' '+life+'%',320,152,32,ferrari?'#071612':car.tyre.color)
    g.fillStyle='#50232b';g.fillRect(0,170,188,14);g.fillStyle='#143c37';g.fillRect(196,170,188,14)
    g.fillStyle='#ff3147';g.fillRect(188-car.brake*188,170,188*car.brake,14)
    g.fillStyle='#25ffa0';g.fillRect(196,170,188*car.gas,14)
    g.fillStyle=polarizer;g.fillRect(0,0,384,184)
    lcd.needsUpdate=true
  }
}

const buttons={drs:[-.095,.051],pit:[.095,.051],tyre:[.099,.024],es:[.097,-.004]}
function controls(wheel,m){
  const {add,block,dome,tube,finish}=assembly(wheel)
  const {lining,carbon,rim,rubber,white,metal,gold}=m
  const outline=[[0,.078],[.082,.078],[.113,.075],[.143,.064],[.155,.043],[.142,.024],[.122,.017],[.12,-.03],[.143,-.053],[.137,-.069],[.108,-.081],[.064,-.083],[.03,-.09]]
  const shape=new T.Shape([...outline,...outline.slice().reverse().map(([x,y])=>[-x,y])].map(([x,y])=>new T.Vector2(x,y)))
  const hub=new T.ExtrudeGeometry(shape,{depth:.029,bevelEnabled:true,bevelThickness:.004,bevelSize:.004,bevelSegments:3})
  // Give extruded parts their own weave scale in metres.
  const uv=hub.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*1.35,uv.getY(i)*5.4)
  add(carbon,hub,0,0,-.015)
  block(lining,[0,.019,.019],.167,.1,.011,.005)
  block(rim,[0,.018,.022],.151,.077,.009,.004)
  block(lining,[0,.018,.023],.147,.073,.008,.003)
  const paints=[0x28bed4,0x2d59ee,0xec2236,0xffb617,0x39cf88,0xaa4fd7].map(color=>material(color,.29,.23,{emissive:color,emissiveIntensity:.15}))
  const caps={},paddles=[]
  function disc(mat,x,y,z,r,d,edges=24){
    add(mat,new T.CylinderGeometry(r,r,d,edges).rotateX(Math.PI/2),x,y,z)
  }
  function screw(x,y){disc(metal,x,y,.023,.0027,.003,12);disc(lining,x,y,.025,.0016,.001,6)}
  block(rim,[0,.061,.022],.14,.011,.006,.003)
  for(let i=0;i<15;i++)disc(lining,(i-7)*.0092,.061,.025,.0043,.002,14)
  for(const sign of [-1,1]){
    const path=points=>points.map(([x,y,z])=>[sign*x,y,z])
    tube(rubber,path([[.123,.047,0],[.149,.05,0],[.161,.028,0],[.157,.001,0],[.156,-.03,0],[.151,-.057,0],[.115,-.064,0]]),.018,20,14)
    tube(white,path([[.111,.045,.015],[.136,.047,.015],[.147,.028,.016],[.144,.001,.016],[.143,-.028,.016],[.137,-.052,.016],[.104,-.06,.014]]),.0015,24,6)
    const paddle=new T.Group(),blade=assembly(paddle)
    paddle.position.set(sign*.071,.004,-.042);wheel.add(paddle);paddles.push(paddle)
    blade.block(rim,[sign*.042,0,0],.077,.089,.008,.003,-sign*.15)
    blade.block(metal,[sign*.073,0,.003],.012,.086,.007,.003,-sign*.15)
    blade.finish()
    tube(gold,path([[.123,.036,.018],[.133,.032,.02],[.133,.014,.02]]),.0044)
    for(let i=0;i<7;i++)block(metal,[sign*.13,.014+i*.0029,.023],.013,.001,.003,.0004)
    for(const [x,y] of [[.076,.063],[.073,-.031],[.112,-.063]])screw(sign*x,y)
    const keys=[[.095,.051],[.119,.05],[.099,.024],[.097,-.004],[.094,-.032]]
    keys.forEach(([x,y],i)=>{
      const action=i===0?(sign<0?'drs':'pit'):sign>0&&i===2?'tyre':sign>0&&i===3?'es':null
      const paint=paints[(i+(sign>0?3:0))%paints.length]
      disc(rim,sign*x,y,.019,.0125,.005)
      disc(lining,sign*x,y,.022,.0113,.006)
      add(metal,new T.TorusGeometry(.0099,.00063,5,24),sign*x,y,.025)
      if(action){
        const pad=new T.Group(),pieces=assembly(pad),shade=paint.clone()
        pad.name=action+'Button';pad.position.set(sign*x,y,.029);wheel.add(pad)
        pieces.add(shade,new T.CylinderGeometry(.0082,.0087,.007,24).rotateX(Math.PI/2),0,0,-.003)
        pieces.dome(shade,[0,0,0],.0082,.0082,.002)
        pieces.finish();caps[action]={pad,shade}
      }else{
        disc(paint,sign*x,y,.026,.0082,.007)
        dome(paint,[sign*x,y,.029],.0082,.0082,.002)
      }
    })
    tube(gold,path([[.007,.078,.019],[.071,.078,.019],[.109,.074,.019],[.132,.066,.019]]),.0012,14,6)
    for(let i=0;i<8;i++)disc(i<4?paints[0]:paints[2],sign*.08,.022-i*.006,.026,.00145,.002,8)
  }
  for(let j=-1;j<=1;j++){
    const x=j*.052,y=j?-.052:-.056,r=j?.018:.0235
    disc(rim,x,y,.02,r+.002,.009);disc(lining,x,y,.025,r,.005)
    for(let i=0;i<16;i++){
      const angle=(i/16)*Math.PI*2
      block(i<5?paints[0]:i>11?paints[2]:white,[x+Math.sin(angle)*r*.89,y+Math.cos(angle)*r*.89,.028],.0023,.004,.001,0,-angle)
    }
    disc(j?paints[j<0?1:4]:gold,x,y,.031,r*.65,.014,18)
    block(lining,[x,y,.039],r*.54,r*1.27,.01,.0025,.43*j-.28)
    block(white,[x+Math.sin(.28-.43*j)*r*.31,y+Math.cos(.28-.43*j)*r*.31,.044],.0016,r*.51,.001,0,.43*j-.28)
  }
  const lettering=surface(1400,900,g=>{
    g.translate(700,450);g.fillStyle='#f6f6f1';g.textAlign='center';g.textBaseline='middle'
    function label(text,x,y,size=37){g.font=`bold ${size}px Arial`;g.fillText(text,x*5000,-y*5000)}
    label('DRS',-.095,.068,41);label('PIT',.095,.068,41)
    label('STATUS  LEDS',0,.072,28)
    for(const sign of [-1,1]){
      const keys=sign<0?['N','R','+','−']:['P','TY','ES','−1']
      ;[[.119,.05],[.099,.024],[.097,-.004],[.094,-.032]].forEach(([x,y],i)=>label(keys[i],sign*x,y,35))
    }
    for(const [x,caption] of [[-.052,'DIFF'],[0,'STRAT'],[.052,'ENG']])label(caption,x,-.025,28)
  })
  add(new T.MeshBasicMaterial({map:lettering,transparent:true,depthWrite:false,toneMapped:false}),new T.PlaneGeometry(.28,.18),0,0,.0313)
  finish()
  const lcd=instrument(wheel,m)
  return (car,gear,motion)=>{
    lcd(car,gear)
    for(const key in caps){
      const {pad,shade}=caps[key],pressed=motion[key]
      pad.position.z=.029-.0032*pressed
      const active=(key==='drs'&&car.drs)||(key==='pit'&&car.limiter)||(key==='es'&&car.boost)
      shade.emissiveIntensity=pressed*.95+(active?.83:.15)
    }
    paddles[0].rotation.y=.125*motion.down;paddles[1].rotation.y=-.125*motion.up
  }
}

function backPanel(id){
  if(id!=='apex')return surface(1024,512,g=>{
    const t=teams[id],f=id==='ferrari'
    g.fillStyle=f?'#ce1426':id==='mclaren'?'#f86e00':'#192c4e';g.fillRect(0,0,1024,512)
    g.fillStyle='#141922';g.fill(new Path2D('M250 0H774L702 116Q512 200 322 116Z'))
    for(const s of [-1,1]){
      g.save();g.translate(512,0);g.scale(s,1)
      const seam=new Path2D('M124 0Q81 181 147 299L174 482')
      g.strokeStyle='#f5f4ef';g.lineWidth=12;g.stroke(seam)
      g.translate(22,0);g.setLineDash([6,5]);g.lineWidth=3;g.stroke(seam);g.restore()
    }
    g.fillStyle='#ffffff';g.textAlign='center';g.font='italic 900 98px Arial';g.fillText(t.number,512,263)
    g.fillStyle=t.stripe;g.fillRect(0,427,1024,16)
    for(let y=0;y<512;y+=5)for(let x=0;x<1024;x+=5){g.fillStyle='#07091a36';g.fillRect(x+(y%10?2:0),y,2,2)}
  })
  return surface(1024,512,g=>{
    g.fillStyle='#15151a';g.fillRect(0,0,1024,512)
    g.fillStyle='#37373e';g.fill(new Path2D('M297 0H727L642 477H382Z'))
    for(let i=-4;i<5;i++){
      g.strokeStyle='#14141a';g.lineWidth=4;g.beginPath();g.moveTo(512+i*45,0);g.lineTo(512+i*30,135);g.stroke()
    }
    g.fillStyle='#1b1c20';g.fill(new Path2D('M309 97Q512 182 715 97L650 409H374Z'))
    for(const s of [-1,1]){
      g.save();g.translate(512,0);g.scale(s,1)
      const shape=new Path2D('M238 68L127 241L101 397L205 504L160 396L175 259L278 81Z')
      g.fillStyle='#d8a158';g.fill(shape);g.strokeStyle='#d9b989';g.lineWidth=3;g.setLineDash([5,5]);g.stroke(shape);g.restore()
    }
    wordmark(g,512,211,241,59)
    g.fillStyle='#d9a45c';g.fill(new Path2D('M471 265H555V289L511 370H481L526 288H471Z'))
    g.fillStyle='#bc8647';g.fillRect(0,418,1024,33);g.fillStyle='#f6deb7';g.fillRect(0,461,1024,7)
    for(let y=0;y<512;y+=5)for(let x=0;x<1024;x+=5){g.fillStyle='#00000052';g.fillRect(x+(y%10?2:0),y,2,2)}
  })
}
function gloveMaterials(id){
  const knit=surface(128,128,g=>{
    g.fillStyle='#e1deda';g.fillRect(0,0,128,128)
    for(let y=0;y<128;y+=4)for(let x=0;x<128;x+=4){
      g.fillStyle='#8a857f';g.fillRect(x+(y%8?1:0),y,2,1)
      g.fillStyle='#ffffff';g.fillRect(x+1,y+2,1,1)
    }
  })
  knit.wrapS=knit.wrapT=T.RepeatWrapping;knit.repeat.set(3,2)
  const cloth={map:knit,normalMap:twill(6,4),normalScale:new T.Vector2(.34,.34),envMapIntensity:.3}
  const leather=material(0x39383e,.74,.015,cloth),suede=material(0x191a1d,.9,0,cloth)
  const thread=material(0xe9ae5c,.66,.04,cloth),welt=material(0xb18455,.82,0)
  const panel=backPanel(id)
  const back=material(0xffffff,.79,0,{...cloth,map:panel})
  return {back,leather,suede,thread,welt}
}

// Two phalanges follow the thumb pad to its physical switch. The pad lifts
// over the neighbouring guards before it pushes the spring-loaded cap in.
function thumb(wheel,sign,{leather,suede,thread,welt}){
  const joints=[new T.Group(),new T.Group()]
  joints.forEach((segment,index)=>{
    const a=assembly(segment),tip=index===1
    a.skin(leather,tip?[[0,-.008,0,.008,.009],[0,0,0,.014,.013],[0,.012,0,.014,.013],[0,.025,0,.012,.012],[0,.031,0,.009,.009],[0,.033,0,.002,.002]]:
      [[0,-.008,0,.012,.012],[0,0,0,.021,.017],[0,.023,0,.018,.017],[0,.035,0,.0145,.014],[0,.045,0,.009,.009]],20,true)
    a.dome(suede,[0,.021,-.007],.012,.012,.007)
    if(!tip){
      a.tube(welt,[[sign*.014,.002,.011],[sign*.013,.014,.012],[sign*.011,.028,.01]],.0011)
      a.dome(leather,[0,.001,.001],.022,.019,.017)
      for(const y of [.021,.026])a.tube(suede,[[-.012,y,.011],[0,y-.003,.017],[.012,y,.011]],.0006,8,5)
    }
    a.tube(thread,[[sign*.01,0,.01],[sign*.008,.009,.012],[sign*.006,.019,.012],[sign*.006,.028,.009]],.0014)
    if(tip){
      a.dome(suede,[0,.022,.008],.01,.011,.006)
      for(let i=0;i<3;i++)a.tube(welt,[[-.008,.002+i*.002,.011],[0,.001+i*.002,.013],[.008,.002+i*.002,.011]],.00046,6,5)
    }
    a.finish();segment.name=(sign<0?'left':'right')+(tip?'ThumbPad':'ThumbBase');wheel.add(segment)
  })
  // Constant bone lengths. Solve the knuckle as the intersection of the
  // two reach spheres and keep the padded face oriented toward the wheel.
  const base=V(),bend=V(),pad=V(),axis=V(),normal=V(),side=V(),yAxis=V(),zAxis=V()
  const frame=new T.Matrix4(),out=V(0,0,1),upper=.044,lower=.032
  joints[0].scale.y=upper/.036;joints[1].scale.y=lower/.023
  function align(group,a,b){
    yAxis.subVectors(b,a).normalize()
    side.crossVectors(yAxis,out).normalize()
    zAxis.crossVectors(side,yAxis)
    group.position.copy(a)
    group.quaternion.setFromRotationMatrix(frame.makeBasis(side,yAxis,zAxis))
  }
  return (action,reach,press)=>{
    const [x,y]=buttons[action],lift=4*reach*(1-reach)*.009
    // Oppose the thumb from the palm. Only the pad travels over the guard.
    base.set(sign*(.157-.006*reach),-.016+.012*reach,.047)
    pad.set(sign*.124*(1-reach)+x*reach,.028+(y-.028)*reach,.041+.003*reach+lift-.0032*press)
    axis.subVectors(pad,base)
    const d=axis.length(),along=(upper*upper-lower*lower+d*d)/(2*d)
    axis.divideScalar(d)
    normal.set(-sign*.62,-.45,.76)
    normal.addScaledVector(axis,-normal.dot(axis)).normalize()
    bend.copy(base).addScaledVector(axis,along).addScaledVector(normal,Math.sqrt(Math.max(0,upper*upper-along*along)))
    align(joints[0],base,bend);align(joints[1],bend,pad)
  }
}

function driver(wheel,cabin,m){
  const {add,tube,dome,finish}=assembly(wheel),cloth=gloveMaterials(m.id)
  m.gloves=cloth
  const {back,leather,suede,thread,welt}=cloth,arms=[]
  for(const sign of [-1,1]){
    const path=arr=>arr.map(([x,...tail])=>[x*sign,...tail])
    const center=new T.CatmullRomCurve3(path([[.169,.022,-.015],[.169,.018,.008],[.167,.002,.023],[.165,-.013,.039],[.17,-.036,.055],[.178,-.056,.078],[.182,-.069,.089]]).map(p=>V(...p)))
    const radii=new T.CatmullRomCurve3([[.019,.015],[.033,.029],[.039,.035],[.041,.033],[.034,.03],[.038,.036],[.039,.038]].map(p=>V(...p,0)))
    // Loft the back of the glove around the metacarpals and narrow the
    // wrist. Texture and raised seams share these moving cross sections.
    function surfaceAt(u,v){
      const c=center.getPoint(v),r=radii.getPoint(v),a=(u-.5)*Math.PI*2
      const d=Math.cos(a)*r.y*(1+.033*Math.cos(54*v)*Math.max(0,v-.54)*2)
      return [c.x+Math.sin(a)*r.x,c.y+d*.66,c.z+d*.751]
    }
    add(back,grid(44,42,surfaceAt,true))
    for(const u of [.316,.684]){
      const seam=Array.from({length:22},(_,i)=>surfaceAt(u,i/21))
      tube(suede,seam,.00165,24,6)
      for(let i=1;i<21;i+=2)tube(welt,[seam[i],seam[i+1]],.00174,1,6)
    }
    dome(suede,[.157*sign,-.009,.027],.025,.026,.021,-.46*sign)
    const finger=new T.Group(),index=assembly(finger)
    wheel.add(finger)
    // Separate knuckles, flexion folds and the dark contact patches that
    // curl behind the rim. Only the index finger releases for a paddle pull.
    for(let i=0;i<4;i++){
      const y=.038-i*.0225,x=.18-i*.0017,r=.012-.00053*i
      const f=i?{tube,dome}:index
      const tip=i?-.023:-.055,fold=i?-.028:-.048
      f.tube(leather,path([[x-.011,y-.013,.029],[x+.005,y-.003,.018],[x+.011,y,.003],[x+.007,y,-.019],[x-.008,y+.002,fold],[.146,y+.004,tip]]),r,22,12)
      f.dome(leather,[sign*(x+.003),y-.004,.017],r*1.14,r*1.1,r*1.18)
      f.tube(suede,path([[.175,y,fold-.003],[.156,y,tip-.003],[.144,y+.004,tip]]),r*.87,8,9)
      f.dome(suede,[sign*.145,y+.004,tip+.001],r*.86,r*.88,r*.89)
      f.tube(i?welt:thread,path([[x+.016,y+.005,-.017],[x+.02,y+.004,.002],[x+.012,y-.004,.022],[x-.002,y-.01,.031]]),i?.0011:.002,14,6)
      for(let j=-1;j<=1;j++)f.tube(suede,path([[x-.002+j*.003,y+.009,.014],[x+.002+j*.003,y+.005,.021],[x+.004+j*.003,y-.001,.027]]),.00072,5,5)
    }
    index.finish()
    // Flex about the first knuckle, leaving the other three fingers wrapped.
    finger.position.set(sign*.184,.03,.017)
    for(const part of finger.children)part.position.sub(finger.position)
    // The gauntlet turns with the palm. The sleeve takes half of that twist
    // and the upper arm none of it.
    const cuff=new T.Group(),arm=new T.Group(),upper=new T.Group(),sleeve=assembly(arm),shoulder=assembly(upper)
    let a=assembly(cuff)
    // Taper the forearm and compress the fabric in folds above the cuff.
    sleeve.skin(leather,[[0,0,.03,.043,.043],[0,0,.057,.046,.046],[0,0,.079,.055,.054],[0,0,.087,.05,.048],[0,0,.099,.056,.056],[0,0,.108,.052,.053],[0,0,.13,.055,.055],[0,0,.18,.058,.059],[0,0,.28,.06,.06],[0,0,FOREARM,.061,.06]])
    for(const s of [-1,1])sleeve.tube(thread,[[s*.038,.036,.066],[s*.04,.039,.079],[s*.038,.039,.108],[s*.042,.04,.18],[s*.044,.042,.35]],.0017)
    // One round joint fills the elbow at every angle.
    sleeve.dome(leather,[0,0,FOREARM],.061,.06,.06)
    sleeve.tube(welt,[[0,.05,.076],[0,.056,.12],[0,.06,.18]],.0016)
    shoulder.skin(leather,[[0,0,0,.06,.06],[0,0,.05,.063,.062],[0,0,.09,.061,.062],[0,0,.2,.07,.071],[0,0,UPPER,.08,.082]])
    for(const s of [-1,1])shoulder.tube(thread,[[s*.045,.043,.03],[s*.044,.043,.11],[s*.05,.05,.2],[s*.057,.059,UPPER]],.0017)
    a.dome(leather,[0,0,0],.0405,.0395,.04)
    a.skin(leather,[[0,0,-.008,.041,.04],[0,0,.023,.044,.044],[0,0,.055,.049,.048]])
    a.skin(thread,[[0,0,.045,.049,.048],[0,0,.051,.05,.049]])
    a.block(suede,[0,.043,.021],.038,.008,.026,.004)
    for(let i=-1;i<=1;i++)a.add(i===1?thread:m.white,new T.BoxGeometry(.004,.0015,.014).rotateY(-.35),.009*i,.047,.024)
    a.finish();sleeve.finish();shoulder.finish();cabin.add(cuff,arm,upper)
    cuff.name=(sign<0?'left':'right')+'Cuff';arm.name=(sign<0?'left':'right')+'Forearm';upper.name=(sign<0?'left':'right')+'UpperArm'
    arms.push({sign,cuff,arm,upper,finger,moveThumb:thumb(wheel,sign,cloth),solve:armReach(sign),
      wrist:V(.18*sign,-.064,.081),palm:V(.012*sign,-.047,.045).normalize(),back:V(0,.66,.751),seat:V(.205*sign,.6,.185)})
  }
  finish()
  const from=V(),hand=V(),rest=V(),turned=V(),up=V(),x=V(),y=V(),z=V(),basis=new T.Matrix4()
  // Lay a limb along +z with its seams toward the given side.
  function lay(group,at,to,side){
    z.subVectors(to,at).normalize();x.crossVectors(side,z).normalize();y.crossVectors(z,x)
    group.position.copy(at);group.quaternion.setFromRotationMatrix(basis.makeBasis(x,y,z))
  }
  // sway moves the shoulders by millimetres. The palms stay on the rim.
  return (motion,sway)=>{
    wheel.updateMatrix()
    for(const {sign,cuff,arm,upper,finger,moveThumb,solve,wrist,palm,back,seat} of arms){
      const action=sign<0?'drs':motion.right
      moveThumb(action,sign<0?motion.leftReach:motion.rightReach,motion[action])
      finger.rotation.y=sign*.172*(sign<0?motion.down:motion.up)
      from.copy(wrist).applyMatrix4(wheel.matrix);hand.copy(palm).applyQuaternion(wheel.quaternion)
      const {elbow,shoulder}=solve(from,rest.copy(seat).add(sway),hand)
      turned.copy(back).applyQuaternion(wheel.quaternion)
      lay(cuff,from,elbow,turned)
      lay(arm,from,elbow,up.copy(back).add(turned))
      lay(upper,elbow,shoulder,back)
    }
  }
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
    gloves.welt.color.setHex(apex?0xb18455:0xf2f4f9)
  }
  setTeam(initial)
  wheel.name='steeringWheel'
  wheel.position.set(0,.71,-.403);wheel.rotation.order='XZY';wheel.rotation.x=-.23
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
  function animate(car,gear,dt,aspect,reduced){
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
    wheel.position.z=-.403-(reduced?0:.0024*dive)
    wheel.position.y=.701+.014*clamp((aspect-1.42)/.67,0,1)+(reduced?0:flutter*.0015*Math.sin(car.s*.79)-dive*.0016)
    const lock=clamp((Math.abs(car.steer)-.94)/.06,0,1)
    const rumble=lock*.009*Math.sin(performance.now()*.082)+car.lockSmoke*.007*Math.sin(car.spin*2)
    wheel.rotation.z=-clamp(car.wheelAngle*4.4,-1.31,1.31)-(reduced?0:rumble)
    // Load and road texture reach the shoulders, never the grip.
    sway.set(reduced?0:-lean*.014,reduced?0:flutter*.0022*Math.sin(car.s*1.13),reduced?0:-dive*.012)
    moveArms(motion,sway);updateDisplay(car,gear,motion)
    return active||(!reduced&&lock>0)
  }
  return {mesh:cabin,animate,press,setTeam}
}
