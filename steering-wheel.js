import * as T from 'three'
import {assembly,material,surface} from './cockpit-mesh.js'
import {twill} from './finishes.js'
import {buttons} from './steering-layout.js'
import {steeringLights,lamps} from './steering-lights.js'
import {makeOLED} from './steering-oled.js'

// Common tooling for the moulded shell, printed fascia and moving switches.
// Three indexed rotaries and the small two-colour balance selector below.
const dials=[[-.049,-.062,.018,.82],[0,-.064,.022,0],[.049,-.062,.018,-.49]]
const switches=[
  [...buttons.drs,'OV',0xb13228,'drs'],[-.127,.043,'N',0x137744],
  [-.09,.029,'TH',0xedece3],[-.093,-.017,'R',0x91312c],
  [.104,.053,'+',0xeaaa2c],[...buttons.pit,'P',0xb42a21,'pit'],
  [...buttons.tyre,'−',0xeaaa2c,'tyre'],[...buttons.es,'ES',0x4877a0,'es']
]
const screws=[[.074,.066],[.109,-.059],[.029,-.082],[.074,-.05]]

function shellProfile(){
  const side=[[.051,.079],[.082,.076],[.113,.07],[.136,.065],[.148,.052],
    [.151,.036],[.145,.022],[.136,.016],[.12,.013],[.11,.006],[.108,-.01],
    [.114,-.025],[.127,-.036],[.128,-.055],[.119,-.07],[.102,-.08],
    [.084,-.083],[.065,-.09],[.036,-.093],[.021,-.106]]
  const outline=[[0,.08],...side,[0,-.106],...side.slice().reverse().map(([x,y])=>[-x,y])]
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
  const map=surface(1536,1056,g=>{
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
    g.fillStyle=g.createPattern(tile,'repeat');g.fillRect(0,0,1536,1056)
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
    g.fillStyle='#212970';g.fillRect(-15,85,15,17)
    g.fillStyle='#98243c';g.fillRect(0,85,15,17)
    label('−',-11,-93,6);label('+',11,-93,6)
    g.strokeStyle='#535966';g.lineWidth=.52
    for(const sign of [-1,1]){
      g.beginPath();g.moveTo(sign*69,28);g.lineTo(sign*103,28);g.stroke()
      g.beginPath();g.moveTo(sign*69,7);g.lineTo(sign*81,7);g.stroke()
    }
    label('STATUS LEDS',-48,73,4.1,'#c6c6c3')
    label('SLT',-74,-12,4.8);label('SLB',74,-12,4.8)
    label('ROTARY',-89,-35,3.6);label('MODE',89,-35,3.6)
    label('DIFF',-49,-40);label('TORQUE',49,-40)
    label('DRS',-105,66,3.8);label('PIT',125,56,3.7)
    label('BB −',-119,20,3.8);label('BB +',119,20,3.8)
    g.save();g.transform(1,0,-.26,1,0,0)
    label('TRIPLE A',12,-36,6.6,'#d4d6d9')
    g.fillStyle='#c8cdd0'
    for(let i=0;i<3;i++)g.fillRect(-10+i*3.2,33.6,2.3,4.8)
    g.restore()
  })
  return material(0xe0e0e1,.39,.18,{map,normalMap:twill(9,6),normalScale:new T.Vector2(.085,.085),envMapIntensity:.23})
}

export function controls(wheel,m){
  const {add,block,dome,tube,finish}=assembly(wheel)
  const {lining,carbon,rim,rubber,metal,white}=m
  const shape=shellProfile()
  const hub=new T.ExtrudeGeometry(shape,{depth:.029,bevelThickness:.0038,bevelSize:.0036,bevelSegments:2,curveSegments:3})
  const plate=new T.ShapeGeometry(shape,3)
  for(const mesh of [hub,plate]){
    const uv=mesh.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/.32+.5,(uv.getY(i)+.12)/.22)
  }
  add(carbon,hub,0,0,-.015)
  add(fascia(),plate,0,0,.0181)
  block(lining,[0,.013,.019],.139,.093,.01,.005)
  block(rim,[0,.013,.022],.135,.089,.009,.004)
  block(lining,[0,.013,.023],.131,.085,.008,.003)
  const caps={},paddles=[]
  const bronze=material(0xc28c4b,.29,.79,{envMapIntensity:.8})
  function disc(mat,x,y,z,r,d,edges=16){
    add(mat,new T.CylinderGeometry(r,r,d,edges).rotateX(Math.PI/2),x,y,z)
  }
  function ring(mat,x,y,z,r,w){
    add(mat,new T.TorusGeometry(r,w,4,16),x,y,z)
  }
  block(rubber,[-.0545,.065,.02],.0215,.0115,.008,.003)
  block(rubber,[.0175,.065,.02],.075,.0115,.008,.003)
  lamps.forEach(([x,y],i)=>{
    const r=i<10?.00365:.0029
    disc(rubber,x,y,.022,r+.0007,.006,16)
    ring(rim,x,y,.025,r,.00055)
  })
  for(const sign of [-1,1]){
    const path=points=>points.map(([x,y,z])=>[sign*x,y,z])
    tube(lining,path([[.123,.047,0],[.149,.05,0],[.161,.028,0],[.157,.001,0],[.156,-.03,0],[.151,-.057,0],[.115,-.064,0]]),.018,18,12)
    const paddle=new T.Group(),blade=assembly(paddle)
    paddle.name=sign<0?'downPaddle':'upPaddle'
    paddle.position.set(sign*.071,.004,-.042);wheel.add(paddle);paddles.push(paddle)
    blade.block(rim,[sign*.042,0,0],.077,.089,.008,.003,-sign*.15)
    blade.block(metal,[sign*.073,0,.003],.012,.086,.007,.003,-sign*.15)
    blade.finish()
    tube(rim,path([[.08,.052,.02],[.098,.065,.02],[.112,.064,.02],[.122,.058,.02],[.135,.055,.02],[.142,.041,.02]]),.0026,26,8)
    tube(carbon,path([[.067,.073,.022],[.088,.071,.021],[.124,.064,.02],[.14,.055,.019],[.148,.036,.015]]),.0023,20,8)
    tube(rim,path([[.022,-.042,.019],[.06,-.036,.019],[.082,-.039,.019],[.102,-.037,.019]]),.0011)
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
    disc(rim,sign*.089,-.046,.02,.0076,.004)
    ring(metal,sign*.089,-.046,.023,.006,.00048)
    dome(bronze,[sign*.089,-.046,.023],.0056,.0056,.0032)
    block(rubber,[sign*.089,-.046,.02635],.008,.0011,.001,0,sign*.23)
    disc(rubber,sign*.077,-.066,.022,.0061,.006,16)
    disc(sign<0?bronze:white,sign*.077,-.066,.025,.0046,.001)
    ring(rim,sign*.047,-.085,.019,.0049,.00065)
  }
  disc(rim,0,-.094,.021,.0085,.005)
  block(rubber,[0,-.094,.026],.009,.02,.008,.002,-.79)
  block(white,[.004,-.09,.0302],.0015,.005,.001,0,-.79)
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
      g.fillStyle='#'+color.toString(16).padStart(6,'0')
      g.fillRect(i*64,0,64,64)
      g.fillStyle=color===0xedece3||color===0xeaaa2c?'#11151c':'#f7f5eb'
      g.font='bold 29px Arial';g.textAlign='center';g.textBaseline='middle'
      g.fillText(label,32+i*64,34,43)
    })
  })
  // Map print directly onto the key caps. The four fixed keys share one
  // opaque draw, and the moving keys still depress independently.
  const fixed=material(0xffffff,.42,.09,{map:legends})
  switches.forEach(([x,y,,color,action],i)=>{
    disc(rubber,x,y,.021,.0112,.005)
    disc(rim,x,y,.024,.0098,.005)
    ring(metal,x,y,.026,.0078,.00046)
    const key=new T.CylinderGeometry(.0066,.0072,.006,16).rotateX(Math.PI/2)
    const {uv,normal,position}=key.attributes
    for(let j=0;j<uv.count;j++){
      const top=normal.getZ(j)>.99
      // Keep nonzero texture gradients on the moulded rim as well. Its
      // unprinted UV island stays inside this key's colour swatch.
      const u=top?.5+position.getX(j)/.0145:.055+.1*uv.getX(j)
      const v=top?.5+position.getY(j)/.0145:.055+.1*uv.getY(j)
      uv.setXY(j,(i+u)/switches.length,v)
    }
    if(!action)return add(fixed,key,x,y,.028)
    const paint=material(0xffffff,.4,.09,{map:legends,emissive:color,emissiveIntensity:.05})
    const cap=new T.Mesh(key,paint)
    cap.position.set(x,y,.028);cap.name=action+'Button'
    wheel.add(cap);caps[action]=cap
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
