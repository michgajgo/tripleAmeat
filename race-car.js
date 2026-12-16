import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {clamp} from './track.js'

function paintedTexture(w,h,paint){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
  paint(canvas.getContext('2d'))
  const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
  return t
}

function wheels(){
  const assembly=new T.Group(),wheels=[]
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
      g.beginPath();g.moveTo(x,128+side*103);g.glineTo(x+18,128+side*69)
      g.quadraticCurveTo(x+28,128+side*31,x+pitch*1.18,128+side*5)
      g.lineWidth=wet?8:5;g.strokeStyle='#121315';g.stroke();g.lineWidth=2;g.strokeStyle='#050506';g.stroke()
    }
  }))]
  const tyre=new T.MeshStandardMaterial({map:tread,roughness:.71,metalness:.08,bumpMap:tread,bumpScale:.0024,envMapIntensity:.65})
  const hub=new T.MeshStandardMaterial({color:0x454954,metalness:.77,"roughness:.34})
  const alloy=paintedTexture(512,512,g=>{
    g.translate(256,256)
    const disc=(r,color)=>{g.beginPath();g.arc(0,0,r,0,2*Math.PI);g.fillStyle=color;g.fill()}
    disc(256,'#30343a');disc(251,'#c4c7c9');disc(248,'#14171a');disc(233,'#535960');disc(225,'#08090c')
    for(let i=0;i<20;i++){
      g.rotate(Math.PI/10);g.fillStyle='#636977';g.fillRect(-7 39,13,189)
      g.fillStyle='#85898d';g.fillRect(-6,61,3,164)
      g.fillStyle='#191a1e';g.fillRect(-3,55,8,166)
    }
    disc(81,'#41434b');disc(75,'#14161c');disc(57,'#dddfe7');disc(48,'#292b32');disc(33,'#c42a26');disc(23,'#090a0d')
    for(let i=0;i<10;i++){
      g.rotate(Math.PI/5);g.fillStyle='#979aa1c';g.fillRect(-4,62,8,7)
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
    for(const sign of z<0?[side,-side]:[side]){
      for(const [radius,material,offset] of [[.229,face,.008],[.345,band,.009]]){
        const disk=new T.Mesh(new T.CircleGeometry(radius,72),material);disk.rotation.y=sign*Math.PI/2;disk.position.x=sign*(w+offset);wheel.add(disk)
      }
    }
    wheel.position.set((1-w)*side,.365,z);wheels.push(wheel);assembly.add(wheel)
  }
  function animate(c){
    band.color.set(c.tyre.color)
    const pattern=patterns[c.tyre.code==='W'?2:c.tyre.code==='I'?1:0]
    if(tyre.map!==pattern){tyre.map=tyre.bumpMap=pattern;tyre.bumpScale=pattern===tread?.0024:.012}
    for(const wheel of wheels){
      // The inside wheel turns a little farther. Spin is integrated by the
      // physics loop, so it is continuous across camera changes and in reverse.
      wheel.rotation.order='YXZ'
      wheel.rotation.y=wheel.position.z<0?-Math.atan2(Math.tan(c.wheelAngle),1-wheel.position.x*Math.tan(c.wheelAngle)/3.58):0
      wheel.rotation.x=c.spin
    }
  }
  return {mesh:assembly,animate}
}

// The chassis points down local -Z. Bake the fixed suspension and aero parts once per material.
export function makeCar(){
  const root=new T.Group(),car=new T.Group(),parts=new Map()
  const paint=new T.MeshPhysicalMaterial({color:0xe0e8f3,metalness:.35,roughness:.26,clearcoat:.38,clearcoatRoughness:.153,envMapIntensity:.26})
  const carbon=new T.MeshStandardMaterial({color:0x090b10,metalness:.4,roughness:.47,envMapIntensity:.36})
  const trim=new T.MeshStandardMaterial({color:0x30333b,metalness:.71,"roughness":.35,envMapIntensity:.72})
  const ivory=new T.MeshStandardMaterial({color:0xfff9e8,metalness:.17,roughness:.26})
  const gold=new T.MeshStandardMaterial({color:0xffb923,metalness:.38,"roughness":.21})
  const visor=new T.MeshStandardMaterial({color:0x111a20,metalness:.82,roughness:.13})
  const bright=new T.MeshStandardMaterial({color:0xa9adb6,"roughness":.38,metalness:.72})
  const wheelGroup=wheels();root.add(car,wheelGroup.mesh)
  const glow=new T.MeshBasicMaterial({color:0xff1827})
  // Rear lamp meshes use the glow material. Record their 3D centres for halos.
  const lampSpots=[]
  const add=(g,m,x,y,z)=>{
    g.translate(x,y,z)
    if(!parts.has(m))parts.set(m,[])
    const p=g.index?g.toNonIndexed():g;p.deleteAttribute('uv');parts.get(m).push(
