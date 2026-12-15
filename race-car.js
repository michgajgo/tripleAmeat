import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

function paintedTexture(w,h,paint){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
  paint(canvas.getContext('2d'))
  const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
  return t
}

function wheels(){
  const assembly=new T.Group(),wheels=[]
  const tread=paintedTexture(512,256,g=>{
    g.fillStyle='#23252a';g.fillRect(0,0,512,256)
    for(let i=0;i<17000;i++){
      g.fillStyle=i%2?'#ffffff0c':'#0000002a';g.fillRect(Math.random()*512,Math.random()*256,Math.random()*9,1)
    }
    for(let i=1;i<256;i+=19){g.fillStyle='#06090f20';g.fillRect(0,i,512,1)}
  })
  const tyre=new T.MeshStandardMaterial({map:tread,roughness:.64,metalness:.12,bumpMap:tread,bumpScale:.0017})
  const hub=new T.MeshStandardMaterial({color:0x454954,metalness:.77,roughness:.34})
  const alloy=paintedTexture(512,512,g=>{
    g.translate(256,256)
    const disc=(r,color)=>{g.beginPath();g.arc(0,0,r,0,2*Math.PI);g.fillStyle=color;g.fill()}
    disc(256,'#30343a');disc(251,'#9b9da2');disc(248,'#14171a');disc(233,'#535960');disc(225,'#08090c')
    for(let i=0;i<20;i++){
      g.rotate(Math.PI/10);g.fillStyle='#363942';g.fillRect(-7,39,13,189)
      g.fillStyle='#85898d';g.fillRect(-6,61,3,164)
      g.fillStyle='#191a1e';g.fillRect(-3,55,8,166)
    }
    disc(81,'#41434b');disc(75,'#14161c');disc(57,'#8d8e94');disc(48,'#292b32');disc(33,'#090a0d')
    for(let i=0;i<10;i++){
      g.rotate(Math.PI/5);g.fillStyle='#979aa1';g.fillRect(-4,62,8,7)
    }
  })
  const face=new T.MeshStandardMaterial({map:alloy,metalness:.62,roughness:.4})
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
  const band=new T.MeshBasicMaterial({map:marking,transparent:true,depthWrite:false})
  for(const side of [-1,1])for(const z of [-1.54,1.58]){
    const wheel=new T.Group(),w=z>0?.211:.161
    const points=[[.215,-w],[.282,-w],[.329,-w+.007],[.353,-w+.024],[.361,-w+.048],[.364,0],[.361,w-.048],[.353,w-.024],[.329,w-.007],[.282,w],[.215,w]]
    const tire=new T.Mesh(new T.LatheGeometry(points.map(p=>new T.Vector2(...p)),76),tyre)
    tire.rotation.z=Math.PI/2;wheel.add(tire)
    const rim=new T.Mesh(new T.CylinderGeometry(.229,.229,2*w+.012,40),hub);rim.rotation.z=Math.PI/2;wheel.add(rim)
    for(const [radius,material,offset] of [[.229,face,.008],[.345,band,.009]]){
      const disk=new T.Mesh(new T.CircleGeometry(radius,72),material);disk.rotation.y=side*Math.PI/2;disk.position.x=side*(w+offset);wheel.add(disk)
    }
    wheel.position.set((1-w)*side,.365,z);wheels.push(wheel);assembly.add(wheel)
  }
  function animate(c,dt){
    band.color.set(c.tyre.color)
    for(const wheel of wheels){
      wheel.rotation.order='YXZ';wheel.rotation.y=wheel.position.z<0?-c.steer*.24:0
      wheel.rotation.x=(wheel.rotation.x-c.speed*dt/.364)%(2*Math.PI)
    }
  }
  return {mesh:assembly,animate}
}

// The chassis points down local -Z. Bake the fixed suspension and aero parts once per material.
export function makeCar(){
  const car=new T.Group(),parts=new Map()
  const paint=new T.MeshPhysicalMaterial({color:0xc70009,metalness:.58,roughness:.16,clearcoat:.54,clearcoatRoughness:.055,envMapIntensity:.38})
  const carbon=new T.MeshStandardMaterial({color:0x101116,metalness:.38,roughness:.41,envMapIntensity:.55})
  const visor=new T.MeshStandardMaterial({color:0x111a20,metalness:.82,roughness:.13})
  const bright=new T.MeshStandardMaterial({color:0xa9adb6,roughness:.38,metalness:.72})
  const wheelGroup=wheels();car.add(wheelGroup.mesh)
  const glow=new T.MeshBasicMaterial({color:0xff1827})
  const add=(g,m,x,y,z)=>{
    g.translate(x,y,z)
    if(!parts.has(m))parts.set(m,[])
    const p=g.index?g.toNonIndexed():g;p.deleteAttribute('uv');parts.get(m).push(p)
  }
  const box=(m,x,y,z,w,h,d,tilt=0)=>add(new T.BoxGeometry(w,h,d).rotateX(tilt),m,x,y,z)
  function tube(m,from,to,r){
    const a=new T.Vector3(...from),b=new T.Vector3(...to),diff=b.clone().sub(a)
    const geo=new T.CylinderGeometry(r,r,diff.length(),10)
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),diff.normalize()))
    add(geo,m,...a.lerp(b,.5).toArray())
  }
  function body(m,x,rings){
    const v=[],idx=[],n=24
    rings.forEach(([z,w,h,y],i)=>{
      for(let j=0;j<n;j++){
        const r=j/n*2*Math.PI
        v.push(x+w*Math.sin(r),y+h*Math.cos(r),z)
        const a=i*n+j,b=i*n+(j+1)%n
        if(i)idx.push(a,b,a-n,b,b-n,a-n)
      }
    })
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.setIndex(idx);geo.computeVertexNormals();add(geo,m,0,0,0)
  }
  box(carbon,0,.115,.39,1.76,.09,2.94)
  body(paint,0,[[-2.72,.05,.04,.2],[-2.59,.12,.095,.24],[-1.47,.22,.155,.44],[-.63,.37,.275,.465],[.22,.39,.24,.48],[.8,.48,.26,.45],[1.83,.19,.19,.31],[2.1,.12,.14,.28]])
  body(paint,0,[[.19,.05,.045,.76],[.28,.176,.265,.832],[.37,.198,.3,.859],[.56,.189,.298,.85],[.84,.15,.30,.758],[1.1,.125,.25,.69],[1.6,.12,.2,.6],[1.98,.01,.03,.5]])
  tube(carbon,[0,1.121,.61],[0,.89,1.85],.014)
  box(paint,0,.897,1.15,.021,.235,1.48,.18)
  box(carbon,0,1.15,.36,.294,.047,.078);box(bright,0,1.173,.36,.115,.027,.052)
  add(new T.SphereGeometry(.185,24,16),carbon,0,.764,-.066)
  add(new T.SphereGeometry(.145,24,16),paint,0,.822,-.078)
  add(new T.SphereGeometry(.15,24,16).scale(1,.46,1),visor,0,.835,-.1)
  tube(carbon,[0,.88,-.59],[0,.57,-.65],.026)
  const sideMark=paintedTexture(1024,256,g=>{
    g.fillStyle='white';g.font='italic 900 176px Arial';g.fillText('TRIPLE A',81,185)
    g.fillRect(60,215,900,7)
  })
  const raceNumber=paintedTexture(512,256,g=>{
    g.fillStyle='#ffffff';g.textAlign='center';g.font='italic 900 222px Arial';g.fillText('07',258,201)
  })
  const decal=(side,map,z,y,w,h,x,tilt)=>{
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
    mesh.rotation.order='YXZ';mesh.rotation.y=side*Math.PI/2;mesh.rotation.x=tilt
    mesh.position.set(x*side,y,z);car.add(mesh)
  }
  for(const side of [-1,1]){
    const x=side*.53
    decal(side,sideMark,-.097,.427,.656,.159,.866,-.06)
    decal(side,raceNumber,.59,.89,.403,.201,.202,-.21)
    decal(side,raceNumber,2.038,.736,.385,.17,.613,0)
    box(carbon,.88*side,.148,.26,.035,.064,1.86)
    tube(bright,[side*.88,.18,-.68],[side*.88,.18,.96],.006)
    tube(carbon,[side*.05,1.115,.63],[side*.053,.865,1.7],.017)
    for(let i=0;i<6;i++)box(carbon,.537*side,.567-i*.009,.32+i*.044,.26,.012,.027,.2)
    body(paint,x,[[-.61,.19,.09,.53],[-.5,.31,.16,.48],[-.19,.33,.19,.43],[.34,.29,.2,.37],[.78,.18,.14,.32],[1.35,.035,.045,.24]])
    tube(carbon,[0,.89,-.58],[side*.31,.86,-.28],.027);tube(carbon,[side*.31,.86,-.28],[side*.32,.69,.25],.03)
    tube(carbon,[x*.6,.59,-.58],[x*1.3,.687,-.62],.015);box(paint,x*1.3,.71,-.61,.19,.074,.094)
    for(const z of [-1.55,1.57]){
      for(const y of [.23,.45])for(const dz of [-.31,.31])tube(carbon,[.15*side,y,z+dz],[.86*side,.34,z],.028)
      tube(bright,[.15*side,.18,z],[.67*side,.45,z],.013)
    }
    box(carbon,.96*side,.205,-2.36,.034,.305,.66,-.12)
    box(carbon,.595*side,.727,2.045,.028,.37,.464,.11)
    box(paint,.596*side,.918,2.093,.036,.073,.36,.09)
    box(glow,.588*side,.765,2.297,.019,.165,.013)
    for(let n=0;n<5;n++)box(carbon,.57*side,.6-n*.024,.01+n*.057,.345,.016,.055,.36)
    for(let n=0;n<3;n++)box(carbon,.69*side,.17,.32+n*.26,.038,.062,.11)
    tube(carbon,[side*.25,.23,1.81],[side*.2,.83,2.11],.038)
  }
  for(let i=0;i<4;i++){
    box(carbon,0,.105+.042*i,-2.6+.117*i,1.92,.037,.177,-.2)
    if(i<2)box(carbon,0,.63+.083*i,1.94+.091*i,1.17,.036,.174,-.35)
  }
  box(carbon,0,.187,2.035,1.14,.115,.315,-.16)
  box(carbon,0,.092,2.139,1.213,.041,.296,-.04)
  for(let n=-3;n<=3;n++)box(carbon,n*.15,.15,2.13,.022,.125,.29)
  box(carbon,0,.308,2.185,.138,.175,.034)
  for(let i=-1;i<=1;i++)for(let j=-2;j<=2;j++)box(glow,i*.032,.307+j*.026,2.209,.026,.019,.014)
  tube(carbon,[0,.51,1.64],[0,.513,2.142],.083)
  const exhaust=new T.Mesh(new T.TorusGeometry(.075,.005,8,36),bright);exhaust.position.set(0,.513,2.147);car.add(exhaust)
  box(bright,0,.86,1.94,.022,.185,.045)
  const wing=new T.Group();wing.position.set(0,.946,2.21)
  const flap=new T.Mesh(new T.BoxGeometry(1.17,.197,.044),carbon);flap.position.y=-.099;wing.add(flap)
  const livery=paintedTexture(1024,160,g=>{
    g.fillStyle='#101116';g.fillRect(0,0,1024,160)
    g.fillStyle='#e61527';g.fillRect(0,0,1024,9)
    g.font='italic 1000 123px Arial';g.fillStyle='#fff';g.textAlign='center';g.scale(1.24,1);g.fillText('TRIPLE A',412,125)
  })
  const label=new T.Mesh(new T.PlaneGeometry(1.171,.198),new T.MeshStandardMaterial({map:livery,roughness:.56}))
  label.position.set(0,-.098,.023);wing.add(label);car.add(wing)
  const carbonWeave=paintedTexture(128,128,g=>{
    g.fillStyle='#19191b';g.fillRect(0,0,128,128);g.fillStyle='#262629'
    for(let i=0;i<32;i++)for(let j=0;j<32;j++)if((i+j)%4<2)g.fillRect(4*i,4*j,3,4)
  })
  carbonWeave.wrapS=carbonWeave.wrapT=T.RepeatWrapping;carbonWeave.repeat.set(6,1.4)
  const weave=new T.MeshStandardMaterial({map:carbonWeave,roughness:.37,metalness:.38})
  const lip=new T.Mesh(new T.BoxGeometry(1.198,.052,.214),weave)
  lip.rotation.x=-.27;lip.position.set(0,.686,2.12);car.add(lip)
  for(const [mat,arr] of parts){car.add(new T.Mesh(mergeGeometries(arr),mat));arr.forEach(g=>g.dispose())}
  const shadow=new T.Mesh(new T.PlaneGeometry(3.35,6.3),new T.ShaderMaterial({transparent:true,depthWrite:false,
    vertexShader:'varying vec2 tc; void main(){tc=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 tc;
      void main(){vec2 p=abs(tc-.5);
      float wheels=1.-smoothstep(.025,.118,length((p-vec2(.24,.247))*vec2(1.,1.4)));
      float body=1.-smoothstep(.20,.43,max(p.x*1.32,p.y));
      gl_FragColor=vec4(.01,.01,.02,max(wheels*.94,body*.88));}` }))
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.046;car.add(shadow)
  function animate(c,delta){
    wheelGroup.animate(c,delta)
    glow.color.setHex(c.braking?0xff363f:0x97000b)
    const angle=c.drs?1.43:.32
    wing.rotation.x+= (angle-wing.rotation.x)*(1-Math.exp(-delta*15))
    if(!delta)wing.rotation.x=angle
  }
  return {mesh:car,animate}
}
