import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {twill} from './finishes.js'
import {detailLevel,horizonGeometry,middleRig,loadFormula} from './formula-lod.js'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {clamp} from './track.js'

function paintedTexture(w,h,paint){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
  paint(canvas.getContext('2d'))
  const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8
  return t
}

// Spanwise sections form a swept, cambered airfoil with a rounded leading edge.
function foil(halfSpan,chord,rise,sweep,tip){
  const vertices=[],indices=[],sections=24,ring=16
  for(let i=0;i<=sections;i++){
    const u=i*2/sections-1,span=Math.abs(u),local=chord*(1-.16*span**3)
    for(let j=0;j<ring;j++){
      const a=j*Math.PI*2/ring,t=(1-Math.cos(a))*.5
      const thickness=Math.sin(a)*(.018-.012*t)
      const y=rise*(t-.5)+.019*Math.sin(Math.PI*t)+tip*(span**2-.28)-.018*Math.exp(-u*u*12)
      vertices.push(u*halfSpan,y+thickness,(t-.5)*local+sweep*span**2)
      if(i){
        const v=i*ring+j,n=i*ring+(j+1)%ring
        indices.push(v-ring,n-ring,v,v,n-ring,n)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setIndex(indices);geo.computeVertexNormals()
  return geo
}

function wheels(){
  const assembly=new T.Group(),wheels=[],rubbers=[]
  const tread=paintedTexture(512,256,g=>{
    const shade=g.createLinearGradient(0,0,0,256)
    ;['#131417','#26282c','#1c1f24','#292b30','#23252a','#292b30','#15171d','#111318'].forEach((col,i)=>shade.addColorStop(i/7,col))
    g.fillStyle=shade;g.fillRect(0,0,512,256)
    for(let i=0;i<17000;i++){
      g.fillStyle=i%2?'#ffffff0c':'#0000002a';g.fillRect(Math.random()*512,Math.random()*256,Math.random()*9,1)
    }
    for(let i=1;i<256;i+=19){g.fillStyle='#06090f20';g.fillRect(0,i,512,1)}
    for(const y of [33,220]){
      g.fillStyle='#ffffff45';g.fillRect(16,y,23,1.5);g.fillRect(69,y,15,1.5)
      g.fillStyle='#e8b76a80';g.fillRect(246,y,4,3);g.fillRect(254,y,6,3)
    }
  })
  const patterns=[tread,...[false,true].map(wet=>paintedTexture(512,256,g=>{
    g.drawImage(tread.image,0,0)
    for(const y of wet?[57,99,157,199]:[85,171]){
      g.fillStyle='#090a0d';g.fillRect(0,y-3,512,7);g.fillStyle='#434751';g.fillRect(0,y+4,512,1)
    }
    const pitch=wet?32:64
    for(let x=-pitch*2;x<512;x+=pitch)for(const side of [-1,1]){
      g.beginPath();g.moveTo(x,128+side*103);g.lineTo(x+18,128+side*69)
      g.quadraticCurveTo(x+28,128+side*31,x+pitch*1.18,128+side*5)
      g.lineWidth=wet?8:5;g.strokeStyle='#121315';g.stroke();g.lineWidth=2;g.strokeStyle='#050506';g.stroke()
    }
  }))]
  // Height data and colour use separate sampler encodings.
  const heights=patterns.map(pattern=>{
    const map=pattern.clone();map.colorSpace=T.NoColorSpace;map.needsUpdate=true;return map
  })
  const tyre=new T.MeshStandardMaterial({map:tread,roughness:.82,metalness:0,bumpMap:heights[0],bumpScale:.0028,envMapIntensity:.62})
  const wall=new T.MeshStandardMaterial({color:0x16181b,roughness:.68,metalness:0})
  const hub=new T.MeshStandardMaterial({color:0x555863,metalness:.86,roughness:.32,envMapIntensity:.9})
  const alloy=paintedTexture(512,512,g=>{
    g.translate(256,256)
    const disc=(r,color)=>{g.beginPath();g.arc(0,0,r,0,2*Math.PI);g.fillStyle=color;g.fill()}
    disc(256,'#30343a');disc(251,'#c4c7c9');disc(248,'#14171a');disc(233,'#535960');disc(225,'#08090c')
    for(let i=0;i<20;i++){
      g.rotate(Math.PI/10);g.fillStyle='#636977';g.fillRect(-7,39,13,189)
      g.fillStyle='#85898d';g.fillRect(-6,61,3,164)
      g.fillStyle='#191a1e';g.fillRect(-3,55,8,166)
    }
    disc(81,'#41434b');disc(75,'#14161c');disc(57,'#dddfe7');disc(48,'#292b32');disc(33,'#c42a26');disc(23,'#090a0d')
    for(let i=0;i<10;i++){
      g.rotate(Math.PI/5);g.fillStyle='#979aa1';g.fillRect(-4,62,8,7)
    }
  })
  const face=new T.MeshStandardMaterial({map:alloy,metalness:.72,roughness:.3,envMapIntensity:1})
  const marking=paintedTexture(768,768,g=>{
    g.translate(384,384);g.strokeStyle='white';g.fillStyle='white';g.textAlign='center';g.font='italic 900 46px Arial'
    for(const text of ['TRIPLE A','RACING']){
      g.lineWidth=16;g.beginPath();g.arc(0,0,325,-.87,.87);g.stroke()
      g.lineWidth=3;g.beginPath();g.arc(0,0,281,0,Math.PI);g.stroke()
      for(let i=0;i<text.length;i++){
        g.save();g.rotate((i-(text.length-1)/2)*.106);g.fillText(text[i],0,-307);g.restore()
      }
      g.rotate(Math.PI)
    }
  })
  const rotor=new T.MeshBasicMaterial({color:0x463633})
  const band=new T.MeshBasicMaterial({map:marking,transparent:true,depthWrite:false})
  for(const side of [-1,1])for(const z of [-1.54,1.58]){
    const wheel=new T.Group(),w=z>0?.211:.161
    const points=[[.215,-w],[.282,-w],[.329,-w+.007],[.353,-w+.024],[.361,-w+.048],[.364,0],[.361,w-.048],[.353,w-.024],[.329,w-.007],[.282,w],[.215,w]]
    const material=tyre.clone(),corner=(z>0?2:0)+(side>0?1:0)
    rubbers[corner]=material
    const tire=new T.Mesh(new T.LatheGeometry(points.map(p=>new T.Vector2(...p)),76),material)
    // Map the circumference along U. Shoulders occupy the outer rows.
    const uv=tire.geometry.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setY(i,.5+points[i%points.length][1]/(2*w))
    for(const sign of [side,-side]){
      const cheek=new T.Mesh(new T.RingGeometry(.229,.305,56),wall)
      cheek.rotation.y=sign*Math.PI/2;cheek.position.x=sign*(w+.001)
      wheel.add(cheek)
    }
    tire.rotation.z=Math.PI/2;wheel.add(tire)
    const rim=new T.Mesh(new T.CylinderGeometry(.229,.229,2*w+.012,40),hub);rim.rotation.z=Math.PI/2;wheel.add(rim)
    for(const sign of z<0?[side,-side]:[side]){
      for(const [radius,material,offset] of [[.229,face,.008],[.182,rotor,.011],[.345,band,.009]]){
        const disk=new T.Mesh(material===rotor?new T.RingGeometry(.156,.182,48):new T.CircleGeometry(radius,72),material);disk.rotation.y=sign*Math.PI/2;disk.position.x=sign*(w+offset);wheel.add(disk)
      }
    }
    wheel.name='wheel'+corner;wheel.userData.corner=corner
    wheel.position.set((1-w)*side,.365,z);wheels.push(wheel);assembly.add(wheel)
  }
  function appearance({rotor,band,tyre},compound,heat){
    rotor.color.setRGB(.055+.94*heat,.036+.094*heat,.03)
    band.color.set(compound.color)
    const pattern=patterns[compound.code==='W'?2:compound.code==='I'?1:0]
    if(tyre.map!==pattern){tyre.map=pattern;tyre.bumpMap=heights[patterns.indexOf(pattern)];tyre.bumpScale=pattern===tread?.0024:.012}
  }
  const materials={rotor,band,tyre}
  function animate(c,frontOnly=false){
    appearance(materials,c.tyre,Math.min(1,c.brake*Math.abs(c.speed)/52))
    for(const wheel of wheels){
      const i=wheel.userData.corner,bit=1<<i,d=c.condition
      const installed=c.install??0,fresh=installed>.55
      const flat=!fresh&&(d.flat&bit)
      wheel.visible=(!frontOnly||wheel.position.z<0)&&(!(d.broken&bit)||fresh)
      const wear=fresh?0:1-d.rubber[i],rubber=rubbers[i]
      rubber.map=tyre.map;rubber.bumpMap=tyre.bumpMap
      rubber.bumpScale=tyre.bumpScale*(1-.46*wear)/(1+.00078*c.speed*c.speed)
      rubber.roughness=.84-.13*wear-.09*c.wet
      rubber.color.setScalar(1+.32*wear)
      const hop=c.kerb||c.rough?clamp(c.springs[i]-c.heave,-.009,.021):0
      wheel.position.y=.365-(flat?.083:0)+(frontOnly?c.lift||0:0)+hop
      wheel.position.x=(i%2?1:-1)*((i<2?.839:.789)+(c.wheelOut||0))
      wheel.scale.set(1,flat?.77:1,flat?.77:1)
      // The inside wheel turns a little farther. Spin is integrated by the
      // physics loop, so it is continuous across camera changes and in reverse.
      wheel.rotation.order='YXZ'
      wheel.rotation.y=wheel.position.z<0?-Math.atan2(Math.tan(c.wheelAngle),1-wheel.position.x*Math.tan(c.wheelAngle)/3.58):0
      wheel.rotation.x=c.spin+(i<2?c.lockSmoke*.16:-.11*c.skid)
      wheel.rotation.z=fresh?0:(i%2?1:-1)*(1-d.mounts[i])*.18
    }
  }
  return {mesh:assembly,animate,materials,appearance,rubbers}
}

// At distance, keep the silhouette in two draws per car. Each wheel is only
// a few pixels wide by the time this model replaces the detailed assembly.
function distantCar(){
  const shell=[],dark=[]
  const pod=(x,y,z,w,h,d)=>shell.push(new T.SphereGeometry(1,10,6).scale(w,h,d).translate(x,y,z))
  pod(0,.39,-.41,.37,.31,2.29)
  pod(0,.69,.69,.2,.46,.95)
  for(const side of [-1,1]){
    pod(.47*side,.403,.16,.36,.21,.93)
    for(const z of [-1.54,1.58]){
      const w=z<0?.32:.42
      dark.push(new T.CylinderGeometry(.364,.364,w,14).rotateZ(Math.PI/2).translate(side*(1-w*.5),.365,z))
    }
    dark.push(new T.BoxGeometry(.05,.38,.5).translate(side*.59,.74,2.05))
    dark.push(new T.CylinderGeometry(.035,.035,.73,5).translate(side*.23,.46,1.93))
  }
  dark.push(new T.BoxGeometry(1.69,.09,3.08).translate(0,.11,.36))
  dark.push(new T.BoxGeometry(1.93,.14,.55).translate(0,.16,-2.42))
  dark.push(new T.BoxGeometry(1.2,.24,.4).translate(0,.806,2.08))
  function merge(parts){
    const geo=mergeGeometries(parts)
    for(const p of parts)p.dispose()
    return geo
  }
  return {shell:merge(shell),dark:merge(dark),horizon:horizonGeometry(),users:0}
}

// The chassis points down local -Z. Bake the fixed suspension and aero parts once per material.
export function makeCar(){
  const root=new T.Group(),car=new T.Group(),parts=new Map()
  const nose=new T.Group(),tail=new T.Group()
  nose.name='frontAssembly';tail.name='rearAssembly'
  nose.position.set(0,.18,-2.4);tail.position.set(0,.73,2.08);car.add(nose,tail)
  const pods=[new T.Group(),new T.Group()]
  pods.forEach((pod,i)=>{pod.name='sidepod'+i;car.add(pod)})
  function crush(pod,side,depth){
    pod.scale.set(1-.19*depth,1-.16*depth,1-.08*depth)
    pod.rotation.z=-side*.074*depth
    pod.position.y=.083*depth
  }
  // Clear-coated paint, satin carbon and polished metal react to the track
  // environment and floodlights, giving the car a deeper, more physical finish.
  const paint=new T.MeshPhysicalMaterial({color:0xe4eaf1,metalness:.035,roughness:.24,clearcoat:.85,clearcoatRoughness:.11,envMapIntensity:1.06})
    const carbon=new T.MeshStandardMaterial({color:0x191d23,metalness:.09,roughness:.4,envMapIntensity:.55})
  const aqua=new T.MeshPhysicalMaterial({color:0x00acaa,metalness:.035,roughness:.24,clearcoat:.8})
  const coated=[paint,aqua]
  const trim=new T.MeshStandardMaterial({color:0x30333b,metalness:.8,roughness:.28,envMapIntensity:1})
  const ivory=new T.MeshStandardMaterial({color:0xfff9e8,metalness:.2,roughness:.22,envMapIntensity:.8})
  const gold=new T.MeshStandardMaterial({color:0xffb923,metalness:.55,roughness:.2,envMapIntensity:1})
  const visor=new T.MeshPhysicalMaterial({color:0x162c3a,metalness:.85,roughness:.105,clearcoat:1,iridescence:.56,envMapIntensity:1.45})
  const bright=new T.MeshStandardMaterial({color:0xa9adb6,roughness:.3,metalness:.82,envMapIntensity:1})
  const wheelGroup=wheels();root.add(car,wheelGroup.mesh)
  const glow=new T.MeshBasicMaterial({color:0xff1827,toneMapped:false})
  const add=(g,m,x,y,z)=>{
    g.translate(x,y,z)
    if(!parts.has(m))parts.set(m,[])
    const p=g.index?g.toNonIndexed():g;p.deleteAttribute('uv');parts.get(m).push(p)
    p.userData.assembly=z< -2?nose:z>1.8&&y>.54?tail:car
  }
  const box=(m,x,y,z,w,h,d,tilt=0)=>{
    const bevel=Math.min(.006,w*.22,h*.22,d*.22)
    const g=Math.max(w,h,d)>.35&&bevel>.002?new RoundedBoxGeometry(w,h,d,1,bevel):new T.BoxGeometry(w,h,d)
    add(g.rotateX(tilt),m,x,y,z)
  }
  function tube(m,from,to,r){
    const a=new T.Vector3(...from),b=new T.Vector3(...to),diff=b.clone().sub(a)
    const geo=new T.CylinderGeometry(r,r,diff.length(),10)
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),diff.normalize()))
    add(geo,m,...a.lerp(b,.5).toArray())
  }
  function body(m,x,rings,skin){
    // Densify longitudinal curvature before sweeping the body cross sections.
    const profile=new T.CatmullRomCurve3(rings.map(([z,w,h])=>new T.Vector3(z,w,h)))
    const vertical=new T.CatmullRomCurve3(rings.map(([z,,,y])=>new T.Vector3(z,y,0)))
    const count=(rings.length-1)*4
    rings=Array.from({length:count+1},(_,i)=>{
      const pt=profile.getPoint(i/count)
      return [pt.x,Math.max(.008,pt.y),Math.max(.008,pt.z),vertical.getPoint(i/count).y]
    })
    const v=[],idx=[],uv=[],n=44
    rings.forEach(([z,w,h,y],i)=>{
      for(let j=0;j<n;j++){
        const r=j/n*2*Math.PI
        const a=Math.sin(r),b=Math.cos(r),pod=Math.abs(x)>.5
        const cut=pod?.56*Math.max(0,-b)*clamp((.93-z)/1.23,0,1):0
        const profile=pod?.68:x===0&&z<-.5?.79:.92
        v.push(x+w*Math.sign(a)*Math.abs(a)**profile*(1-cut),y+h*Math.sign(b)*Math.abs(b)**profile,z)
        uv.push((z-rings[0][0])/(rings.at(-1)[0]-rings[0][0]),.5+.5*Math.cos(r))
        const k=i*n+j,l=i*n+(j+1)%n
        if(i)idx.push(k,l,k-n,l,l-n,k-n)
      }
    })
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.setIndex(idx);geo.computeVertexNormals()
    if(skin){
      const material=m.clone();material.color.setHex(0xffffff);material.map=skin;coated.push(material)
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      const parent=Math.abs(x)>.5?pods[Number(x>0)]:car
      parent.add(new T.Mesh(geo,material))
    }else add(geo,m,0,0,0)
  }
  const cover=paintedTexture(1536,512,g=>{
    g.fillStyle='#e7edf3';g.fillRect(0,0,1536,512)
    const stripe=(offset,col)=>{
      g.fillStyle=col;g.beginPath();g.moveTo(0,offset+64);g.lineTo(1536,offset-32);g.lineTo(1536,0);g.lineTo(0,0);g.fill()
    }
    stripe(96,'#f3f7fb');stripe(82,'#009eb5');stripe(31,'#111820')
    g.fillStyle='#106e7c';g.fillRect(0,398,1536,114)
    for(let i=0;i<3;i++){
      g.fillStyle=i===2?'#00b9c3':'#20212a';g.beginPath();g.moveTo(698+i*118,55);g.lineTo(755+i*118,55);g.lineTo(1013+i*118,392);g.lineTo(956+i*118,392);g.fill()
    }
  })
  const panels=paintedTexture(1536,512,g=>{
    g.fillStyle='#edf3fa';g.fillRect(0,0,1536,512)
    for(const [shift,color] of [[0,'#00b0c9'],[28,'#171820'],[68,'#090a0e']]){
      g.fillStyle=color;g.beginPath();g.moveTo(0,337+shift);g.bezierCurveTo(690,470+shift,1064,267+shift,1536,-260+shift);g.lineTo(1536,512);g.lineTo(0,512);g.fill()
    }
    for(let i=0;i<3;i++){
      g.fillStyle='#22171d';g.beginPath();g.moveTo(805+72*i,0);g.lineTo(850+72*i,0);g.lineTo(1010+72*i,222);g.lineTo(965+72*i,222);g.fill()
    }
  })
  box(carbon,0,.104,.39,1.76,.073,2.94)
  body(paint,0,[[-2.72,.05,.04,.2],[-2.59,.12,.095,.24],[-1.47,.22,.155,.44],[-.63,.37,.275,.465],[.22,.39,.24,.48],[.8,.48,.26,.45],[1.83,.19,.19,.31],[2.1,.12,.14,.28]])
  body(paint,0,[[.19,.05,.045,.76],[.25,.16,.236,.889],[.32,.203,.287,.876],[.56,.189,.298,.85],[.86,.16,.292,.758],[1.1,.125,.25,.69],[1.6,.12,.2,.6],[1.98,.01,.03,.5]],cover)
  const fin=new T.Shape();fin.moveTo(.78,1.015);fin.lineTo(1.67,.85);fin.lineTo(1.58,.676);fin.lineTo(.78,.79);fin.closePath()
  add(new T.ExtrudeGeometry(fin,{depth:.016,bevelEnabled:false}).rotateY(-Math.PI/2),paint,.008,0,0)
  tube(carbon,[0,1.02,.78],[0,.853,1.67],.012)
  box(carbon,0,1.162,.36,.315,.044,.074);box(gold,0,1.19,.36,.125,.026,.056)
  add(new T.SphereGeometry(.156,24,16).scale(1,.61,.5),carbon,0,1.007,.239)
  add(new T.SphereGeometry(.22,32,16).scale(1.24,.6,1.82),carbon,0,.695,-.108)
  add(new T.SphereGeometry(.146,32,22),gold,0,.815,-.07)
  add(new T.SphereGeometry(.149,32,22).scale(1,.48,1),visor,0,.821,-.085)
  add(new T.SphereGeometry(.144,32,22).scale(1,.38,1),ivory,0,.866,-.07)
  tube(carbon,[0,.936,-.53],[0,.57,-.65],.024)
  const hoop=new T.CatmullRomCurve3([[-.335,.708,.274],[-.333,.84,-.076],[-.25,.91,-.39],[0,.935,-.54],[.25,.91,-.39],[.333,.84,-.076],[.335,.708,.274]].map(p=>new T.Vector3(...p)))
  add(new T.TubeGeometry(hoop,38,.03,10,false),carbon,0,0,0)
  const sideMark=paintedTexture(1024,256,g=>{
    g.fillStyle='white';g.font='italic 900 182px Arial';g.fillText('TRIPLE A',96,185)
    g.fillRect(74,202,866,8)
  })
  const raceNumber=paintedTexture(512,256,g=>{
    g.fillStyle='#ffffff';g.textAlign='center';g.font='italic 900 222px Arial';g.fillText('07',258,201)
  })
  const decal=(side,map,z,y,w,h,x,tilt)=>{
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
    mesh.rotation.order='YXZ';mesh.rotation.y=side*Math.PI/2;mesh.rotation.x=tilt
    mesh.position.set(x*side,y,z)
    if(z>1.9){mesh.position.sub(tail.position);tail.add(mesh)}
    else if(map===sideMark)pods[Number(side>0)].add(mesh)
    else car.add(mesh)
  }
  for(const side of [-1,1]){
    const x=side*.53
    decal(side,sideMark,-.085,.462,.683,.157,.866,-.07)
    decal(side,raceNumber,.536,.89,.365,.184,.21,-.15)
    decal(side,raceNumber,2.038,.736,.385,.17,.613,0)
    box(carbon,.88*side,.148,.26,.035,.064,1.86)
    tube(bright,[side*.88,.18,-.68],[side*.88,.18,.96],.006)
    for(let i=0;i<6;i++)box(carbon,.537*side,.571-i*.011,.32+i*.043,.19+i*.003,.012,.028,.3)
    body(paint,x,[[-.65,.212,.07,.538],[-.57,.298,.118,.512],[-.27,.337,.185,.441],[.09,.326,.212,.401],[.46,.267,.18,.347],[.93,.12,.109,.264],[1.35,.031,.034,.218]],panels)
    add(new T.SphereGeometry(.2,32,16).scale(1.07,.32,.14),carbon,x,.542,-.654)
    // Scalloped inlet lip, floor scroll and canard all follow the undercut.
    for(const path of [
      [[.315,.535,-.649],[.364,.603,-.665],[.654,.607,-.661],[.758,.57,-.639],[.771,.53,-.583]],
      [[.32,.479,-.65],[.49,.473,-.68],[.728,.476,-.666],[.81,.505,-.541]],
      [[.53,.138,-.99],[.79,.192,-.88],[.893,.224,-.64],[.894,.201,-.32],[.884,.173,.42],[.839,.2,.93]]
    ]){
      const curve=new T.CatmullRomCurve3(path.map(([x,y,z])=>new T.Vector3(side*x,y,z)))
      add(new T.TubeGeometry(curve,24,.012,8),aqua,0,0,0)
    }
    tube(carbon,[x*.6,.59,-.58],[x*1.32,.704,-.72],.012);box(aqua,x*1.32,.718,-.72,.24,.045,.079)
    box(visor,x*1.32,.718,-.678,.212,.03,.008)
    for(const z of [-1.55,1.57]){
      for(const y of [.23,.45])for(const dz of [-.31,.31])tube(carbon,[.15*side,y,z+dz],[.86*side,.34,z],.028)
      tube(bright,[.15*side,.18,z],[.67*side,.45,z],.013)
    }
    // Brake ducts, pushrods and stepped wing fences.
    for(const z of [-1.54,1.58]){
      add(new T.CylinderGeometry(.136,.15,.08,32).rotateZ(Math.PI/2),trim,.62*side,.365,z)
      add(new T.TorusGeometry(.129,.011,8,28).rotateY(Math.PI/2),bright,.579*side,.365,z)
      tube(trim,[.56*side,.365,z],[.8*side,.365,z],.062)
      for(const y of [.296,.44])tube(carbon,[.602*side,y,z],[.69*side,.365,z],.026)
      tube(carbon,[side*.19,.52,z+.13],[side*.62,.245,z],.017)
      tube(trim,[side*.27,.31,z-.22],[side*.65,.33,z-.07],.009)
    }
    for(let j=0;j<3;j++)box(carbon,(.46+j*.14)*side,.145,-2.47,.012,.135,.42,-.2)
    box(aqua,.87*side,.175,.19,.013,.013,1.66)
    const tip=new T.Shape([[-2.7,.064],[-2.7,.182],[-2.567,.298],[-2.094,.366],[-2.027,.279],[-2.053,.135],[-2.37,.093]].map(p=>new T.Vector2(...p)))
    add(new T.ExtrudeGeometry(tip,{depth:.022,bevelThickness:.004,bevelSize:.004,bevelSegments:2}).rotateY(-Math.PI/2).translate(0,0,2.36),carbon,.96*side+.011,0,-2.36)
    box(aqua,.977*side,.331,-2.39,.014,.043,.634,-.12)
    box(ivory,.979*side,.289,-2.39,.017,.016,.632,-.12)
    box(carbon,.595*side,.727,2.045,.028,.37,.464,.11)
    box(aqua,.596*side,.918,2.093,.036,.073,.36,.09)
    box(ivory,.609*side,.875,2.093,.01,.011,.36,.09)
    box(glow,.588*side,.765,2.297,.019,.165,.013)
    // Swept pylons support the main plane; the hinged flap rotates above it.
    tube(carbon,[.106*side,.45,1.72],[.106*side,.7,2.075],.026)
    tube(trim,[.106*side,.68,2.053],[.106*side,.92,2.195],.014)
    add(new T.CylinderGeometry(.029,.029,.055,16).rotateZ(Math.PI/2),trim,.585*side,.943,2.208)
    for(let i=0;i<4;i++)box(aqua,side*.608,.578+i*.036,1.97,.012,.012,.235,-.21)
    for(let i=0;i<3;i++)tube(trim,[.735*side,.125+i*.042,-2.54+i*.117],[.735*side,.145+i*.042,-2.424+i*.117],.009)
    for(let n=0;n<5;n++)box(carbon,.57*side,.6-n*.024,.01+n*.057,.345,.016,.055,.36)
    for(let n=0;n<3;n++)box(carbon,.69*side,.17,.32+n*.26,.038,.062,.11)
    tube(carbon,[side*.25,.23,1.81],[side*.2,.83,2.11],.038)
    tube(trim,[side*.28,.17,1.73],[side*.32,.49,2.08],.016)
    tube(bright,[.24*side,.17,1.95],[.64*side,.4,1.49],.013)
    tube(trim,[.49*side,.25,1.1],[.55*side,.47,1.57],.036)
    box(carbon,.445*side,.254,1.93,.253,.022,.68,.23)
    box(trim,.42*side,.256,2.254,.277,.014,.067,-.15)
    for(let i=0;i<3;i++)box(carbon,side*(.625+i*.118),.171+.018*i,.684,.026,.048,.656,-.066)
  }
  for(let i=0;i<4;i++){
    add(foil(.96,.186,.035+i*.009,.046,.032),carbon,0,.11+.048*i,-2.612+.119*i)
    if(i<2)add(foil(.586,.215,.068,.026,.075),carbon,0,.636+.083*i,1.94+.091*i)
  }
  box(carbon,0,.172,1.89,1.141,.093,.31,-.155)
  box(carbon,0,.191,2.048,1.14,.027,.533,-.231)
  box(trim,0,.1,2.139,1.202,.017,.296,-.118)
  for(let n=-4;n<=4;n++)box(carbon,n*.138,.172,2.111,.015,.158,.436,-.131)
  box(carbon,0,.308,2.185,.138,.175,.034)
  for(let i=-1;i<=1;i++)for(let j=-2;j<=2;j++)box(glow,i*.032,.307+j*.026,2.209,.026,.019,.014)
  tube(trim,[0,.51,1.64],[0,.513,2.142],.083)
  tube(carbon,[0,.513,2.14],[0,.513,2.148],.074)
  const exhaust=new T.Mesh(new T.TorusGeometry(.075,.005,8,36),bright);exhaust.position.set(0,.513,2.147);car.add(exhaust)
  box(bright,0,.86,1.94,.022,.185,.045)
  const wing=new T.Group();wing.name='rearWing';wing.position.set(0,.946,2.21)
  const flap=new T.Mesh(new RoundedBoxGeometry(1.17,.197,.044,2,.012),carbon);flap.position.y=-.099;wing.add(flap)
  const livery=paintedTexture(1024,160,g=>{
    g.fillStyle='#101116';g.fillRect(0,0,1024,160)
    g.fillStyle='#00b6c5';g.fillRect(0,0,1024,9)
    g.font='italic 1000 123px Arial';g.fillStyle='#fff';g.textAlign='center';g.scale(1.24,1);g.fillText('TRIPLE A',412,125)
  })
  const label=new T.Mesh(new T.PlaneGeometry(1.171,.198),new T.MeshStandardMaterial({map:livery,roughness:.56}))
  label.position.set(0,-.098,.023);wing.add(label);wing.position.sub(tail.position);tail.add(wing)
  const weave=new T.MeshStandardMaterial({color:0x171a22,normalMap:twill(11,2),normalScale:new T.Vector2(.26,.26),roughness:.39,metalness:.08})
  flap.material=weave
  for(const side of [-1,1]){
    // Rear wing actuator linkage and brake duct lips, merged with existing parts.
    tube(trim,[0,.86,1.94],[side*.034,.946,2.19],.011)
    for(const z of [-1.54,1.58]){
      const x=side*(z<0?.639:.55)
      add(new T.TorusGeometry(.116,.016,8,28).rotateY(Math.PI/2),carbon,x,.365,z)
    }
  }
  // Body-space UVs keep the weave aligned across individual floor vanes.
  for(const geo of parts.get(carbon)){
    const xyz=geo.attributes.position,uv=new Float32Array(xyz.count*2)
    for(let i=0;i<xyz.count;i++){
      uv[i*2]=xyz.getX(i)+xyz.getY(i)*.65
      uv[i*2+1]=xyz.getZ(i)*3+xyz.getY(i)
    }
    geo.setAttribute('uv',new T.BufferAttribute(uv,2))
  }
  carbon.normalMap=twill(9,3);carbon.normalScale.setScalar(.23)
  const hotRim=bright.clone()
  hotRim.emissive.setHex(0xff4314)
  exhaust.material=hotRim
  const lip=new T.Mesh(new T.BoxGeometry(1.198,.052,.214),weave)
  lip.rotation.x=-.27;lip.position.set(0,.686,2.12).sub(tail.position);tail.add(lip)
  for(const [mat,arr] of parts){
    for(const section of [car,nose,tail]){
      const pieces=arr.filter(g=>g.userData.assembly===section)
      if(!pieces.length)continue
      const center=section.position
      const merged=mergeGeometries(pieces).translate(-center.x,-center.y,-center.z)
      section.add(new T.Mesh(merged,mat))
    }
    arr.forEach(g=>g.dispose())
  }
  // Rivals share geometry. Only solid races receive impulses from the host.
  const ghostChassis=car.clone(true),ghostWheels=wheelGroup.mesh.clone(true)
  let simplified,model
  // Start off the critical path. A failed or slow GLB never blocks the grid.
  loadFormula().then(template=>{model=template})
  function makeGhost(color,solid=false){
    const group=new T.Group()
    const material=solid?paint.clone():new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.42,transparent:true,opacity:.46,depthWrite:false,roughness:.26,metalness:.5,side:T.DoubleSide})
    if(!solid)material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        float rim=pow(1.0-abs(dot(normalize(normal),normalize(vViewPosition))),2.2);
        outgoingLight+=emissive*(rim*1.65+0.055*sin(vViewPosition.y*94.0));
        diffuseColor.a=min(0.94,diffuseColor.a*(1.0+rim));
        #include <opaque_fragment>
      `)
    }
    const chassis=ghostChassis.clone(true),wheels=ghostWheels.clone(true)
    const rearWing=chassis.getObjectByName(wing.name)
    const fore=chassis.getObjectByName(nose.name),aft=chassis.getObjectByName(tail.name)
    const sides=pods.map(p=>chassis.getObjectByName(p.name))
    // Only mutable materials need a separate copy for each physical car.
    const source={...wheelGroup.materials,glow,hotRim},own={},copies=new Map()
    if(solid)for(const [key,mat] of Object.entries(source)){
      own[key]=mat.clone()
      copies.set(mat,own[key])
    }
    for(const part of [chassis,wheels])part.traverse(o=>{if(o.isMesh){
      if(!solid||o.material===paint||o.material===aqua)o.material=material
      else if(wheelGroup.rubbers.includes(o.material))o.material=own.tyre
      else if(copies.has(o.material))o.material=copies.get(o.material)
      o.castShadow=false;o.receiveShadow=solid;o.renderOrder=solid?0:4
    }})
    simplified??=distantCar()
    simplified.users++
    const far=new T.Group()
    far.add(new T.Mesh(simplified.shell,material),new T.Mesh(simplified.dark,solid?trim:material))
    far.visible=false
    const horizon=new T.Mesh(simplified.horizon,material)
    horizon.visible=false
    group.add(chassis,wheels,far,horizon)
    const contact=solid?shadow.clone():null
    if(contact)group.add(contact)
    let level=0,medium=null
    const wheelList=wheels.children.slice(),base=.42
    let spin=0
    function animate(dt,speed,steer,braking=false,distance=0,compound,drs=false,lamp=0,damage=0,lift=0,out=0){
      // distance is normalized to a 720 px vertical projection.
      level=detailLevel(level,1440/Math.max(.01,distance),damage&1023)
      if(level===1&&model&&solid&&!medium){
        medium=middleRig(model,material,own.glow)
        group.add(medium.model)
      }
      const middle=level===1&&!!medium
      if(medium)medium.model.visible=middle
      const fallback=level===1&&!middle
      far.visible=level===2||(fallback&&distance>39&&!(damage&1023))
      horizon.visible=level===3
      chassis.visible=wheels.visible=!(middle||far.visible||horizon.visible)
      if(contact)contact.visible=level<2
      spin=(spin-speed*dt/.364)%(Math.PI*2)
      material.emissiveIntensity=base+(braking?1.05:0)
      if(far.visible||horizon.visible)return
      fore.visible=!(damage&16);aft.visible=!(damage&32)
      crush(sides[0],-1,((damage>>18)&15)/15);crush(sides[1],1,((damage>>22)&15)/15)
      fore.rotation.z=((damage>>10)&15)*.008;aft.rotation.z=-((damage>>14)&15)*.013
      chassis.position.y=wheels.position.y=lift
      rearWing.rotation.x+=((drs?1.43:.32)-rearWing.rotation.x)*(1-Math.exp(-dt*15))
      if(solid){
        if(compound)wheelGroup.appearance(own,compound,braking?Math.min(1,Math.abs(speed)/52):0)
        updateLamp(own.glow,braking,lamp)
        own.hotRim.emissiveIntensity=braking?0:Math.min(1,Math.abs(speed)/80)
      }
      if(middle){
        medium.pose(spin,steer,rearWing.rotation.x,damage,lift,out)
        return
      }
      for(const w of wheelList){
        const bit=1<<w.userData.corner,flat=damage&(bit<<6)
        w.position.x=Math.sign(w.position.x)*((w.position.z<0?.839:.789)+out)
        w.visible=!(damage&bit);w.scale.set(1,flat?.77:1,flat?.77:1);w.position.y=flat?.282:.365
        w.rotation.order='YXZ'
        w.rotation.y=w.position.z<0?-steer*.34:0
        w.rotation.x=spin
      }
    }
    function dispose(){
      medium?.dispose()
      material.dispose()
      for(const mat of copies.values())mat.dispose()
      if(--simplified.users===0){
        simplified.shell.dispose();simplified.dark.dispose();simplified.horizon.dispose();simplified=null
      }
    }
    const pieces=wheelList.slice().sort((a,b)=>a.userData.corner-b.userData.corner).concat(fore,aft)
    return {group,animate,material,dispose,pieces}
  }
  // The rear lamps are bright lamp faces, a real point light that reaches
  // nearby bodywork, and soft additive halos that only show while the lights
  // are on in dark or rainy weather (and never in the cockpit view).
  const tailLamp=new T.PointLight(0xff1e26,0,12,2);tailLamp.position.set(0,.55,2.85);car.add(tailLamp)
  // Soft additive halos around the lit lamp faces. They stay hidden in the
  // cockpit view and make the rear lights read clearly in dark or rainy weather.
  const haloCanvas=document.createElement('canvas');haloCanvas.width=haloCanvas.height=128
  const hg=haloCanvas.getContext('2d'),grad=hg.createRadialGradient(64,64,0,64,64,64)
  grad.addColorStop(0,'rgba(255,120,105,1)');grad.addColorStop(.22,'rgba(255,52,44,.82)');grad.addColorStop(.55,'rgba(255,24,24,.28)');grad.addColorStop(1,'rgba(255,0,0,0)')
  hg.fillStyle=grad;hg.fillRect(0,0,128,128)
  const haloTex=new T.CanvasTexture(haloCanvas);haloTex.colorSpace=T.SRGBColorSpace
  const tailHalos=[[-0.588,.765,2.31,.62],[.588,.765,2.31,.62],[0,.31,2.24,.46]].map(([x,y,z,s])=>{
    const sp=new T.Sprite(new T.SpriteMaterial({map:haloTex,color:0xff3a30,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false,opacity:0}))
    sp.position.set(x,y,z);sp.scale.set(s,s,1);sp.visible=false;car.add(sp)
    return sp
  })
  // Mirror the body, rims and lamps, but not the contact decal or cockpit.
  const shadow=new T.Mesh(new T.PlaneGeometry(3.55,6.6),new T.ShaderMaterial({transparent:true,depthWrite:false,
    vertexShader:'varying vec2 tc; void main(){tc=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 tc;
      void main(){vec2 p=abs(tc-.5);
      float wheels=1.-smoothstep(.036,.128,length((p-vec2(.229,.24))*vec2(1.,1.32)));
      float body=1.-smoothstep(.21,.45,max(p.x*1.31,p.y));
      gl_FragColor=vec4(.01,.01,.02,max(wheels*.97,body*.89));}` }))
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.025;root.add(shadow)
  function updateLamp(material,braking,lamp){
    const flash=Math.floor(performance.now()/1000)%2===0
    const level=flash?Math.max(braking?.68:0,clamp(lamp,0,1)):0
    material.color.setHex(level>.04?(braking?0xffb4a8:0xff4b44):0x43070c)
    return level
  }
  function animate(c,delta,inside,env){
    const d=c.condition,fresh=(c.install??0)>.55
    const dent=1-clamp(((c.install||0)-.27)/.44,0,1)
    crush(pods[0],-1,dent*d.dents[0]);crush(pods[1],1,dent*d.dents[1])
    nose.visible=fresh||!(d.broken&16);tail.visible=fresh||!(d.broken&32)
    nose.rotation.z=fresh?0:(1-d.front)*.12;tail.rotation.z=fresh?0:-(1-d.rear)*.19
    nose.position.z=-2.4-(fresh&&d.front<1?(c.wheelOut||0)*.64:0)
    tail.position.z=2.08+(fresh&&d.rear<1?(c.wheelOut||0)*.64:0)
    car.visible=!inside
    car.position.y=c.heave
    shadow.position.y=.025-(inside?0:c.lift||0)
    shadow.visible=!inside
    car.rotation.set(c.pitch,0,c.bodyRoll)
    const wet=env?.wet||0
    for(const panel of coated){
      panel.roughness=.24-.105*wet
      panel.clearcoatRoughness=.11-.065*wet
      panel.envMapIntensity=1.06+wet*.27
    }
    hotRim.emissiveIntensity=c.gas*Math.min(1,c.rpm/12500)
    wheelGroup.animate(c,inside)
    const braking=c.braking,level=inside?0:updateLamp(glow,braking,env?.lamp??0)
    tailLamp.intensity=level*(braking?15:9.5)
    tailLamp.visible=!inside&&level>.02
    for(const sp of tailHalos){
      const lit=!inside&&level>.04&&(tail.visible||sp===tailHalos[2])
      sp.visible=lit
      if(lit){const base=sp===tailHalos[2]?.46:.62,size=base*(braking?1.3:1);sp.scale.set(size,size,1);sp.material.opacity=level*(braking?.96:.7)}
    }
    const angle=c.drs?1.43:.32
    wing.rotation.x+= (angle-wing.rotation.x)*(1-Math.exp(-delta*15))
    if(!delta)wing.rotation.x=angle
  }
  const pieces=[...wheelGroup.mesh.children].sort((a,b)=>a.userData.corner-b.userData.corner).concat(nose,tail)
  return {mesh:root,animate,makeGhost,pieces}
}
