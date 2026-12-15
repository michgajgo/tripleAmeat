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
  const fibres=surface(128,128,g=>{
    g.fillStyle='#14161b';g.fillRect(0,0,128,128)
    for(let i=0;i<16;i++)for(let j=0;j<16;j++){
      const across=(i+j)%4<2
      for(let k=0;k<8;k++){
        const l=(across?23:38)+Math.round(Math.sin(k*.47)*11)+(k%2)*5
        g.fillStyle=`rgb(${l},${l+1},${l+5})`
        g.fillRect(i*8+(across?k:0),j*8+(across?0:k),across?1:8,across?8:1)
      }
    }
  })
  fibres.wrapS=fibres.wrapT=T.RepeatWrapping;fibres.repeat.set(16,3)
  const carbon=material(0xffffff,.38,.42,{map:fibres,bumpMap:fibres,bumpScale:.00034,envMapIntensity:.49})
  const lining=material(0x101116,.81,.08,{envMapIntensity:.18}),rubber=material(0x21222a,.63,.13,{envMapIntensity:.35})
  const rim=material(0x343840,.31,.65),metal=material(0x9fa4ab,.29,.72),white=material(0xfdf5e9,.34,.16)
  const red=new T.MeshPhysicalMaterial({color:0xe00512,metalness:.45,roughness:.24,clearcoat:.45,clearcoatRoughness:.21,envMapIntensity:.34})
  const gold=material(0xffb21b,.32,.53)
  const visor=material(0x7a90a4,.12,.89,{envMapIntensity:.74})
  return {carbon,lining,rubber,rim,metal,white,red,gold,visor}
}

function tub(group,m){
  const {add,skin,block,dome,tube,finish}=assembly(group)
  const {carbon,lining,rubber,rim,metal,white,red,gold,visor}=m
  skin(red,[[0,.21,-2.72,.055,.048],[0,.256,-2.55,.136,.117],[0,.437,-1.56,.209,.153],[0,.49,-1.06,.262,.179],[0,.49,-.815,.32,.214],[0,.472,-.68,.385,.232],[0,.454,-.59,.38,.208]])
  block(lining,[0,.34,-.606],.672,.613,.087,.043)
  block(rubber,[0,.131,-.16],.72,.17,1.1,.08)
  tube(carbon,[[-.315,.49,-.564],[-.207,.61,-.602],[0,.661,-.609],[.207,.61,-.602],[.315,.49,-.564]],.026,38,14)
  for(const side of [-1,1]){
    const path=points=>points.map(([x,y,z])=>[side*x,y,z])
    // Cockpit coaming, inner pads and the painted shoulder above each sidepod.
    skin(red,[[.282*side,.595,-.785,.056,.066],[.302*side,.59,-.639,.084,.081],[.328*side,.553,-.516,.114,.098],[.374*side,.507,-.369,.158,.114],[.46*side,.452,-.17,.209,.154],[.495*side,.412,.15,.249,.181],[.493*side,.406,.58,.245,.174]])
    skin(lining,[[.26*side,.36,-.641,.067,.237],[.291*side,.357,-.48,.102,.244],[.37*side,.3,-.16,.125,.264],[.363*side,.289,.3,.122,.261]])
    tube(carbon,path([[.161,.626,-.613],[.231,.589,-.514],[.26,.553,-.319],[.298,.53,-.038],[.313,.52,.27]]),.021,26,12)
    tube(white,path([[.21,.652,-.677],[.28,.644,-.52],[.344,.614,-.36],[.46,.599,-.19],[.49,.57,.14]]),.008)
    tube(gold,path([[.211,.65,-.677],[.288,.641,-.52],[.357,.61,-.36],[.473,.594,-.19],[.503,.567,.14]]),.003)
    // Mirror blades, aero supports and the visible steering/suspension links.
    tube(red,path([[.32,.576,-.62],[.378,.664,-.636],[.5,.685,-.643],[.732,.687,-.655]]),.016,20,12)
    tube(carbon,path([[.394,.566,-.55],[.501,.64,-.607],[.685,.66,-.635]]),.011)
    block(red,[.723*side,.703,-.648],.215,.092,.108,.036)
    block(rim,[.723*side,.704,-.594],.198,.074,.022,.011)
    block(visor,[.723*side,.704,-.58],.179,.057,.014,.007)
    tube(white,path([[.425,.695,-.629],[.525,.699,-.64],[.626,.7,-.647]]),.003)
    for(const y of [.237,.492])for(const z of [-1.965,-1.01]){
      tube(carbon,path([[.163,y,z],[.708,y*.68+.109,-1.53]]),.022,2,12)
    }
    tube(rim,path([[.201,.563,-1.14],[.691,.212,-1.511]]),.014)
    tube(metal,path([[.236,.383,-1.21],[.748,.376,-1.54]]),.008)
    tube(carbon,path([[.631,.34,-1.54],[.626,.638,-1.54],[.666,.739,-1.539],[.793,.748,-1.537]]),.016,16)
    block(carbon,[.968*side,.206,-2.364],.035,.312,.658,.014)
    block(red,[.98*side,.33,-2.39],.016,.044,.627,.006)
    for(let j=0;j<3;j++){
      const x=side*(.253+j*.02)
      dome(metal,[x,.64-j*.026,-.606+j*.093],.005,.004,.006)
    }
  }
  for(let i=0;i<4;i++)block(carbon,[0,.108+.043*i,-2.596+.11*i],1.92,.04,.19,.012)
  tube(rim,[[0,.58,-.633],[0,.716,-.53]],.038,1,18)
  // A continuous carbon halo, with a flared foot and a narrow central sight line.
  const hoop=[[-.391,.53,.242],[-.407,.949,-.076],[-.372,1.069,-.286],[-.282,1.138,-.475],[-.15,1.166,-.59],[0,1.171,-.631]]
  hoop.push(...hoop.slice(0,-1).reverse().map(([x,y,z])=>[-x,y,z]))
  tube(carbon,hoop,.044,64,20)
  tube(red,hoop.map(([x,y,z])=>[x,y-.035,z-.008]),.014,56,10)
  skin(carbon,[[0,.666,-.755,.048,.061],[0,.714,-.747,.034,.043],[0,.763,-.737,.018,.029],[0,.921,-.709,.012,.021],[0,1.047,-.679,.016,.024],[0,1.087,-.662,.037,.038],[0,1.115,-.65,.086,.044],[0,1.133,-.642,.144,.045],[0,1.157,-.637,.174,.041]],32,true)
  dome(red,[0,.702,-.746],.056,.023,.07)
  dome(lining,[0,1.121,-.597],.017,.018,.006);dome(metal,[0,1.121,-.592],.009,.009,.003)
  for(const side of [-1,1]){
    tube(rim,[[side*.024,.711,-.714],[side*.012,.79,-.716],[side*.009,.948,-.688],[side*.018,1.063,-.654],[side*.041,1.096,-.625]],.0024)
  }
  const badge=surface(512,128,g=>{
    g.fillStyle='#efeff4';g.font='italic 900 94px Arial';g.textAlign='center';g.fillText('TRIPLE A',256,101,475)
  })
  const badgePlate=new T.PlaneGeometry(.149,.032,16,2)
  const face=badgePlate.attributes.position
  for(let i=0;i<face.count;i++)face.setZ(i,face.getX(i)**2*1.88)
  add(new T.MeshBasicMaterial({map:badge,transparent:true,depthWrite:false}),badgePlate.rotateX(-.13),0,1.172,-.58)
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
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*1.14,uv.getY(i)*6)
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
  wheel.position.set(0,.716,-.482);wheel.rotation.order='XZY';wheel.rotation.x=-.13
  function animate(car,gear){
    wheel.rotation.z=-car.steer*.72
    moveArms();updateDisplay(car,gear)
  }
  return {mesh:cabin,animate}
}
