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
function grid(nu,nv,paint){
  const pos=[],uv=[],idx=[]
  for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
    const u=i/nu,v=j/nv,[x,y,z]=paint(u,v)
    pos.push(x,y,z);uv.push(u,1-v)
  }
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
    const a=j*(nu+1)+i,b=a+1,c=a+nu+1,d=c+1
    idx.push(a,b,c,b,d,c)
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
  const halo=new T.MeshStandardMaterial({color:0x9aa0ab,map:fibres,bumpMap:fibres,bumpScale:.0003,roughness:.56,metalness:.16,envMapIntensity:.2})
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
  const lining=new T.MeshStandardMaterial({color:0xb4bac6,map:suede,roughness:.94,metalness:.02,envMapIntensity:.14,bumpMap:suede,bumpScale:.00065})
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
    const top=128
    g.fillStyle='#0b131d';g.fillRect(top-34,0,68,512)
    g.fillStyle='#008d9b';g.fillRect(top-24,0,48,512)
    g.fillStyle='#00c4d2';g.fillRect(top-24,0,8,512)
    g.fillStyle='#f4f7fa';g.fillRect(top-29,0,4,512);g.fillRect(top+27,0,3,512)
    g.fillStyle='#008d9b';g.fillRect(top-64,0,5,512);g.fillRect(top+59,0,5,512)
    g.fillStyle='#0b1019';g.fillRect(0,0,20,512);g.fillRect(492,0,20,512)
    g.fillStyle='#0a1018';g.fillRect(0,484,512,5)
    g.fillStyle='#ffd12e';g.fillRect(top-24,462,48,11)
  })
  liveryMap.wrapS=liveryMap.wrapT=T.ClampToEdgeWrapping;liveryMap.anisotropy=8
  const livery=new T.MeshPhysicalMaterial({color:0xffffff,map:liveryMap,roughness:.25,metalness:.24,clearcoat:.78,clearcoatRoughness:.13,envMapIntensity:.72})
  const pearl=new T.MeshPhysicalMaterial({color:0xe6ecf4,roughness:.25,metalness:.28,clearcoat:.72,clearcoatRoughness:.14,envMapIntensity:.72})
  const teal=new T.MeshPhysicalMaterial({color:0x008e9c,roughness:.3,metalness:.32,clearcoat:.65,clearcoatRoughness:.16,envMapIntensity:.7})
  // White cowl crest with grey triangular teeth, matching the reference view.
  const cowlMap=surface(512,512,g=>{
    g.fillStyle='#e8eef4';g.fillRect(0,0,512,512)
    for(let i=0;i<2600;i++){
      g.fillStyle=Math.random()<.5?'rgba(255,255,255,.08)':'rgba(10,20,32,.04)'
      g.fillRect(Math.random()*512,Math.random()*512,1+Math.random()*2,1+Math.random()*2)
    }
    const cols=7,cw=512/cols
    for(let i=0;i<cols;i++){
      const x=i*cw,tip=cw/2+(i%2?6:-6)
      g.fillStyle=i%2?'#46515f':'#3b4654'
      g.beginPath();g.moveTo(x+4,28);g.lineTo(x+cw-4,28);g.lineTo(x+tip,186);g.closePath();g.fill()
      g.strokeStyle='rgba(255,255,255,.32)';g.lineWidth=2;g.stroke()
    }
    g.fillStyle='rgba(20,32,46,.22)';g.fillRect(0,0,512,8)
  })
  cowlMap.anisotropy=8
  const cowlPaint=new T.MeshPhysicalMaterial({color:0xffffff,map:cowlMap,roughness:.28,metalness:.2,clearcoat:.76,clearcoatRoughness:.13,envMapIntensity:.72,side:T.DoubleSide})
  // Broad white shoulders with dark lettering and cyan outer edges.
  const shoulderPaint=side=>{
    const map=surface(512,512,g=>{
      g.fillStyle='#e8eef4';g.fillRect(0,0,512,512)
      for(let i=0;i<3400;i++){
        g.fillStyle=Math.random()<.5?'rgba(255,255,255,.085)':'rgba(10,20,32,.045)'
        g.fillRect(Math.random()*512,Math.random()*512,1+Math.random()*2,1+Math.random()*2)
      }
      g.fillStyle='#0c1622';g.fillRect(196,0,24,512)
      g.fillStyle='#008d9b';g.fillRect(200,0,14,512)
      g.fillStyle='#00c9d8';g.fillRect(200,0,4,512)
      g.fillStyle='#eef3f8';g.fillRect(190,0,3,512)
      g.fillStyle='#d7e0e8';g.fillRect(224,0,3,512)
      g.save();g.translate(110,335);if(side<0)g.scale(-1,1.5);else g.scale(1,1.5)
      g.textAlign='center';g.textBaseline='middle';g.fillStyle='#1b2532'
      g.font='italic 900 64px "Arial Narrow",Arial,sans-serif'
      g.fillText('TRIPLE A',0,0,160);g.restore()
    })
    map.anisotropy=8
    return new T.MeshPhysicalMaterial({color:0xffffff,map,roughness:.3,metalness:.22,clearcoat:.68,clearcoatRoughness:.15,envMapIntensity:.66,side:T.DoubleSide})
  }
  const shoulderL=shoulderPaint(-1),shoulderR=shoulderPaint(1)
  // Matte black canopy underside. Pure black and unlit, so the top of the
  // viewport stays dark like the helmet/halo surround in the photo.
  const shell=new T.MeshBasicMaterial({color:0x000000,side:T.DoubleSide,fog:false,toneMapped:false})
  return {carbon,lining,rubber,rim,metal,white,red,gold,visor,pearl,teal,halo,livery,cowlPaint,shoulderL,shoulderR,shell}
}

function tub(group,m){
  const {add,skin,block,tube,finish}=assembly(group)
  const {carbon,lining,rubber,rim,metal,white,red,gold,visor,pearl,teal,halo,cowlPaint,shoulderL,shoulderR,shell}=m
  const zH=x=>-.705+.32*Math.pow(Math.min(Math.abs(x),1),1.8)+.26*Math.max(0,Math.abs(x)-1)
  // Slim painted nose far ahead of the driver; the crest and shoulders sit above it.
  skin(pearl,[[0,.21,-2.72,.055,.048],[0,.256,-2.55,.136,.117],[0,.36,-1.9,.15,.12],[0,.42,-1.5,.16,.12],[0,.46,-1.25,.15,.11]])
  // Deep dark cockpit opening behind the steering wheel.
  block(lining,[0,.37,-.60],.68,.68,.08,.035)
  block(rubber,[0,.13,-.16],.72,.17,1.1,.08)
  tube(carbon,[[0,.70,-.505],[0,.725,-.57],[0,.748,-.645]],.018,12,12)
  // White cowl crest with grey triangular teeth in front of the wheel.
  add(cowlPaint,grid(18,12,(u,v)=>{
    const x=-.20+.40*u,z=-.655-.36*v
    return [x,.767-.19*(z+.655)-.55*x*x,z]
  }))
  for(const side of [-1,1]){
    const shoulder=side>0?shoulderR:shoulderL
    // Broad white shoulder panel sweeping from the cowl out to the body side.
    add(shoulder,grid(26,18,(u,v)=>{
      const x=side*(.185+.055*(1-v)+.98*u),z=.05-1.11*v
      const y=.748-.15*Math.pow(u,1.12)-.012*v-.05*Math.pow(u,2.2)+.01*Math.sin(u*Math.PI)
      return [x,y,z]
    }))
    const path=points=>points.map(([x,y,z])=>[side*x,y,z])
    // Carbon mirror pod ahead on a stalk, clear of the lettering below.
    tube(halo,path([[.34,.70,-.68],[.46,.72,-.85],[.53,.725,-.94]]),.013,16,10)
    block(halo,[side*.58,.725,-.985],.205,.062,.088,.022)
    block(rim,[side*.58,.725,-.938],.19,.051,.013,.007)
    block(rim,[side*.58,.725,-.93],.165,.039,.004,.004)
    block(gold,[side*.644,.747,-.985],.024,.011,.052,.005)
    tube(white,path([[.495,.761,-.99],[.665,.761,-.99]]),.0026,2,6)
    // Visible suspension arms, pushrods and brake ducts beside the front wheels.
    for(const y of [.237,.492])for(const z of [-1.965,-1.01]){
      tube(carbon,path([[.163,y,z],[.708,y*.68+.109,-1.53]]),.022,2,12)
    }
    tube(rim,path([[.201,.563,-1.14],[.691,.212,-1.511]]),.014)
    tube(metal,path([[.236,.383,-1.21],[.748,.376,-1.54]]),.008)
    tube(carbon,path([[.631,.34,-1.54],[.626,.638,-1.54],[.666,.739,-1.539],[.793,.748,-1.537]]),.016,16)
    block(carbon,[.968*side,.206,-2.364],.035,.312,.658,.014)
    block(teal,[.98*side,.33,-2.39],.016,.044,.627,.006)
    // Carbon shift paddles beside the grips, behind the wheel face.
    block(carbon,[side*.112,.705,-.466],.05,.094,.011,.02,-side*.22)
    block(rim,[side*.12,.695,-.459],.031,.009,.012,.003,-side*.22)
    block(red,[side*.122,.662,-.456],.02,.01,.012,.003,-side*.22)
  }
  for(let i=0;i<4;i++)block(carbon,[0,.108+.043*i,-2.596+.11*i],1.92,.04,.19,.012)
  // Halo: a dark overhead arch with a slim centre pillar. The arch spans the
  // full width near the top of the view, with the sides leaving the frame so
  // the driver looks out through the wide opening in the reference photo.
  const arch=[]
  for(let i=-12;i<=12;i++){
    const x=i/12*1.2
    arch.push([x,1.10-.012*Math.abs(x),zH(x)])
  }
  tube(halo,arch,.028,44,18)
  // Matte black canopy underside fills the top of the view above the arch.
  group.add(new T.Mesh(grid(28,8,(u,v)=>{
    const x=-2+4*u,zf=zH(x)+.03,yf=1.124-.014*Math.min(Math.abs(x),1.2),yb=1.62,zb=.48
    return [x,yf+(yb-yf)*Math.pow(v,.88),zf+(zb-zf)*v]
  }),shell))
  // Tapered centre pillar from the arch down to the cowl crest.
  skin(halo,[[0,.715,-.84,.026,.026],[0,.765,-.845,.02,.025],[0,.84,-.826,.015,.023],[0,.92,-.79,.013,.021],[0,1.0,-.75,.014,.021],[0,1.06,-.717,.02,.023],[0,1.105,-.698,.036,.028]],32,true)
  // Oval recess on the upper pillar.
  block(metal,[0,.955,-.749],.034,.058,.008,.013)
  block(shell,[0,.955,-.744],.022,.042,.006,.01)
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
  const glove=material(0xffcd0e,.84,.04,{map:fabric,bumpMap:fabric,bumpScale:.00023,emissive:0xee9500,emissiveIntensity:.055})
  const stitch=material(0xf8c21f,.72,.02)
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
    tube(stitch,path([[.154,-.027,.059],[.149,-.01,.053],[.143,.002,.048],[.14,.015,.043]]),.0011,10,6)
    skin(rubber,path([[.17,-.049,.062,.036,.04],[.172,-.056,.073,.039,.042],[.174,-.066,.086,.041,.042]]))
    skin(glove,path([[.172,-.056,.072,.0395,.043],[.173,-.06,.078,.041,.044],[.177,-.073,.09,.042,.045],[.18,-.082,.097,.041,.043]]))
    // Articulated forearms span from the moving gauntlet to a fixed elbow. No cut-out wrists.
    const arm=new T.Group(),a=assembly(arm)
    a.skin(lining,[[0,0,-.025,.032,.031],[0,0,.012,.042,.041],[0,0,.057,.046,.046],[0,0,.14,.062,.057],[0,0,.29,.071,.076],[0,0,.56,.083,.092]])
    a.skin(glove,[[0,0,-.008,.042,.042],[0,0,.023,.044,.044],[0,0,.046,.047,.046]])
    a.block(rubber,[0,.044,.024],.041,.008,.028,.004)
    for(let i=-1;i<=1;i++)a.add(i===1?red:white,new T.BoxGeometry(.005,.0015,.017).rotateY(-.35),.009*i,.048,.024)
    a.skin(white,[[0,0,.051,.047,.046],[0,0,.057,.048,.047]])
    a.skin(red,[[0,0,.058,.048,.047],[0,0,.074,.052,.05]])
    a.tube(rubber,[[0,.05,.076],[0,.06,.14],[0,.077,.292],[0,.093,.56]],.002)
    a.finish();cabin.add(arm)
    arms.push({arm,wrist:V(.176*sign,-.071,.085),elbow:V(.249*sign,.383,.085)})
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
  wheel.position.set(0,.70,-.51);wheel.scale.setScalar(.72);wheel.rotation.order='XZY';wheel.rotation.x=-.13
  function animate(car,gear){
    wheel.rotation.z=-car.steer*.8
    moveArms();updateDisplay(car,gear)
  }
  return {mesh:cabin,animate}
}
