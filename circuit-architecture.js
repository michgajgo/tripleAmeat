import {Vector3} from 'three'
import {at,heading,trackside,nearRoad} from './track.js'
import {circuit} from './circuit.js'

// Landmark lots are rigid tangent frames. A long facade should not bend as it
// passes a corner. All geometry is batched into the existing district buffers.
const lots={spa:[1010,-42,5],monaco:[759,36,0],yas:[5090,65,-3],suzuka:[5420,-56,0],silverstone:[4340,92,-1]}
const centre=at(...lots[circuit])
const radius={spa:29,monaco:31,yas:16,suzuka:48,silverstone:59}[circuit]
export function landmarkLot(x,z){
  return (x-centre.x)**2+(z-centre.z)**2<radius*radius
}
function basis(s,x,y){
  const a=heading(s),c=Math.cos(a),d=Math.sin(a),o=at(s,x,y),sign=Math.sign(x)
  return (u,h,v=0)=>new Vector3(o.x+u*c-v*d*sign,o.y+h,o.z+u*d+v*c*sign)
}
export function precinct(q){
  const p=basis(...lots[circuit]),ivory=0xf0ece0,steel=0xa5b2bc,graphite=0x2d3542
  function face(x,X,y,Y,z,color,id=0){
    q(p(x,y,z),p(X,y,z),p(X,Y,z),p(x,Y,z),id,color,0,0,(X-x)/2,(Y-y)/3)
  }
  function prism(x,X,y,Y,z,Z,col,id=0){
    face(x,X,y,Y,z,col,id);face(x,X,y,Y,Z,col,id)
    for(const edge of [x,X])q(p(edge,y,z),p(edge,y,Z),p(edge,Y,Z),p(edge,Y,z),id,col,0,0,(Z-z)/2,(Y-y)/3,.81)
    for(const h of [y,Y])q(p(x,h,z),p(X,h,z),p(X,h,Z),p(x,h,Z),0,col,0,0,1,1,h===y?.48:1)
  }
  function rib(a,b,w,ink){
    const axis=b.clone().sub(a).normalize(),l=new Vector3(axis.z,0,-axis.x)
    if(l.lengthSq()<.001)l.set(1,0,0)
    l.setLength(w*.5)
    for(const n of [l,l.clone().cross(axis)])q(a.clone().sub(n),a.clone().add(n),b.clone().add(n),b.clone().sub(n),0,ink)
  }
  if(circuit==='spa'){
    // Terraced viewing lodge on the Raidillon hillside, roof comb parallel
    // to the contour, chamfered front eaves and timber balcony spindles.
    prism(-22,22,-16,2,-8,9,0x847466,23)
    prism(-21,21,2,11,-7,8,0xaa8b71,8)
    for(const y of [2,6,10]){
      prism(-22,22,y,y+.38,-11,-6,0x51443d)
      face(-22,22,y+1.26,y+1.38,-10.98,0xc2ab88)
      for(let i=-22;i<=22;i+=.72)face(i,i+.075,y+.38,y+1.3,-11,0x5f4a32)
    }
    for(let i=-20;i<=20;i+=4)prism(i,i+.27,2,11,-10,-9.73,0x705847)
    for(const a of [-1,1]){
      q(p(-24,10.9,a*12),p(24,10.9,a*12),p(24,16),p(-24,16),24,0x3c4550,0,0,48,12)
      q(p(a*21,10,-10),p(a*21,10,10),p(a*21,16),p(a*21,16),20,0x875335)
      for(const z of [-12,12])rib(p(a*24,10.9,z),p(a*24,16),.45,ivory)
    }
    for(let i=0;i<5;i++)prism(-16+i*8,-14+i*8,12,15.6,2,4,0x8b8178,23)
  }else if(circuit==='monaco'){
    // A pair of patinated domes flank the recessed arcade at the square.
    const stone=0xe4c598
    prism(-23,23,-14,16,-6,11,stone,15)
    for(const y of [1,8,15.5])prism(-24,24,y,y+.72,-8,12,ivory)
    for(let i=-3;i<=3;i++){
      const x=i*4
      for(let j=0;j<14;j++){
        const arch=(k,r)=>p(x+r*Math.cos(k*Math.PI/14),4.65+r*Math.sin(k*Math.PI/14),-8.4)
        q(arch(j,1.55),arch(j+1,1.55),arch(j+1,2.05),arch(j,2.05),0,j%2?ivory:stone)
      }
      prism(x-2.2,x-1.8,0,4.72,-8.5,-7.8,ivory)
    }
    for(const side of [-1,1]){
      const x=side*18
      prism(x-4,x+4,0,22,-10,4,0xf1d9ae,15)
      for(const y of [9,17,21.8])prism(x-4.45,x+4.45,y,y+.61,-10.5,4.5,ivory)
      const profile=[[4.7,22],[4.6,23],[3.8,23.6],[3.5,25.4],[2.8,27.6],[1,29],[.73,31],[0,34]]
      const ring=(i,j)=>p(x+profile[j][0]*Math.cos(i*Math.PI/12),profile[j][1],-3+profile[j][0]*Math.sin(i*Math.PI/12))
      for(let i=0;i<24;i++)for(let j=0;j<profile.length-1;j++){
        q(ring(i,j),ring(i+1,j),ring(i+1,j+1),ring(i,j+1),0,j>4?0xb5904c:i%3?0x447166:0x69917c)
        if(i%3===0)rib(ring(i,j),ring(i,j+1),.11,0xbd9556)
      }
    }
    for(let i=-12;i<=12;i+=3)prism(i,i+.33,8.4,15.7,-8,-7,ivory)
    q(p(-11,16,-8),p(11,16,-8),p(0,22,-8),p(0,22,-8),20,ivory)
  }else if(circuit==='yas'){
    // Torsion in the footprint carries through each floor and the atrium ribs.
    const ring=(i,j,lip=0)=>{
      const a=i*Math.PI/16+.041*j,b=j*.06,r=13+lip+1.1*Math.sin(j*.29)
      return p(r*Math.cos(a)*Math.cos(b)-r*.71*Math.sin(a)*Math.sin(b),j*3.25,r*Math.cos(a)*Math.sin(b)+r*.71*Math.sin(a)*Math.cos(b))
    }
    for(let i=0;i<32;i++){
      for(let j=0;j<19;j++){
        q(ring(i,j),ring(i+1,j),ring(i+1,j+1),ring(i,j+1),8,0x91b7ca,i,0,i+1,1)
        q(ring(i,j,.4),ring(i+1,j,.4),ring(i+1,j+.095,.4),ring(i,j+.095,.4),0,ivory)
        if(i%4===0)rib(ring(i,j,.42),ring(i,j+1,.42),.34,steel)
      }
      q(ring(i,19),ring(i+1,19),p(0,62),p(0,62),0,ivory)
    }
    // A distant, red three-lobed roof above the desert horizon.
    const roof=(i,k,h)=>{const a=i*Math.PI/54,r=(125+52*Math.cos(3*a))*k;return new Vector3(525+r*Math.cos(a),h??17+27*(1-k)+k*9*Math.cos(3*a),-1150+r*Math.sin(a))}
    for(let i=0;i<108;i++){
      for(const k of [.25,.5,.75,1])q(roof(i,k),roof(i+1,k),roof(i+1,k-.25),roof(i,k-.25),0,k===.25?0x424957:0xc1222d)
      q(roof(i,1,-2),roof(i+1,1,-2),roof(i+1,1),roof(i,1),8,0x769399,0,0,4,3)
    }
  }else if(circuit==='suzuka'){
    // Twin polychrome rails and a low trussed return around the wheel plaza.
    const rail=(i,l=0,h=0)=>{
      const a=i*Math.PI/66
      return p(Math.cos(a)*(43+l),11+7*Math.cos(3*a)+h,Math.sin(a)*(24+l))
    }
    for(let i=0;i<132;i++){
      for(const side of [-1,1])rib(rail(i,side),rail(i+1,side),.42,0xc52b39)
      rib(rail(i,0,-1.1),rail(i+1,0,-1.1),.48,0x37639c)
      rib(rail(i,i%2?1:-1),rail(i+1,0,-1.1),.21,ivory)
      if(i%4===0)for(const side of [-1,1]){
        const end=rail(i,side*2);end.y=p(0,-7).y
        rib(end,rail(i,0,-1.1),.45,0x5b80aa)
      }
    }
    for(let i=-3;i<=3;i++){
      const x=i*8
      prism(x-3.5,x+3.5,-6,4,-30,-23,ivory,8)
      const corners=[p(x-4,4,-31),p(x+4,4,-31),p(x+4,4,-22),p(x-4,4,-22)]
      corners.forEach((a,j)=>q(a,corners[(j+1)%4],p(x,8,-26),p(x,8,-26),0,(i+j)%2?0xe84f4d:ivory))
    }
  }else{
    // Riveted arched aircraft hangars with recessed sliding doors and roof lights.
    for(const x of [-38,0,38]){
      prism(x-16,x+16,-12,6,-20,20,0x858d91,21)
      const arch=(j,z)=>p(x+16.25*Math.cos(j*Math.PI/24),6+7*Math.sin(j*Math.PI/24),z)
      for(let j=0;j<24;j++){
        q(arch(j,-21),arch(j+1,-21),arch(j+1,21),arch(j,21),21,j%6===3?0x7495b3:steel,0,0,2,42)
        for(const end of [-20,20])q(arch(j,end),arch(j+1,end),p(x,6,end),p(x,6,end),20,0x7f8b90)
        for(let k=-21;k<=21;k+=7)rib(arch(j,k),arch(j+1,k),.23,graphite)
      }
      face(x-12,x+12,0,6,-20.1,graphite,21);face(x-12,x+12,4.3,5.8,-20.22,0x7fa0b8,8)
      face(x-16,x+16,6,6.62,-20.26,0xb82234)
    }
  }
}

// Suspended axial fans: rolled metal rims, open centre, angled impeller blades.
export function tunnelFans(q,s,a){
  const centre=a*1.51
  const tip=(i,r,z=0)=>trackside(s+z,centre+Math.cos(i*Math.PI/8)*r,5.03+Math.sin(i*Math.PI/8)*r)
  for(let i=0;i<16;i++){
    q(tip(i,.49),tip(i+1,.49),tip(i+1,.49,3.8),tip(i,.49,3.8),0,i<8?0x818a90:0x616971)
    q(tip(i,.5),tip(i+1,.5),tip(i+1,.415),tip(i,.415),0,0xb4b6b4)
    q(tip(i,.418,.12),tip(i+1,.418,.12),tip(i,0,.12),tip(i,0,.12),0,0x13191e)
    if(i%2===0)q(tip(i,.096,.03),tip(i+.92,.39,.06),tip(i+1.66,.39,.06),tip(i+.9,.096,.03),0,0x616a70)
  }
  for(const z of [.4,3.4])for(const x of [-.31,.31]){
    const p=(d,y)=>trackside(s+z+d,centre+x,y)
    q(p(0,5.29),p(.1,5.29),p(.1,5.7),p(0,5.7),0,0x838685)
  }
}

export function broadcastTower(q,s,x){
  const p=basis(s,x,0)
  if(nearRoad(p(0,0),13))return
  for(const sign of [-1,1]){
    for(const k of [-1,1]){
      const z=k*1.05,v=(u,h)=>p(u,h,z)
      q(v(sign,-4),v(sign+.14,-4),v(sign+.14,9),v(sign,9),0,0x6c757c)
      for(let y=0;y<8;y+=2)q(v(-sign,y),v(-sign,y+.11),v(sign,y+2.11),v(sign,y+2),0,0xb6bfc3)
    }
    if(sign===1)for(const y of [8,9.1,10.7])q(p(-1.7,y,-1.52),p(1.7,y,-1.52),p(1.7,y,1.52),p(-1.7,y,1.52),0,0x252b33)
    const z=sign*1.45
    q(p(-1.64,8,z),p(1.64,8,z),p(1.64,9.1,z),p(-1.64,9.1,z),13,0xffffff,0,.753,.5,.873)
    q(p(-1.64,9.1,z),p(1.64,9.1,z),p(1.64,10.7,z),p(-1.64,10.7,z),8,0x42556a,0,0,2,1)
    q(p(sign*1.64,8,-1.5),p(sign*1.64,8,1.5),p(sign*1.64,10.7,1.5),p(sign*1.64,10.7,-1.5),21,0x37424b)
  }
}
