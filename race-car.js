import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {twill} from './finishes.js'
import {discGlow} from './brakes.js'
import {detailLevel,horizonGeometry,middleRig,loadFormula} from './formula-lod.js'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {clamp} from './track.js'
import {graphite,brass,paintedTexture} from './apx-livery.js'
import {teams} from './teams.js'
import {haloPrint,hoopInk,crownInk} from './halo-print.js'
import {teamMap,reskin} from './team-paint.js'
import {wheelCover} from './papaya.js'

// Spanwise sections form a swept, cambered airfoil with a rounded leading edge.
function foil(halfSpan,chord,rise,sweep,tip){
  const vertices=[],indices=[],uv=[],sections=42,ring=16
  for(let i=0;i<=sections;i++){
    const u=i*2/sections-1,span=Math.abs(u),local=chord*(1-.16*span**3)
    const gull=halfSpan>.8?Math.exp(-(((span-.61)/.24)**2)):0
    for(let j=0;j<ring;j++){
      const a=j*Math.PI*2/ring,t=(1-Math.cos(a))*.5
      const thickness=Math.sin(a)*(.018-.012*t)
      const y=rise*(t-.5)*(1+.36*gull)+.029*gull+.019*Math.sin(Math.PI*t)+tip*(span**2-.28)-.018*Math.exp(-u*u*12)
      vertices.push(u*halfSpan,y+thickness,(t-.5)*local+sweep*span**2+.033*gull)
      uv.push(1-i/sections,t)
      if(i){
        const v=i*ring+j,n=i*ring+(j+1)%ring
        indices.push(v-ring,n-ring,v,v,n-ring,n)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices);geo.computeVertexNormals()
  return geo
}

function wheels(slicks){
  const assembly=new T.Group(),wheels=[],rubbers=[],casings=[]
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
    disc(256,'#24242a');disc(252,'#8d8e91');disc(248,'#14171a');disc(231,'#303035');disc(223,'#090a0f')
    for(let i=0;i<60;i++){
      g.rotate(Math.PI/30);g.fillStyle='#1f2025';g.fillRect(-5,38,12,177)
      g.fillStyle='#414249';g.fillRect(-5,48,2,159)
      g.fillStyle='#15161a';g.fillRect(-3,55,6,144)
    }
    for(const r of [108,149,170,192]){g.strokeStyle='#414144';g.beginPath();g.arc(0,0,r,0,2*Math.PI);g.stroke()}
    disc(81,'#35353e');disc(75,'#17181c');disc(56,'#63646a');disc(49,'#202026');disc(33,'#95826b');disc(21,'#0c0c10')
    for(let i=0;i<12;i++){
      g.rotate(Math.PI/6);g.fillStyle='#676772';g.fillRect(-3,61,6,6)
      g.fillStyle='#312d27';g.fillRect(-3,27,6,8)
    }
  })
  const face=new T.MeshStandardMaterial({map:alloy,metalness:.72,roughness:.3,envMapIntensity:1})
  const marking=paintedTexture(768,768,g=>{
    g.translate(384,384);g.strokeStyle='white';g.fillStyle='white';g.textAlign='center';g.font='italic 900 43px Arial'
    for(const text of ['P ZERO','PIRELLI']){
      g.lineWidth=11;g.beginPath();g.arc(0,0,332,-.96,.92);g.stroke()
      g.lineWidth=3;g.beginPath();g.arc(0,0,268,0,Math.PI);g.stroke()
      g.fillRect(-182,-288,11,24);g.fillRect(-194,-287,5,25)
      for(let i=0;i<text.length;i++){
        g.save();g.rotate((i-(text.length-1)/2)*.106);g.fillText(text[i],0,-307);g.restore()
      }
      g.rotate(Math.PI)
    }
  })
  const rotor=new T.MeshBasicMaterial({color:0x1c1b1c}),rearRotor=rotor.clone()
  const band=new T.MeshBasicMaterial({map:marking,transparent:true,depthWrite:false}),chalk=new T.Color(0xdeddd8)
  for(const side of [-1,1])for(const z of [-1.54,1.58]){
    const wheel=new T.Group(),w=z>0?.211:.161
    const points=[[.215,-w],[.282,-w],[.329,-w+.007],[.353,-w+.024],[.361,-w+.048],[.364,0],[.361,w-.048],[.353,w-.024],[.329,w-.007],[.282,w],[.215,w]]
    const material=tyre.clone(),corner=(z>0?2:0)+(side>0?1:0)
    rubbers[corner]=material
    const tire=new T.Mesh(new T.LatheGeometry(points.map(p=>new T.Vector2(...p)),76),material)
    tire.name='tread'
    if(slicks){
      const casing=casings[corner]=slicks.rubber.clone()
      const slick=new T.Mesh(slicks.geometry,casing)
      slick.name='slick';slick.scale.x=w/.161
      if(side<0)slick.rotation.y=Math.PI
      slick.rotateX(-Math.PI/2)
      wheel.add(slick)
    }
    // Map the circumference along U. Shoulders occupy the outer rows.
    const uv=tire.geometry.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setY(i,.5+points[i%points.length][1]/(2*w))
    for(const sign of [side,-side]){
      // Keep the rim backing inside the imported shoulder so the embossed
      // lettering and stripe aren't masked by the old flat sidewall.
      const cheek=new T.Mesh(new T.RingGeometry(.226,.253,56),wall)
      cheek.rotation.y=sign*Math.PI/2;cheek.position.x=sign*w*.867
      wheel.add(cheek)
    }
    tire.rotation.z=Math.PI/2;wheel.add(tire)
    const rim=new T.Mesh(new T.CylinderGeometry(.229,.229,2*w+.012,40),hub);rim.rotation.z=Math.PI/2;wheel.add(rim)
    for(const sign of z<0?[side,-side]:[side]){
      for(const [radius,material,offset] of [[.229,face,.008],[.182,rotor,.011],[.35,band,.009]]){
        const disk=new T.Mesh(material===rotor?new T.RingGeometry(.163,.18,56):new T.CircleGeometry(radius,72),material===rotor&&z>0?rearRotor:material);disk.rotation.y=sign*Math.PI/2;disk.position.x=sign*(w+offset);wheel.add(disk)
      }
    }
    const nut=new T.Mesh(new T.CylinderGeometry(.027,.036,.024,12),hub)
    nut.rotation.z=Math.PI/2;nut.position.x=side*(w+.017);wheel.add(nut)
    wheel.name='wheel'+corner;wheel.userData.corner=corner
    wheel.position.set((1-w)*side,.365,z);wheels.push(wheel);assembly.add(wheel)
  }
  function appearance({rotor,rearRotor,band,tyre,slick},compound,front=22,rear=front){
    const print=slicks?.maps[compound.code]
    if(slick){
      slick.visible=!!print
      if(print)slick.map=print
    }
    band.visible=tyre.visible=!print
    discGlow(front,rotor.color);if(rearRotor)discGlow(rear,rearRotor.color)
    band.color.set(compound.color).lerp(chalk,.41).multiplyScalar(.68)
    const pattern=patterns[compound.code==='W'?2:compound.code==='I'?1:0]
    if(tyre.map!==pattern){tyre.map=pattern;tyre.bumpMap=heights[patterns.indexOf(pattern)];tyre.bumpScale=pattern===tread?.0024:.012}
  }
  const materials={rotor,rearRotor,band,tyre},soil=new T.Color(3.1,2.25,1.35)
  if(slicks)materials.slick=slicks.rubber
  function animate(c,frontOnly=false){
    appearance(materials,c.tyre,Math.max(c.discs[0],c.discs[1]),Math.max(c.discs[2],c.discs[3]))
    const dirt=c.ground.dirt
    tyre.roughness=.84-.09*c.wet
    for(const wheel of wheels){
      const i=wheel.userData.corner,bit=1<<i,d=c.condition
      const installed=c.install??0,fresh=installed>.55
      const flat=!fresh&&(d.flat&bit)
      // During a stop the crew owns both wheel sets, including the carriers'
      // motion along the car. Render the fixed rig only while driving.
      wheel.visible=!c.service&&(!frontOnly||wheel.position.z<0)&&!(d.broken&bit)
      const wear=1-d.rubber[i],rubber=rubbers[i]
      rubber.visible=tyre.visible
      if(slicks){
        const casing=casings[i]
        casing.visible=materials.slick.visible;casing.map=materials.slick.map
        casing.roughness=.89-.17*c.wet+.045*wear
        casing.normalScale.setScalar((.83-.43*wear)/(1+.00065*c.speed*c.speed))
        casing.color.setScalar(1.39+.32*wear).lerp(soil,.62*dirt)
      }
      rubber.map=tyre.map;rubber.bumpMap=tyre.bumpMap
      rubber.bumpScale=tyre.bumpScale*(1-.46*wear)/(1+.00078*c.speed*c.speed)
      rubber.roughness=tyre.roughness-.13*wear
      rubber.color.setScalar(1+.32*wear).lerp(soil,.85*dirt)
      const hop=c.kerb||c.rough?clamp(c.springs[i]-c.heave,c.ground.trap?-.034:-.009,.021):0
      wheel.position.y=.365-(flat?.083:0)+(frontOnly?c.lift||0:0)+hop
      wheel.position.x=(i%2?1:-1)*((i<2?.839:.789)+(c.wheelOut||0))
      wheel.scale.set(1,flat?.77:1,flat?.77:1)
      // The inside wheel turns a little farther. Spin is integrated by the
      // physics loop, so it is continuous across camera changes and in reverse.
      wheel.rotation.order='YXZ'
      wheel.rotation.y=wheel.position.z<0?-Math.atan2(Math.tan(c.wheelAngle),1-wheel.position.x*Math.tan(c.wheelAngle)/3.58):0
      wheel.rotation.x=i<2?c.frontSpin:c.spin-.11*c.skid
      wheel.rotation.z=fresh?0:(i%2?1:-1)*(1-d.mounts[i])*.18
    }
  }
  return {mesh:assembly,animate,materials,appearance,rubbers,face}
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
export function makeCar(initial='apex',slicks=null){
  const maps=new Map(),bodyPanels=[]
  function decal(part){
    const map=teamMap(initial,part)
    maps.set(part,map)
    return map
  }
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
  const paint=new T.MeshPhysicalMaterial({color:graphite,metalness:.37,roughness:.235,clearcoat:.91,clearcoatRoughness:.116,envMapIntensity:1.28})
  const carbon=new T.MeshStandardMaterial({color:0x141419,metalness:.08,roughness:.41,envMapIntensity:.53})
  const gold=new T.MeshPhysicalMaterial({color:brass,metalness:.52,roughness:.31,clearcoat:.54,clearcoatRoughness:.18})
  const coated=[paint,gold],skins=new Set(),wingPrint=new Set()
  const trim=new T.MeshStandardMaterial({color:0x30333b,metalness:.8,roughness:.28,envMapIntensity:1})
  const ivory=new T.MeshStandardMaterial({color:0xdad4c9,metalness:.2,roughness:.33,envMapIntensity:.8})
  const duct=new T.MeshStandardMaterial({color:0x050508,roughness:.95,envMapIntensity:.08})
  const visor=new T.MeshPhysicalMaterial({color:0x162c3a,metalness:.85,roughness:.105,clearcoat:1,iridescence:.56,envMapIntensity:1.45})
  const bright=new T.MeshStandardMaterial({color:0xa9adb6,roughness:.3,metalness:.82,envMapIntensity:1})
  const cameraCap=new T.MeshStandardMaterial({color:0xe1ec34,metalness:.19,roughness:.29})
  const wheelGroup=wheels(slicks);root.add(car,wheelGroup.mesh)
  const glow=new T.MeshBasicMaterial({color:0xff1827,toneMapped:false})
  const add=(g,m,x,y,z,assembly)=>{
    g.translate(x,y,z)
    if(!parts.has(m))parts.set(m,[])
    const p=g.index?g.toNonIndexed():g;p.deleteAttribute('uv');parts.get(m).push(p)
    p.userData.assembly=assembly??(z< -2?nose:z>1.8&&y>.54?tail:car)
  }
  const box=(m,x,y,z,w,h,d,tilt=0)=>{
    const bevel=Math.min(.006,w*.22,h*.22,d*.22)
    const g=Math.max(w,h,d)>.35&&bevel>.002?new RoundedBoxGeometry(w,h,d,1,bevel):new T.BoxGeometry(w,h,d)
    add(g.rotateX(tilt),m,x,y,z)
  }
  function tube(m,from,to,r,assembly){
    const a=new T.Vector3(...from),b=new T.Vector3(...to),diff=b.clone().sub(a)
    const geo=new T.CylinderGeometry(r,r,diff.length(),10)
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),diff.normalize()))
    add(geo,m,...a.lerp(b,.5).toArray(),assembly)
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
    const v=[],idx=[],uv=[],n=48
    rings.forEach(([z,w,h,y],i)=>{
      for(let j=0;j<=n;j++){
        const r=(j/n-.5)*2*Math.PI
        const a=Math.sin(r),b=Math.cos(r),pod=Math.abs(x)>.5
        const cut=pod?.68*Math.max(0,-b)*clamp((.93-z)/1.23,0,1):0
        const profile=pod?.68:x===0&&z<-.5?.79:.92
        // Taper the radiator outlet into the gearbox. Dip the top skin
        // between the engine spine and the raised outer shoulder.
        const rear=pod?clamp((z-.09)/1.26,0,1):0
        const valley=pod?.047*Math.max(0,b)**3*Math.sin(Math.PI*clamp((z+.56)/1.72,0,1)):0
        v.push(x*(1-.36*rear)+w*Math.sign(a)*Math.abs(a)**profile*(1-cut),y+h*Math.sign(b)*Math.abs(b)**profile-valley,z)
        uv.push(1-j/n,(z-rings[0][0])/(rings.at(-1)[0]-rings[0][0]))
        const k=i*(n+1)+j
        if(i&&j)idx.push(k-1,k,k-n-2,k,k-n-1,k-n-2)
      }
    })
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.setIndex(idx);geo.computeVertexNormals()
    if(skin){
      const material=m.clone();material.color.setHex(0xffffff);material.map=skin;coated.push(material);skins.add(material)
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      const parent=Math.abs(x)>.5?pods[Number(x>0)]:car
      parent.add(new T.Mesh(geo,material))
      bodyPanels.push({geo,x,skin,base:geo.attributes.position.array.slice()})
    }else add(geo,m,0,0,0)
  }
  const cover=decal('engine'),panels=decal('pod')
  const floorPlan=new T.Shape([[-.3,-1.061],[.3,-1.061],[.77,-.815],[.89,-.63],[.89,.87],[.53,1.21],[.53,1.86],[-.53,1.86],[-.53,1.21],[-.89,.87],[-.89,-.63],[-.77,-.815]].map(p=>new T.Vector2(...p)))
  add(new T.ExtrudeGeometry(floorPlan,{depth:.044,bevelSize:.008,bevelThickness:.01,bevelSegments:2}).rotateX(Math.PI/2),carbon,0,.133,0)
  body(paint,0,[[-2.72,.008,.008,.157],[-2.694,.081,.039,.176],[-2.59,.125,.067,.229],[-2.27,.151,.097,.29],[-1.47,.215,.161,.447],[-.63,.338,.244,.482],[.22,.38,.24,.478],[.8,.456,.258,.433],[1.83,.19,.19,.31],[2.1,.12,.14,.28]],decal('nose'))
  body(paint,0,[[.19,.05,.045,.76],[.25,.151,.222,.887],[.33,.208,.271,.858],[.56,.216,.278,.829],[.86,.196,.285,.739],[1.1,.168,.246,.69],[1.6,.154,.202,.584],[1.98,.01,.03,.5]],cover)
  const fin=new T.Shape();fin.moveTo(.66,1.045);fin.quadraticCurveTo(1.08,1.005,1.69,.84);fin.lineTo(1.63,.685);fin.lineTo(.66,.77);fin.closePath()
  add(new T.ExtrudeGeometry(fin,{depth:.013,bevelEnabled:false}).rotateY(-Math.PI/2),gold,.0065,0,0)
  tube(gold,[0,1.052,.68],[0,.84,1.69],.009)
  tube(carbon,[0,1.085,.33],[0,1.197,.348],.024)
  box(carbon,0,1.197,.348,.313,.044,.082);box(cameraCap,0,1.218,.35,.226,.019,.081)
  add(new T.TorusGeometry(.099,.014,10,40).scale(1.34,.82,1),gold,0,1.02,.222)
  add(new T.SphereGeometry(.097,28,14).scale(1.38,.87,.35),duct,0,1.02,.22)
  // Seat, headrest and a closed, smoked visor inside the safety hoop.
  add(new T.SphereGeometry(.22,32,16).scale(1.24,.54,1.82),duct,0,.699,-.108)
  add(new T.SphereGeometry(.15,36,24).scale(1,1.08,1.1),paint,0,.823,-.066)
  add(new T.SphereGeometry(.153,32,22).scale(1,.55,1.08),carbon,0,.839,-.078)
  add(new T.SphereGeometry(.15,36,22).scale(1,.42,1),visor,0,.845,-.101)
  add(new T.SphereGeometry(.14,32,16).scale(1,.43,1.05),gold,0,.918,-.065)
  add(new T.SphereGeometry(.115,32,16).scale(1,.46,1.09),paint,0,.94,-.065)
  add(new T.TorusGeometry(.146,.004,6,32).rotateX(Math.PI/2),ivory,0,.889,-.066)
  tube(carbon,[0,.936,-.53],[0,.57,-.65],.024)
  const hoop=new T.CatmullRomCurve3([[-.335,.708,.274],[-.333,.84,-.076],[-.25,.91,-.39],[0,.935,-.54],[.25,.91,-.39],[.333,.84,-.076],[.335,.708,.274]].map(p=>new T.Vector3(...p)))
  add(new T.TubeGeometry(hoop,38,.03,10,false),paint,0,0,0)
  const endPrint=new T.MeshStandardMaterial({map:decal('end'),roughness:.48})
  wingPrint.add(endPrint)
  for(const side of [-1,1]){
    const x=side*.53
    // Layered edge blades step up over the floor and roll in at the tyre.
    const sill=new T.CatmullRomCurve3([[.712,.134,-.884],[.864,.177,-.705],[.894,.197,-.326],[.894,.165,.314],[.871,.167,.808],[.799,.215,1.025]].map(([x,y,z])=>new T.Vector3(side*x,y,z)))
    for(const h of [0,.031])add(new T.TubeGeometry(sill,26,.021,8).scale(1,.55,1),carbon,0,.067+h,0)
    add(new T.TubeGeometry(sill,26,.005,6),gold,0,.015,0)
    for(let n=0;n<4;n++){
      const blade=new T.Shape()
      blade.moveTo(-1.01+n*.047,.082)
      blade.bezierCurveTo(-.96,.21,-.79,.225,-.425,.152)
      blade.lineTo(-.21,.082);blade.closePath()
      const fin=new T.ExtrudeGeometry(blade,{depth:.009,bevelEnabled:false,curveSegments:8})
      add(fin.rotateY(-Math.PI/2+side*.086),carbon,side*(.34+n*.137),0,0)
    }
    body(paint,x,[[-.65,.212,.07,.538],[-.57,.298,.118,.512],[-.27,.337,.196,.43],[.09,.326,.237,.376],[.46,.267,.199,.328],[.93,.12,.129,.244],[1.35,.031,.051,.169]],panels)
    add(new RoundedBoxGeometry(.419,.13,.063,4,.031),duct,x,.54,-.644)
    // Scalloped inlet lip, floor scroll and canard all follow the undercut.
    for(const path of [
      [[.315,.535,-.649],[.364,.603,-.665],[.654,.607,-.661],[.758,.57,-.639],[.771,.53,-.583]],
      [[.32,.479,-.65],[.49,.473,-.68],[.728,.476,-.666],[.81,.505,-.541]],
      [[.53,.138,-.99],[.79,.192,-.88],[.893,.224,-.64],[.894,.201,-.32],[.884,.173,.42],[.839,.2,.93]]
    ]){
      const curve=new T.CatmullRomCurve3(path.map(([x,y,z])=>new T.Vector3(side*x,y,z)))
      add(new T.TubeGeometry(curve,24,.011,8),paint,0,0,0)
    }
    tube(carbon,[x*.6,.59,-.58],[x*1.32,.704,-.72],.012);box(paint,x*1.32,.718,-.72,.24,.045,.079)
    tube(carbon,[x*1.35,.597,-.58],[x*1.34,.712,-.7],.01)
    box(visor,x*1.32,.718,-.678,.212,.03,.008)
    for(const z of [-1.55,1.57]){
      for(const y of [.23,.45])for(const dz of [-.31,.31])tube(carbon,[.102*side,y,z+dz],[.86*side,.34,z],.023)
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
    for(let j=0;j<3;j++)box(carbon,(.46+j*.14)*side,.082,-2.47,.008,.062,.42,-.16)
    const tip=new T.Shape()
    tip.moveTo(-2.699,.064)
    tip.bezierCurveTo(-2.696,.266,-2.583,.34,-2.145,.365)
    tip.quadraticCurveTo(-2.019,.372,-2.033,.239)
    tip.lineTo(-2.061,.121);tip.quadraticCurveTo(-2.34,.075,-2.699,.064)
    add(new T.ExtrudeGeometry(tip,{depth:.022,bevelThickness:.004,bevelSize:.004,bevelSegments:2}).rotateY(-Math.PI/2).translate(0,0,2.36),carbon,.96*side+.011,0,-2.36)
    const badge=new T.Mesh(new T.PlaneGeometry(.326,.102),endPrint)
    badge.rotation.y=side*Math.PI/2;badge.position.set(.976*side,.239,-2.295).sub(nose.position);nose.add(badge)
    for(let i=0;i<3;i++)tube(trim,[.945*side,.135+i*.046,-2.56+i*.122],[.945*side,.185+i*.046,-2.46+i*.122],.006)
    // Swept rear endplates flare out from the diffuser, blending into the
    // gold underside of the wing. The rain strips sit on their trailing edges.
    const edge=[[.304,.457,1.88,2.16],[.4,.473,1.873,2.16],[.51,.484,1.88,2.156],[.59,.502,1.874,2.165],
      [.696,.547,1.878,2.211],[.82,.596,1.9,2.25],[.9,.606,1.957,2.255],[.948,.599,2.04,2.232]]
    for(let i=1;i<edge.length;i++){
      const [y,x,z,z2]=edge[i-1],[v,u,w,w2]=edge[i]
      const corners=[[x,y,z],[x,y,z2],[u,v,w2],[u,v,w]]
      for(const inside of [false,true]){
        const geo=new T.BufferGeometry(),pts=[]
        for(const j of [0,1,2,0,2,3]){
          const [a,b,c]=corners[j];pts.push((a+(inside?-.012:.012))*side,b,c)
        }
        if(inside!==(side>0))for(let j=0;j<18;j+=9)for(let k=0;k<3;k++)[pts[j+k],pts[j+3+k]]=[pts[j+3+k],pts[j+k]]
        geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.computeVertexNormals()
        add(geo,inside&&i>=4?gold:carbon,0,0,0,tail)
      }
      tube(carbon,[side*x,y,z],[side*u,v,w],.013,tail)
      tube(carbon,[side*x,y,z2],[side*u,v,w2],.015,tail)
    }
    for(let j=0;j<10;j++){
      const f=j/9
      add(new T.SphereGeometry(.009,8,6),glow,side*(.55+.055*f),.701+.151*f,2.229+.042*f)
    }
    add(new T.CylinderGeometry(.022,.022,.042,16).rotateZ(Math.PI/2),trim,.585*side,.939,2.206)
    for(let i=0;i<3;i++)tube(trim,[.77*side,.125+i*.047,-2.54+i*.117],[.77*side,.145+i*.047,-2.424+i*.117],.005)
    for(let n=0;n<9;n++){
      const z=-.112+n*.059,y=.591-n*.004-n*n*.00092
      const scoop=new T.CatmullRomCurve3([[.39,y+.013,z],[.457,y+.008,z+.014],[.56,y+.018,z+.015],[.638-n*.003,y+.021,z]].map(([x,y,z])=>new T.Vector3(side*x,y,z)))
      add(new T.TubeGeometry(scoop,7,.012,5),carbon,0,0,0)
    }
    for(let n=0;n<3;n++)box(carbon,.69*side,.17,.32+n*.26,.038,.062,.11)
    tube(carbon,[side*.25,.23,1.81],[side*.49,.417,2.11],.023)
    tube(bright,[.24*side,.17,1.95],[.64*side,.4,1.49],.013)
    tube(trim,[.49*side,.25,1.1],[.55*side,.47,1.57],.036)
    box(carbon,.445*side,.254,1.93,.253,.022,.68,.23)
    box(trim,.42*side,.256,2.254,.277,.014,.067,-.15)
    for(let i=0;i<3;i++)box(carbon,side*(.625+i*.118),.171+.018*i,.684,.026,.048,.656,-.066)
  }
  for(let i=0;i<4;i++){
    const geo=foil(.96,.19,.035+i*.009,.046,.032),y=.11+.048*i,z=-2.612+.119*i
    if(i<2){
      const print=new T.MeshStandardMaterial({map:decal(i?'flap':'front'),metalness:.22,roughness:.34,envMapIntensity:.85})
      wingPrint.add(print);nose.add(new T.Mesh(geo.translate(0,y-.18,z+2.4),print))
    }else add(geo,carbon,0,y,z)
  }
  add(foil(.578,.332,.094,.036,.094),gold,0,.727,2.032)
  add(foil(.55,.167,.071,.026,.054),carbon,0,.375,2.02)
  add(new T.TubeGeometry(new T.CatmullRomCurve3([[0,.508,1.86],[0,.698,1.966],[0,.824,2.014],[0,.918,2.17]].map(p=>new T.Vector3(...p))),24,.03,10).scale(.72,1,1),carbon,0,0,0,tail)
  for(const side of [-1,1]){
    // Curved edge of each venturi throat, visible from the chase camera.
    const arch=new T.CatmullRomCurve3([[.07,.167,2.28],[.153,.251,2.286],[.255,.278,2.277],[.47,.271,2.274],[.526,.215,2.241],[.563,.087,2.192]].map(([x,y,z])=>new T.Vector3(side*x,y,z)))
    add(new T.TubeGeometry(arch,25,.014,8),carbon,0,0,0)
    add(foil(.239,.113,.048,.013,.038).rotateZ(side*.102),carbon,side*.298,.43,2.063,tail)
  }
  box(carbon,0,.172,1.89,1.141,.093,.31,-.155)
  box(carbon,0,.191,2.048,1.14,.027,.533,-.231)
  box(trim,0,.1,2.139,1.202,.017,.296,-.118)
  for(let n=-4;n<=4;n++)if(n)box(carbon,n*.138,.172,2.111,.015,.158,.436,-.131)
  add(new RoundedBoxGeometry(.137,.175,.23,2,.017),carbon,0,.309,2.186)
  add(new RoundedBoxGeometry(.125,.162,.016,1,.007),trim,0,.31,2.303)
  for(let row=-2;row<=2;row++)for(let col=-1;col<=1;col++){
    const x=col*.035,y=.31+row*.029
    add(new RoundedBoxGeometry(.029,.023,.009,1,.003),glow,x,y,2.315)
  }
  // Twin beam-wing supports bridge the diffuser and the wheel uprights.
  for(const side of [-1,1]){
    tube(carbon,[.06*side,.38,1.98],[.57*side,.416,1.76],.019)
    tube(trim,[.101*side,.486,1.87],[.412*side,.41,2.032],.013)
    tube(carbon,[.048*side,.446,1.935],[.222*side,.229,2.172],.014)
    for(let n=0;n<3;n++)box(carbon,side*(.191+n*.131),.146,2.24,.014,.147,.13,-.27)
  }
  tube(trim,[0,.51,1.64],[0,.518,2.209],.069)
  tube(duct,[0,.518,2.208],[0,.518,2.212],.065)
  const exhaust=new T.Mesh(new T.TorusGeometry(.067,.0035,8,36),bright);exhaust.position.set(0,.518,2.215);car.add(exhaust)
  for(const z of [1.959,1.981,2.091])add(new T.TorusGeometry(.069,.0028,6,32),bright,0,.516,z)
  const wing=new T.Group();wing.name='rearWing';wing.position.set(0,.946,2.21)
  const flap=new T.Mesh(new RoundedBoxGeometry(1.17,.197,.044,2,.012),carbon);flap.position.y=-.099;wing.add(flap)
  const label=new T.Mesh(new T.PlaneGeometry(1.157,.183),new T.MeshStandardMaterial({map:decal('rear'),roughness:.42}))
  wingPrint.add(label.material)
  const inner=new T.Mesh(new T.PlaneGeometry(1.157,.183),new T.MeshStandardMaterial({map:decal('inner'),roughness:.47}))
  inner.rotation.y=Math.PI;inner.position.set(0,-.098,-.023);wing.add(inner);wingPrint.add(inner.material)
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
  // Keep the field on neutral geometry and wheel covers when changing team.
  const neutralFace=wheelGroup.face.clone()
  ghostWheels.traverse(o=>{if(o.material===wheelGroup.face)o.material=neutralFace})
  ghostChassis.traverse(o=>{if(skins.has(o.material))o.geometry=o.geometry.clone()})
  const helmet=paint.clone()
  helmet.color.setHex(0xffffff);helmet.map=crownInk(initial)
  helmet.metalness=.19;helmet.clearcoat=.82;helmet.roughness=.29
  // One smooth outer shell over the visor seam. The grid shares the
  // neutral mould already merged into the chassis for the lower LODs.
  const crown=new T.SphereGeometry(.156,40,16,0,Math.PI*2,0,1.31)
  const pts=crown.attributes.position
  for(let i=0;i<pts.count;i++)crown.attributes.uv.setXY(i,.5+pts.getX(i)/.314,.5-pts.getZ(i)/.314)
  const lid=new T.Mesh(crown.scale(1,1.02,1.11),helmet)
  lid.position.set(0,.838,-.066);lid.receiveShadow=true;car.add(lid)
  const lettering=haloPrint(hoop)
  const ink=new T.MeshStandardMaterial({map:hoopInk(initial),alphaTest:.32,roughness:.38,side:T.DoubleSide})
  const fieldInk=ink.clone()
  fieldInk.map=hoopInk('grid')
  car.add(new T.Mesh(lettering,ink))
  ghostChassis.add(new T.Mesh(lettering,fieldInk))
  const alloy=wheelGroup.face.map
  const quad=wheelCover(alloy)
  // Use the actual environment on the silver panels. The papaya paint,
  // printed markings and carbon are less reflective than the chrome film.
  const chrome={value:0}
  for(const skin of [...skins,...wingPrint].filter(m=>m!==label.material&&m!==inner.material)){
    skin.onBeforeCompile=shader=>{
      shader.uniforms.papayaFinish=chrome
      shader.fragmentShader='uniform float papayaFinish;\n'+shader.fragmentShader.replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        float film=papayaFinish*smoothstep(.22,.63,min(diffuseColor.b,diffuseColor.g));
        metalnessFactor=mix(metalnessFactor,.68,film);
        roughnessFactor=mix(roughnessFactor,.133,film);`)
    }
  }
  const accents=[]
  const orange=new T.MeshPhysicalMaterial({color:0xff7800,metalness:.19,roughness:.24,clearcoat:.88})
  function accent(parent,geometry,material){
    const mesh=new T.Mesh(geometry,material);mesh.position.sub(parent.position)
    mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);accents.push(mesh)
  }
  // Halo brow, wheel fairings and the flicked-up lips on the front wing
  // are attached to the same assemblies as the panels they sit on.
  const brow=new T.TubeGeometry(hoop,38,.0318,10,false)
  brow.setDrawRange(13*60,12*60);accent(car,brow,orange)
  for(const side of [-1,1]){
    const arc=new T.TorusGeometry(.392,.006,6,28,1.16).rotateZ(1.24).rotateY(Math.PI/2).translate(side*.691,.365,-1.54)
    accent(car,arc,orange)
    const blade=new T.RingGeometry(.372,.399,32,1,1.24,1.16).rotateY(Math.PI/2).translate(.682*side,.365,-1.54)
    const fairing=new T.MeshStandardMaterial({color:0x18191c,roughness:.39,side:T.DoubleSide})
    accent(car,blade,fairing)
    const mount=new T.CatmullRomCurve3([[.61,.428,-1.54],[.633,.562,-1.48],[.64,.674,-1.39],[.683,.728,-1.41]].map(([x,y,z])=>new T.Vector3(x*side,y,z)))
    accent(car,new T.TubeGeometry(mount,12,.017,8),carbon)
    const tip=new T.Shape([[-2.66,.147],[-2.59,.259],[-2.44,.298],[-2.13,.341],[-2.19,.26],[-2.53,.211]].map(p=>new T.Vector2(...p)))
    accent(nose,new T.ExtrudeGeometry(tip,{depth:.009,bevelEnabled:false}).rotateY(-Math.PI/2).translate(.977*side+.005,0,0),orange)
    const plate=new T.PlaneGeometry(.315,.122).rotateY(side*Math.PI/2).rotateZ(-side*.366).translate(.596*side,.779,2.074)
    accent(tail,plate,orange)
  }
  const disc=paintedTexture(512,512,g=>{
    g.drawImage(alloy.image,0,0)
    const gradient=g.createRadialGradient(256,256,72,256,256,219)
    gradient.addColorStop(0,'#72001a');gradient.addColorStop(.24,'#db1230');gradient.addColorStop(.94,'#b1081e');gradient.addColorStop(1,'#590e15')
    g.strokeStyle=gradient;g.lineWidth=140;g.beginPath();g.arc(256,256,147,0,Math.PI*2);g.stroke()
    g.strokeStyle='#f3c841';g.lineWidth=5;g.beginPath();g.arc(256,256,76,0,Math.PI*2);g.stroke()
  })
  let active
  function setTeam(id){
    if(active===id||!Object.hasOwn(teams,id))return
    if(active){reskin(ink.map,hoopInk(id));reskin(helmet.map,crownInk(id))}
    if(active)for(const [part,map] of maps)reskin(map,teamMap(id,part))
    active=id
    const f=id==='ferrari',rb=id==='redbull',mc=id==='mclaren'
    chrome.value=mc?1:0
    for(const mesh of accents)mesh.visible=mc
    paint.color.setHex(teams[id].paint);gold.color.setHex(teams[id].trim)
    cameraCap.color.setHex(f?0xdffa38:mc||rb?0x0a0d14:brass)
    wheelGroup.face.map=mc?quad:f?disc:alloy
    wheelGroup.face.metalness=mc?.23:f?.4:.72
    // Reshape the inlet shoulders, sidepod undercut, engine cowling and nose
    // from the neutral surface each time, preserving mounting points and UVs.
    for(const {geo,x,skin,base} of bodyPanels){
      const pos=geo.attributes.position
      for(let i=0;i<base.length;i+=3){
        const u=base[i]-x,y=base[i+1],z=base[i+2]
        let width=1,rise=0
        if(x){
          const waist=clamp((z+.59)*2,0,1)*clamp((1.35-z)*1.6,0,1)
          width+=waist*(f?.085:rb?-.21*clamp((.56-y)*4,0,1):0)
          rise=waist*(f?.024:rb?-.038:0)
          if(mc){
            width+=waist*(.09-.35*clamp((.49-y)*5,0,1))
            rise=waist*(.074-.054*clamp(z+.18,0,1))
          }
        }else if(skin===cover){
          width+=clamp((z-.33)*3,0,1)*(f?.19:rb?-.12:mc?.22:0)
          if(mc)rise=-.045*clamp((z-.45)*1.8,0,1)*clamp((1.95-z)*2,0,1)
        }else if(z<-.75){
          width+=clamp((-z-.75)*1.4,0,1)*(f?-.095:rb?.065:mc?-.15:0)
          if(mc)rise=-.034*clamp(-z-.75,0,1)*clamp((-2.58-z)*-2,0,1)
        }
        pos.setXYZ(i/3,x+u*width,y+rise,z)
      }
      pos.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingSphere()
    }
  }
  setTeam(initial)
  let simplified,model
  // Start off the critical path. A failed or slow GLB never blocks the grid.
  loadFormula().then(template=>{model=template})
  // One shared tapered jet with a blue root, hot core and fading amber tip.
  // The outlet stays attached to the chassis through pitch, roll and steering.
  const jet=new T.CylinderGeometry(.003,.056,1,14,7,true).rotateX(Math.PI/2).translate(0,0,.5)
  const bands=[0x556fff,0xa6caff,0xfff7cf,0xffbd52,0xff7728,0xff4a14,0xd32605,0x160302].map(h=>new T.Color(h))
  const vertices=jet.attributes.position,colors=[]
  for(let i=0;i<vertices.count;i++){
    const z=vertices.getZ(i),color=bands[Math.round(z*7)]
    vertices.setY(i,vertices.getY(i)+.019*z*z)
    colors.push(color.r,color.g,color.b,1-z*z)
  }
  jet.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  const jetMaterial=new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,
    blending:T.AdditiveBlending,depthWrite:false,toneMapped:false})
  function nozzle(parent){
    const plume=new T.Mesh(jet,jetMaterial)
    plume.position.set(0,.518,2.218);plume.visible=false;parent.add(plume)
    return strength=>{
      plume.visible=strength>0
      if(!plume.visible)return
      const size=Math.sqrt(strength)*(.88+.12*Math.sin(strength*36))
      plume.scale.set(size*1.18,size*1.18,.55*size)
      plume.rotation.y=.035*Math.sin(strength*22)
    }
  }
  const fire=nozzle(car)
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
      if(o.name==='slick'&&!solid)o.visible=false
      if(o.material===fieldInk){o.visible=solid;return}
      if(!solid||o.material===paint||o.material===gold||skins.has(o.material))o.material=material
      else if(o.name==='slick')o.material=own.slick
      else if(wingPrint.has(o.material)||o.material===cameraCap)o.material=trim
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
    const flame=solid?nozzle(group):null
    const contact=solid?shadow.clone():null
    const halo=solid?new T.Sprite(tailHalos[2].material.clone()):null
    if(solid){
      halo.position.set(0,.31,2.35);halo.scale.set(.68,.68,1)
      group.add(contact,halo)
    }
    let level=0,medium=null
    const wheelList=wheels.children.slice(),base=.42
    let spin=0
    function animate(dt,speed,steer,braking=false,distance=0,compound,drs=false,signals={},damage=0,lift=0,out=0,discs){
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
      if(solid){
        contact.visible=level<2&&!signals.height
        flame(level<2&&!lift?signals.flame:0)
        const light=level<2?updateLamp(own.glow,signals.lit):0
        halo.visible=light>.04;halo.position.y=.31+lift;halo.material.opacity=light
      }
      spin=(spin-speed*dt/.364)%(Math.PI*2)
      if(!solid)material.emissiveIntensity=base
      if(far.visible||horizon.visible)return
      fore.visible=!(damage&16);aft.visible=!(damage&32)
      crush(sides[0],-1,((damage>>18)&15)/15);crush(sides[1],1,((damage>>22)&15)/15)
      fore.rotation.z=((damage>>10)&15)*.008;aft.rotation.z=-((damage>>14)&15)*.013
      chassis.position.y=wheels.position.y=lift
      rearWing.rotation.x+=((drs?1.43:.32)-rearWing.rotation.x)*(1-Math.exp(-dt*15))
      if(solid){
        if(compound)wheelGroup.appearance(own,compound,discs?discs[0]:braking?470+Math.min(1,Math.abs(speed)/70)*380:22,discs?.[2])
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
      halo?.material.dispose()
      material.dispose()
      for(const mat of copies.values())mat.dispose()
      if(--simplified.users===0){
        simplified.shell.dispose();simplified.dark.dispose();simplified.horizon.dispose();simplified=null
      }
    }
    const pieces=wheelList.slice().sort((a,b)=>a.userData.corner-b.userData.corner).concat(fore,aft)
    return {group,animate,material,dispose,pieces}
  }
  // Only the player's lamps illuminate geometry. Nearby cars use a single
  // soft centre halo so the cost of scene lighting is independent of entries.
  const tailLamp=new T.PointLight(0xff0803,0,2.72,1.7);tailLamp.position.set(0,.35,2.61);car.add(tailLamp)
  const haloCanvas=document.createElement('canvas');haloCanvas.width=haloCanvas.height=128
  const hg=haloCanvas.getContext('2d'),grad=hg.createRadialGradient(64,64,0,64,64,64)
  grad.addColorStop(0,'rgba(255,197,144,1)');grad.addColorStop(.14,'rgba(255,77,36,.91)');grad.addColorStop(.36,'rgba(255,30,18,.44)');grad.addColorStop(.65,'rgba(255,15,14,.11)');grad.addColorStop(1,'rgba(255,0,0,0)')
  hg.fillStyle=grad;hg.fillRect(0,0,128,128)
  const haloTex=new T.CanvasTexture(haloCanvas);haloTex.colorSpace=T.SRGBColorSpace
  const ember=new T.Sprite(new T.SpriteMaterial({map:haloTex,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}))
  ember.position.set(0,.518,2.236);car.add(ember)
  const throat=new T.Mesh(new T.RingGeometry(.025,.063,48),new T.MeshBasicMaterial({toneMapped:false}))
  throat.position.set(0,.518,2.216);car.add(throat)
  const tailHalos=[[-.578,.776,2.286],[.578,.776,2.286],[0,.31,2.357]].map(([x,y,z])=>{
    const sp=new T.Sprite(new T.SpriteMaterial({map:haloTex,color:0xff7359,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false,opacity:0}))
    const target=x?tail:car
    sp.position.set(x,y,z).sub(target.position);sp.visible=false;target.add(sp)
    return sp
  })
  const spill=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:haloTex,transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending,color:0xff3c29}))
  spill.rotation.x=-Math.PI/2;spill.position.set(0,.037,2.7);root.add(spill)
  // A soft contact shadow stays on the ground even when the jacks rise.
  const shadow=new T.Mesh(new T.PlaneGeometry(3.55,6.6),new T.ShaderMaterial({transparent:true,depthWrite:false,
    vertexShader:'varying vec2 tc; void main(){tc=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 tc;
      void main(){vec2 p=abs(tc-.5);
      float wheels=1.-smoothstep(.036,.128,length((p-vec2(.229,.24))*vec2(1.,1.32)));
      float body=1.-smoothstep(.21,.45,max(p.x*1.31,p.y));
      gl_FragColor=vec4(.01,.01,.02,max(wheels*.97,body*.89));}` }))
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.025;root.add(shadow)
  function updateLamp(material,lit){
    material.color.setHex(lit?0xff4129:0x50060a)
    return lit?1:0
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
    shadow.visible=!inside&&!c.air
    car.rotation.set(c.pitch,0,c.bodyRoll)
    const wet=env?.wet||0
    for(const panel of coated){
      const metallic=panel===gold
      panel.roughness=(metallic?.284:.216)-.096*wet
      panel.clearcoatRoughness=(metallic?.142:.103)-.049*wet
      panel.envMapIntensity=(metallic?1.04:1.24)+wet*.22
    }
    const firelight=c.service?0:c.rear.flame,heat=c.service?0:c.rear.glow
    const hot=Math.min(1,heat+firelight)
    hotRim.emissiveIntensity=hot*1.78
    throat.material.color.setRGB(.01+hot*.92,.004+hot*hot*.126,.002+firelight*.12)
    ember.visible=hot>.02
    ember.scale.setScalar(.26+hot*.19+firelight*.2)
    ember.material.opacity=hot*(.74+.08*Math.sin(c.spin*3.1))
    wheelGroup.animate(c,inside)
    fire(inside||c.service?0:c.rear.flame)
    const level=inside?0:updateLamp(glow,c.rear.lit)
    tailLamp.intensity=level*(1+.35*wet)
    spill.visible=level>.02&&!c.lift&&!c.air
    if(spill.visible){
      spill.scale.set(.92+wet*.49,1.13+wet*2.6,1);spill.position.z=2.58+wet*.65
      spill.material.opacity=level*(.16+.44*wet)
    }
    for(const sp of tailHalos){
      const lit=!inside&&level>.04&&(tail.visible||sp===tailHalos[2])
      sp.visible=lit
      if(lit){
        const center=sp===tailHalos[2],size=(center?.61:.36)*(1+wet*.31)
        sp.scale.set(size,size*(center?1:1.39),1);sp.material.opacity=level*(center?1:.83)
      }
    }
    const angle=c.drs?1.43:.32
    wing.rotation.x+= (angle-wing.rotation.x)*(1-Math.exp(-delta*15))
    if(!delta)wing.rotation.x=angle
  }
  const pieces=[...wheelGroup.mesh.children].sort((a,b)=>a.userData.corner-b.userData.corner).concat(nose,tail)
  const {band,tyre,rotor,rearRotor}=wheelGroup.materials
  const spare={band:band.clone(),tyre:tyre.clone(),rotor:rotor.clone()}
  if(slicks)spare.slick=slicks.rubber.clone()
  function spareWheel(source){
    const wheel=source.clone(true)
    wheel.traverse(o=>{
      if(o.name==='tread')o.material=spare.tyre
      if(o.name==='slick')o.material=spare.slick
      if(o.material===band)o.material=spare.band
      if(o.material===rotor||o.material===rearRotor)o.material=spare.rotor
    })
    return wheel
  }
  return {mesh:root,animate,setTeam,makeGhost,pieces,spares:{wheel:spareWheel,fit:t=>wheelGroup.appearance(spare,t)}}
}
