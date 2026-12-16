import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {clamp} from './track.js'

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
    const part=geo.index?geo.toNonIndexed():geo
    if(!mat.map&&!mat.bumpMap)part.deleteAttribute('uv')
    pieces.get(mat).push(part)
  }
  function block(mat,p,w,h,d,r=0,tilt=0){
    const box=r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d)
    add(mat,box.rotateZ(tilt),...p)
  }
  function dome(mat,p,w,h,d,tilt=0){add(mat,new T.SphereGeometry(1,18,12).scale(w,h,d).rotateZ(tilt),...p)}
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

function finishes(){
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
  const carbon=new T.MeshPhysicalMaterial({color:0xffffff,map:fibres,bumpMap:fibres,bumpScale:.00042,roughness:.36,metalness:.3,clearcoat:.5,clearcoatRoughness:.28,envMapIntensity:.8})
  const halo=new T.MeshStandardMaterial({color:0x171923,map:fibres,bumpMap:fibres,bumpScale:.0003,roughness:.69,metalness:.1,envMapIntensity:.18})
  const podMat=new T.MeshPhysicalMaterial({color:0x0c0f15,map:fibres,roughness:.26,metalness:.36,clearcoat:.8,clearcoatRoughness:.12,envMapIntensity:.9})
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
  const dashMat=new T.MeshStandardMaterial({color:0x15181f,map:suede,roughness:.93,metalness:.05,envMapIntensity:.16,bumpMap:suede,bumpScale:.0007,side:T.DoubleSide})
  const rubber=material(0x1c1e25,.65,.09,{envMapIntensity:.34})
  const rim=material(0x2c313a,.3,.78,{envMapIntensity:.95})
  const metal=material(0xa9b0ba,.24,.82,{envMapIntensity:1.08}),white=material(0xfdf5e9,.34,.16,{envMapIntensity:.6})
  const red=new T.MeshPhysicalMaterial({color:0xd90a1c,metalness:.42,roughness:.23,clearcoat:.62,clearcoatRoughness:.15,envMapIntensity:.62})
  const gold=material(0xffb21b,.28,.6,{envMapIntensity:.92})
  const visor=new T.MeshStandardMaterial({color:0x9fb6cc,metalness:1,roughness:.035,envMapIntensity:1.5})
  // Same white / teal / carbon livery as the exterior body.
  const liveryMap=surface(512,512,g=>{
    g.fillStyle='#e7edf4';g.fillRect(0,0,512,512)
    for(let i=0;i<2400;i++){
      g.fillStyle=Math.random()<.5?'rgba(255,255,255,.075)':'rgba(10,20,32,.04)'
      g.fillRect(Math.random()*512,Math.random()*512,1+Math.random()*2,1+Math.random()*2)
    }
    g.fillStyle='#0a1725';g.fillRect(0,0,512,18)
    g.fillStyle='#009bad';g.fillRect(0,337,512,175)
    g.fillStyle='#00c7ce';g.fillRect(0,330,512,10)
    g.fillStyle='#15202b';g.fillRect(0,320,512,6)
    g.font='italic 900 118px Arial';g.textAlign='center'
    for(const x of [132,380])g.fillText('TRIPLE A',x,202,158)
    g.fillStyle='#b4c3d5'
    for(let i=-1;i<=1;i++){
      g.beginPath();g.moveTo(256+i*26-12,42);g.lineTo(256+i*26,286);g.lineTo(256+i*26+12,42);g.fill()
    }
  })
  liveryMap.wrapS=liveryMap.wrapT=T.ClampToEdgeWrapping;liveryMap.anisotropy=8
  const livery=new T.MeshPhysicalMaterial({color:0xffffff,map:liveryMap,roughness:.25,metalness:.24,clearcoat:.78,clearcoatRoughness:.13,envMapIntensity:.72})
  const pearl=new T.MeshPhysicalMaterial({color:0xe6ecf4,roughness:.25,metalness:.28,clearcoat:.72,clearcoatRoughness:.14,envMapIntensity:.72})
  const teal=new T.MeshPhysicalMaterial({color:0x008e9c,roughness:.3,metalness:.32,clearcoat:.65,clearcoatRoughness:.16,envMapIntensity:.7})
  livery.side=T.DoubleSide
  // Matte black canopy underside. Pure black and unlit, so the top of the
  // viewport stays dark like the helmet/halo surround in the photo.
  const shell=new T.MeshBasicMaterial({color:0x000000,side:T.DoubleSide,fog:false,toneMapped:false})
  return {carbon,lining,dashMat,rubber,rim,metal,white,red,gold,visor,pearl,teal,halo,podMat,livery,shell}
}

function tub(group,m){
  const {add,skin,block,tube,finish}=assembly(group)
  const {carbon,dashMat,visor,halo,livery,shell}=m
  // Lift the canopy and flatten its dip so the exit of a corner is visible
  // without changing the eye line, wheel or dashboard framing.
  const crownLift=.196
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
    [0,.803,-.556,.012,.015],
    [0,.835,-.578,.021,.024],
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
  // The white rim and the inner lining share an edge, even at full lock.
  const edge=x=>.795-.46*x*x-.038*(1-Math.exp(-x*x*17))
  const back=x=>-.556+.48*x*x
  add(livery,grid(74,20,(u,v)=>{
    const x=(u-.5)*1.27*(1+.28*v)
    return [x,edge(x)+(.036+.095*x*x)*Math.sin(v*Math.PI)-.028*v*v,back(x)-.33*v]
  }))
  add(dashMat,grid(74,8,(u,v)=>{
    const x=(u-.5)*1.27
    return [x,edge(x)-v*.85,back(x)+.018*v]
  },true))
  // Steering column behind the wheel.
  tube(carbon,[[0,.67,-.67],[0,.67,-.46]],.021,12,12)
  for(const side of [-1,1]){
    tube(carbon,[[side*.29,.658,-.75],[side*.431,.733,-.96],[side*.74,.731,-1.01],[side*.91,.736,-1.01]],.013,20,12)
    block(m.podMat,[side*.912,.76,-1.025],.285,.071,.106,.028,side*.045)
    block(visor,[side*.913,.762,-.972],.25,.048,.012,.005,side*.045)
    block(m.teal,[side*.915,.729,-1.015],.277,.014,.09,.007,side*.045)
    for(const y of [.28,.455])for(const z of [-1.12,-1.83])tube(carbon,[[side*.19,y,z],[side*.68,.372,-1.54]],.018,2,8)
  }
  finish()
}

// The LCD is the only dynamic texture. Its glass, surround, keys, dials and
// driver all turn on the steering shaft, rather than tracking the viewport.
function instrument(wheel){
  const lcd=surface(384,184),g=lcd.image.getContext('2d')
  lcd.generateMipmaps=false;lcd.minFilter=T.LinearFilter
  const glass=new T.Mesh(new T.PlaneGeometry(.143,.0685),new T.MeshBasicMaterial({map:lcd}))
  glass.position.set(0,.018,.0275);wheel.add(glass)
  const row=new T.InstancedMesh(new T.SphereGeometry(.0036,10,7),new T.MeshBasicMaterial(),15)
  for(let i=0;i<15;i++)row.setMatrixAt(i,new T.Matrix4().makeTranslation((i-7)*.0092,.061,.024))
  wheel.add(row)
  const color=new T.Color()
  let previous='',lit=-1
  function text(s,x,y,size,tone='#f4f7ff'){
    g.font=`800 ${size}px 'Barlow Condensed',sans-serif`;g.fillStyle=tone;g.fillText(s,x,y)
  }
  return (car,gear)=>{
    const speed=Math.round(Math.abs(car.speed)*3.6),rpm=Math.round(car.rpm/100)*100
    const n=speed?clamp(Math.round((car.rpm-6200)/418),0,15):0
    if(n!==lit){
      for(let i=0;i<15;i++)row.setColorAt(i,color.setHex(i>=n?0x343942:i<5?0x2dff84:i<11?0xff3734:0x79cfff))
      row.instanceColor.needsUpdate=true;lit=n
    }
    const key=`${speed}/${gear}/${rpm}/${car.drs}/${car.tyre.code}/${car.lap}/${Math.round(car.gas*16)}/${Math.round(car.brake*16)}`
    if(previous===key)return
    previous=key
    g.fillStyle='#05090f';g.fillRect(0,0,384,184)
    g.fillStyle='#263849';g.fillRect(0,0,384,33);g.fillRect(129,34,2,135);g.fillRect(250,34,2,135)
    g.textAlign='left';text('LAP '+car.lap,10,26,27);text(car.drs?'DRS':'07',173,26,26,car.drs?'#77ff91':'#becddd')
    g.textAlign='right';text(car.tyre.code,372,27,29,car.tyre.color)
    g.textAlign='center';text(speed,64,113,77);text('KM/H',64,150,29,'#cbd6e7')
    text(gear,190,142,124,gear==='R'?'#ff7258':'#fcfcff');text(rpm,317,110,53);text('RPM',317,149,29,'#cbd6e7')
    g.fillStyle='#50232b';g.fillRect(0,170,188,14);g.fillStyle='#143c37';g.fillRect(196,170,188,14)
    g.fillStyle='#ff3147';g.fillRect(188-car.brake*188,170,188*car.brake,14)
    g.fillStyle='#25ffa0';g.fillRect(196,170,188*car.gas,14)
    lcd.needsUpdate=true
  }
}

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
  const paints=[0x00cefb,0x3d52ec,0xff2842,0xffc412,0x6dd996,0x9948ed].map(color=>material(color,.25,.29,{emissive:color,emissiveIntensity:.12}))
  function disc(mat,x,y,z,r,d,edges=24){
    add(mat,new T.CylinderGeometry(r,r,d,edges).rotateX(Math.PI/2),x,y,z)
  }
  function screw(x,y){disc(metal,x,y,.02,.0027,.003,10);disc(lining,x,y,.022,.0016,.001,6)}
  for(const sign of [-1,1]){
    const path=points=>points.map(([x,y,z])=>[sign*x,y,z])
    tube(rubber,path([[.123,.047,0],[.149,.05,0],[.161,.028,0],[.157,.001,0],[.156,-.03,0],[.151,-.057,0],[.115,-.064,0]]),.018,20,14)
    tube(white,path([[.111,.045,.015],[.136,.047,.015],[.147,.028,.016],[.144,.001,.016],[.143,-.028,.016],[.137,-.052,.016],[.104,-.06,.014]]),.0015,24,6)
    block(metal,[sign*.119,.006,-.038],.079,.094,.012,.006,-sign*.15)
    tube(gold,path([[.123,.036,.018],[.133,.032,.02],[.133,.014,.02]]),.0044)
    for(let i=0;i<7;i++)block(metal,[sign*.13,.014+i*.0029,.023],.013,.001,.003,.0004)
    for(const [x,y] of [[.076,.063],[.073,-.031],[.112,-.063]])screw(sign*x,y)
    const keys=[[.095,.051],[.119,.05],[.099,.024],[.097,-.004],[.094,-.032]]
    keys.forEach(([x,y],i)=>{
      const paint=paints[(i+(sign>0?3:0))%paints.length]
      disc(rim,sign*x,y,.019,.0125,.005)
      disc(lining,sign*x,y,.022,.0113,.006)
      disc(paint,sign*x,y,.026,.0082,.007)
      dome(paint,[sign*x,y,.029],.0082,.0082,.0022)
    })
  }
  for(let j=-1;j<=1;j++){
    const x=j*.052,y=j?-.052:-.056,r=j?.018:.0235
    disc(rim,x,y,.02,r+.002,.009);disc(lining,x,y,.025,r,.005)
    for(let i=0;i<16;i++){
      const angle=(i/16)*Math.PI*2
      block(i<5?paints[0]:i>11?paints[2]:white,[x+Math.sin(angle)*r*.89,y+Math.cos(angle)*r*.89,.028],.0023,.004,.001,0,-angle)
    }
    disc(j?paints[j<0?1:4]:gold,x,y,.031,r*.65,.014,14)
    block(lining,[x,y,.039],r*.54,r*1.27,.01,.0025,.43*j-.28)
  }
  const lettering=surface(1024,74,g=>{
    g.fillStyle='#f4f4f8';g.textAlign='center';g.font='bold 58px Arial';g.fillText('DRS       −   BAL   +       PIT',512,64,1016)
  })
  add(new T.MeshBasicMaterial({map:lettering,transparent:true}),new T.PlaneGeometry(.189,.012),0,.074,.021)
  finish()
  return instrument(wheel)
}

function driver(wheel,cabin,m){
  const {skin,tube,dome,block,finish}=assembly(wheel)
  const {lining,white,red,rubber}=m
  const fabric=surface(128,128,g=>{
    g.fillStyle='#f4f3ec';g.fillRect(0,0,128,128)
    g.fillStyle='#c1bdbc';for(let i=0;i<128;i+=4)for(let j=0;j<128;j+=4)g.fillRect(j+(i%8?1:0),i,2,1)
  })
  fabric.wrapS=fabric.wrapT=T.RepeatWrapping;fabric.repeat.set(4,1.5)
  const glove=material(0xfff900,.79,.01,{map:fabric,bumpMap:fabric,bumpScale:.00023,emissive:0xffef00,emissiveIntensity:.32})
  glove.toneMapped=false
  const stitch=material(0xb39813,.72,.02)
  const arms=[]
  for(const sign of [-1,1]){
    const path=arr=>arr.map(([x,...tail])=>[x*sign,...tail])
    // Closed fist behind the grip; the index, three fingers and thumb curl around it.
    skin(glove,path([[.161,.001,-.038,.011,.023],[.171,-.001,-.026,.026,.042],[.173,-.003,0,.03,.048],[.169,-.008,.019,.034,.047],[.165,-.017,.035,.034,.044],[.167,-.029,.051,.032,.039],[.17,-.044,.065,.034,.038],[.172,-.059,.079,.039,.041]]))
    for(let i=0;i<4;i++){
      const y=.035-i*.021
      tube(glove,path([[.178,y-.008,.008],[.19,y,-.004],[.184,y,-.023],[.159,y+.003,-.031],[.14,y+.008,-.021]]),.0112-i*.0004,12,10)
      if(i)tube(stitch,path([[.196,y+.004,-.012],[.202-i*.0006,y+.003,.002],[.194,y-.004,.018],[.186,y-.015,.03]]),.00145,8,6)
    }
    dome(rubber,[.146*sign,-.009,.027],.021,.03,.016,-.51*sign)
    tube(glove,path([[.155,-.03,.048],[.144,-.014,.041],[.135,.002,.036],[.132,.015,.032]]),.014,14,12)
    dome(glove,[.132*sign,.015,.032],.014,.015,.014)
    tube(rubber,path([[.198,.003,.032],[.195,-.017,.05],[.186,-.034,.063],[.165,-.042,.069]]),.0025,12,7)
    dome(glove,[.172*sign,-.019,.047],.03,.037,.021,-sign*.18)
    tube(stitch,path([[.154,-.027,.059],[.149,-.01,.053],[.143,.002,.048],[.14,.015,.043]]),.0011,10,6)
    skin(rubber,path([[.17,-.049,.062,.036,.04],[.172,-.056,.073,.039,.042],[.174,-.066,.086,.041,.042]]))
    skin(glove,path([[.172,-.056,.072,.0395,.043],[.173,-.06,.078,.041,.044],[.177,-.073,.09,.042,.045],[.18,-.082,.097,.041,.043]]))
    // Short suit cuffs run from the moving glove toward the driver's lap so the
    // forearms leave the view at the bottom edge instead of crossing the dash.
    const arm=new T.Group(),a=assembly(arm)
    a.skin(lining,[[0,0,-.025,.032,.031],[0,0,.012,.042,.041],[0,0,.057,.046,.046],[0,0,.12,.058,.058],[0,0,.18,.066,.068]])
    a.skin(glove,[[0,0,-.008,.042,.042],[0,0,.023,.044,.044],[0,0,.046,.047,.046]])
    a.block(rubber,[0,.044,.024],.041,.008,.028,.004)
    for(let i=-1;i<=1;i++)a.add(i===1?red:white,new T.BoxGeometry(.005,.0015,.017).rotateY(-.35),.009*i,.048,.024)
    a.skin(white,[[0,0,.051,.047,.046],[0,0,.057,.048,.047]])
    a.skin(red,[[0,0,.058,.048,.047],[0,0,.074,.052,.05]])
    a.tube(rubber,[[0,.05,.076],[0,.06,.12],[0,.07,.18]],.002)
    a.finish();cabin.add(arm)
    arms.push({arm,wrist:V(.176*sign,-.071,.085),elbow:V(.24*sign,.36,.06)})
  }
  finish()
  const localZ=V(0,0,1),reach=V(0,0,0)
  return ()=>{
    wheel.updateMatrix()
    for(const {arm,wrist,elbow} of arms){
      arm.position.copy(wrist).applyMatrix4(wheel.matrix)
      arm.quaternion.setFromUnitVectors(localZ,reach.subVectors(elbow,arm.position).normalize())
    }
  }
}

export function makeCockpit(){
  const cabin=new T.Group(),wheel=new T.Group(),m=finishes()
  tub(cabin,m);cabin.add(wheel)
  const updateDisplay=controls(wheel,m),moveArms=driver(wheel,cabin,m)
  wheel.position.set(0,.671,-.45);wheel.scale.setScalar(.99);wheel.rotation.order='XZY';wheel.rotation.x=-.16
  function animate(car,gear){
    wheel.rotation.z=-car.steer*.95
    moveArms();updateDisplay(car,gear)
  }
  return {mesh:cabin,animate}
}
