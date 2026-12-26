import * as T from 'three'
import {assembly,material,surface} from './cockpit-mesh.js'
import {twill} from './finishes.js'
import {buttons} from './steering-layout.js'
import {steeringLights,lamps} from './steering-lights.js'
import {makeOLED} from './steering-oled.js'

// Common tooling for the moulded shell, printed fascia and moving switches.
// The large central encoder sits lower than the two flanking ones.
const dials=[[-.051,-.055,.018,.38],[0,-.064,.022,0],[.051,-.055,.018,-.42]]
const switches=[
  [...buttons.drs,'OV',0xb13228,'drs'],[-.127,.043,'N',0x137744],
  [-.09,.029,'TH',0xedece3],[-.093,-.017,'R',0x91312c],
  [.104,.053,'+',0xeaaa2c],[...buttons.pit,'P',0xb42a21,'pit'],
  [...buttons.tyre,'−',0xeaaa2c,'tyre'],[...buttons.es,'ES',0x4877a0,'es']
]
const screws=[[.078,.067],[.108,-.055],[.031,-.078],[.079,-.04]]

function shellProfile(){
  const side=[[.051,.077],[.09,.073],[.12,.068],[.137,.061],[.147,.05],
    [.152,.034],[.146,.022],[.134,.014],[.122,.011],[.112,.005],[.109,-.008],
    [.115,-.024],[.13,-.036],[.132,-.052],[.124,-.065],[.105,-.074],
    [.077,-.08],[.046,-.085],[.031,-.092],[.02,-.094]]
  const outline=[[0,.078],...side,[0,-.094],...side.slice().reverse().map(([x,y])=>[-x,y])]
  const shape=new T.Shape()
  // Tangent joins carry a narrow highlight continuously around the thumb recess.
  const last=outline.at(-1)
  shape.moveTo(last[0]/2,(last[1]+outline[0][1])/2)
  outline.forEach(([x,y],i)=>{
    const [nx,ny]=outline[(i+1)%outline.length]
    shape.quadraticCurveTo(x,y,(x+nx)/2,(y+ny)/2)
  })
  return shape
}

// Static silk screen in millimetres. Draw the scale and its contact shadows
// in the same local coordinates as the die cut holes, not on a HUD overlay.
function fascia(){
  const map=surface(1536,960,g=>{
    const tile=document.createElement('canvas')
    tile.width=tile.height=32
    const t=tile.getContext('2d')
    t.fillStyle='#10121a';t.fillRect(0,0,32,32)
    for(let y=0;y<4;y++)for(let x=0;x<4;x++){
      const warp=(x+y)%4<2
      for(let i=0;i<8;i++){
        const v=(warp?20:15)+Math.round((warp?14:9)*Math.sin(i*Math.PI/8))+(i%2)*4
        t.fillStyle='rgb('+v+','+(v+1)+','+(v+4)+')'
        if(warp)t.fillRect(x*8+i,y*8,1,8)
        else t.fillRect(x*8,y*8+i,8,1)
      }
    }
    g.fillStyle=g.createPattern(tile,'repeat');g.fillRect(0,0,1536,960)
    g.translate(768,480);g.scale(4.8,4.8)
    g.textAlign='center';g.textBaseline='middle'
    function label(s,x,y,size=4.3,ink='#e4e6e5'){
      g.fillStyle=ink;g.font='bold '+size+'px Arial';g.fillText(s,x,-y)
    }
    function shade(x,y,r){
      const a=g.createRadialGradient(x,-y+1,r*.76,x,-y+1,r*1.45)
      a.addColorStop(0,'#010204');a.addColorStop(.43,'#030508ba');a.addColorStop(1,'#04060a00')
      g.fillStyle=a;g.fillRect(x-1.5*r,1-y-1.5*r,3*r,3*r)
    }
    for(const [x,y] of switches)shade(x*1000,y*1000,10.6)
    for(const [cx,cy,radius] of dials){
      const x=cx*1000,y=cy*1000,r=radius*1000,main=!x
      shade(x,y,r)
      g.save();g.translate(x,-y)
      const labels=main?['C1','C2','C3','C4','L1','L2','L3','L4','R1','R2','R3','R4']:['1','2','3','4','5','6','7','8','9','10','11','12']
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6
        g.fillStyle=(x<0?['#eee8da','#1b4088','#8d2335','#ede5cc']:x>0?
          ['#ffbd30','#e5e3de','#242b3c','#ab1938']:['#d7deda','#32363d','#7e3549','#59ada4'])[Math.floor(i/3)]
        g.beginPath();g.moveTo(0,0);g.arc(0,0,r,a-Math.PI/2-.253,a-Math.PI/2+.253);g.fill()
        g.save();g.rotate(a)
        label(labels[i],0,r-3.35,main?3.85:4.2,['#e5e3de','#eee8da','#ede5cc','#ffbd30','#d7deda','#59ada4'].includes(g.fillStyle)?'#0e1117':'#f1efeb')
        g.restore()
      }
      g.restore()
    }
    g.strokeStyle='#535966';g.lineWidth=.42
    g.beginPath();g.moveTo(-82,21);g.lineTo(82,21);g.stroke()
    label('STATUS LEDS',-42,72,4.1,'#c6c6c3')
    label('SLT',-72,-10,4.8);label('SLB',72,-10,4.8)
    label('ROTARY',-90,-34,3.6);label('MODE',90,-34,3.6)
    label('DIFF',-51,-31);label('TORQUE',51,-31)
    label('DRS',-105,66,3.8);label('PIT',125,56,3.7)
    label('BB −',-119,20,3.8);label('BB +',119,20,3.8)
    g.save();g.transform(1,0,-.26,1,0,0)
    label('TRIPLE A',8,-27,5.6,'#eceef1')
    for(let i=0;i<3;i++){
      g.fillStyle=['#898d97','#bdc3cd','#f4f5f9'][i]
      g.fillRect(-4+i*8,31,6,7)
    }
    g.restore()
  })
  return material(0xf1f1ef,.48,.12,{map,normalMap:twill(6,4),normalScale:new T.Vector2(.2,.2),envMapIntensity:.46})
}

export function controls(wheel,m){
  const {add,block,dome,tube,finish}=assembly(wheel)
  const {lining,carbon,rim,rubber,metal,white}=m
  const shape=shellProfile()
  const hub=new T.ExtrudeGeometry(shape,{depth:.029,bevelThickness:.0038,bevelSize:.0036,bevelSegments:3,curveSegments:3})
  const plate=new T.ShapeGeometry(shape,3)
  for(const mesh of [hub,plate]){
    const uv=mesh.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/.32+.5,uv.getY(i)/.2+.5)
  }
  add(carbon,hub,0,0,-.015)
  add(fascia(),plate,0,0,.0181)
  block(lining,[0,.019,.019],.132,.081,.01,.005)
  block(rim,[0,.019,.022],.127,.0755,.009,.004)
  block(lining,[0,.019,.023],.122,.070,.008,.003)
  const caps={},paddles=[]
  const bronze=material(0xc28c4b,.29,.79,{envMapIntensity:.8})
  function disc(mat,x,y,z,r,d,edges=24){
    add(mat,new T.CylinderGeometry(r,r,d,edges).rotateX(Math.PI/2),x,y,z)
  }
  function ring(mat,x,y,z,r,w){
    add(mat,new T.TorusGeometry(r,w,6,28),x,y,z)
  }
  block(lining,[0,.064,.02],.125,.011,.008,.003)
  lamps.forEach(([x,y],i)=>{
    const r=i<3||i>=11?.0038:.0029
    disc(rubber,x,y,.022,r+.0007,.006,16)
    ring(rim,x,y,.025,r,.00055)
  })
  for(const sign of [-1,1]){
    const path=points=>points.map(([x,y,z])=>[sign*x,y,z])
    tube(lining,path([[.123,.047,0],[.149,.05,0],[.161,.028,0],[.157,.001,0],[.156,-.03,0],[.151,-.057,0],[.115,-.064,0]]),.018,22,16)
    const paddle=new T.Group(),blade=assembly(paddle)
    paddle.name=sign<0?'downPaddle':'upPaddle'
    paddle.position.set(sign*.071,.004,-.042);wheel.add(paddle);paddles.push(paddle)
    blade.block(rim,[sign*.042,0,0],.077,.089,.008,.003,-sign*.15)
    blade.block(metal,[sign*.073,0,.003],.012,.086,.007,.003,-sign*.15)
    blade.finish()
    tube(rim,path([[.081,.052,.02],[.091,.062,.02],[.11,.066,.02],[.132,.058,.02],[.14,.046,.02]]),.002,20,8)
    for(const [x,y] of screws){
      disc(metal,sign*x,y,.019,.0028,.003,18)
      disc(lining,sign*x,y,.0206,.00162,.0005,6)
    }
    // Recessed serrated thumbwheels and brass selector shafts.
    block(rubber,[sign*.091,.006,.02],.022,.013,.005,.002)
    for(let i=0;i<9;i++){
      const x=.083+i*.002
      block(i===4?metal:rim,[sign*x,.006,.023],.0012,.010,.003)
    }
    disc(rim,sign*.089,-.044,.02,.0076,.004)
    ring(metal,sign*.089,-.044,.023,.006,.00048)
    dome(bronze,[sign*.089,-.044,.023],.0056,.0056,.0032)
    disc(rubber,sign*.079,-.061,.022,.0052,.006,16)
    disc(white,sign*.079,-.061,.025,.0041,.001)
  }
  for(const [x,y,r,tilt] of dials){
    // The outer numbered collar remains flush with the fascia.
    ring(rim,x,y,.019,r+.0008,.0012)
    disc(rubber,x,y,.02,r-.006,.003)
    disc(rim,x,y,.024,r-.008,.007)
    for(let i=0;i<20;i++){
      const a=i*Math.PI/10
      block(lining,[x+(r-.008)*Math.sin(a),y+(r-.008)*Math.cos(a),.026],.0018,.002,.006,0,-a)
    }
    if(!x){
      ring(bronze,x,y,.028,.01,.00085)
      dome(bronze,[0,y,.028],.009,.009,.003)
      disc(lining,0,y,.031,.003,.0012,6)
      block(white,[0,y+.012,.029],.002,.005,.002)
    }else{
      block(rubber,[x,y,.033],.011,.027,.014,.003,tilt)
      block(white,[x-Math.sin(tilt)*.009,y+Math.cos(tilt)*.009,.0401],.0018,.007,.001,0,tilt)
    }
  }
  const legends=surface(512,64,g=>{
    switches.forEach(([, ,label,color],i)=>{
      g.fillStyle=color===0xedece3||color===0xeaaa2c?'#11151c':'#f7f5eb'
      g.font='bold 34px Arial';g.textAlign='center';g.textBaseline='middle'
      g.fillText(label,32+i*64,34,56)
    })
  })
  const ink=new T.MeshBasicMaterial({map:legends,toneMapped:false,transparent:true,depthWrite:false})
  switches.forEach(([x,y,label,color,action],i)=>{
    const paint=material(color,.4,.09,{emissive:color,emissiveIntensity:.05})
    disc(rubber,x,y,.021,.0112,.005)
    disc(rim,x,y,.024,.0098,.005)
    ring(metal,x,y,.026,.0078,.00046)
    const cap=new T.Mesh(new T.CylinderGeometry(.0066,.0072,.006,28).rotateX(Math.PI/2),paint)
    cap.position.set(x,y,.028);cap.name=(action||label)+'Button'
    const face=new T.PlaneGeometry(.012,.012)
    const uv=face.attributes.uv
    for(let j=0;j<uv.count;j++)uv.setX(j,(i+uv.getX(j))/switches.length)
    const print=new T.Mesh(face,ink)
    print.position.z=.0031;cap.add(print);wheel.add(cap)
    if(action)caps[action]=cap
  })
  finish()
  const lcd=makeOLED(wheel),lights=steeringLights(wheel)
  return (car,gear,motion,clock,reduced)=>{
    lcd(car,gear,clock);lights(car,reduced)
    for(const key in caps){
      const cap=caps[key],pressed=motion[key]
      cap.position.z=.028-.0032*pressed
      const active=(key==='drs'&&car.drs)||(key==='pit'&&car.limiter)||(key==='es'&&car.boost)
      cap.material.emissiveIntensity=pressed*.6+(active?.74:.05)
    }
    paddles[0].rotation.y=.125*motion.down;paddles[1].rotation.y=-.125*motion.up
  }
}
