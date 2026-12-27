import {treeCards} from './foliage.js'
import {Vector3} from 'three'
import {at,heading,piscineBridge as crossing} from './track.js'

// Local elevations and footprints are fitted to the game's projected streets.
// Emit into the same section buffers as the road, including the shadow pass.
export function reservedLot(p){
  // The uphill road looks down onto the harbour quay. Lots assigned by
  // that road must not extend into the berths of the parallel waterfront.
  return p.x>180&&p.x<635&&p.z>348&&p.z<795 ||
    p.x>440&&p.z>308&&p.z<420 ||
    p.x>67&&p.x<166&&p.z>276&&p.z<334 ||
    p.x>731&&p.x<815&&p.z>-58&&p.z<13 ||
    p.x>167&&p.x<216&&p.z>591&&p.z<641
}
const limestone=0xd4c2a7,ash=0xb2a18e,white=0xf6f5ee,steel=0x80919c,iron=0x313b42,red=0xc73738
const point=(x,y,z)=>new Vector3(x,y,z)
// Straight bridges use one local frame rather than shearing with the road.
function frame(s){
  const base=at(s),a=heading(s),sn=Math.sin(a),cs=Math.cos(a)
  return (x,y,z)=>point(base.x-sn*x+cs*z,base.y+y,base.z+cs*x+sn*z)
}
function courses(quad,p){
  function slab(x,X,y,Y,z,Z,color,id=0){
    const a=p(x,y,z),b=p(X,y,z),c=p(X,y,Z),d=p(x,y,Z)
    const A=p(x,Y,z),B=p(X,Y,z),C=p(X,Y,Z),D=p(x,Y,Z)
    quad(a,b,B,A,id,color);quad(d,c,C,D,id,color)
    quad(a,d,D,A,id,color,0,0,1,1,.81);quad(b,c,C,B,id,color,0,0,1,1,.81)
    quad(a,b,c,d,0,color,0,0,1,1,.56);quad(A,B,C,D,0,color)
  }
  function post(x,y,Y,z,w,color){slab(x-w,x+w,y,Y,z-w,z+w,color)}
  return {slab,post}
}

// The viaduct closes the view up the escape road, beyond the right turn.
// Each voussoir has its own face and a recessed barrel vault behind it.
function sainteDevote(quad){
  const p=(x,y,z)=>point(115+x,5+y,316+z)
  const {slab,post}=courses(quad,p)
  const arch=(x,y,r,a,z)=>p(x+Math.cos(a)*r,y+Math.sin(a)*r,z)
  for(let bay=-2;bay<=2;bay++){
    const x=bay*15
    slab(x-7.5,x+7.5,16.52,18.5,-6,0,ash,23)
    for(let j=0;j<20;j++){
      const a=j*Math.PI/20,b=(j+1)*Math.PI/20
      const A=arch(x,9,6.18,a,0),B=arch(x,9,6.18,b,0)
      quad(A,B,arch(x,9,6.18,b,-6),arch(x,9,6.18,a,-6),23,0x796960)
      const u=arch(x,9,7.5,a,0),v=arch(x,9,7.5,b,0)
      quad(u,v,point(v.x,21.53,v.z),point(u.x,21.53,u.z),23,ash)
      quad(A,B,v,u,23,limestone)
      const stone=(angle,r)=>arch(x,9,r,angle,.14)
      quad(stone(a+.002,6.18),stone(b-.002,6.18),stone(b-.002,7.39),stone(a+.002,7.39),0,j%3===1?0xe0ccb0:0xc0ae97)
    }
    slab(x-1,x+1,14.84,16.44,.16,.42,limestone,23)
  }
  for(let i=-2.5;i<3;i++){
    const x=i*15
    slab(x-1.32,x+1.32,-3,9,-6,.01,ash,23)
    slab(x-1.77,x+1.77,8.19,8.94,-6.23,.31,limestone,23)
    slab(x-1.72,x+1.72,-2,3.4,-6.23,.33,0x988978,23)
    post(x,18.4,20.1,.04,.42,limestone)
    post(x,18.5,23.7,-4.9,.084,iron)
  }
  for(const [y,h,z,col] of [[17.94,.38,.35,0x71665e],[18.3,.34,.6,limestone],[18.64,1.03,.12,ash],[19.67,.22,.33,limestone]])
    slab(-37.6,37.6,y,y+h,-.44,z,col,23)
  for(const z of [-2,-3.45])slab(-38,38,18.51,18.74,z,z+.15,iron)
  for(const h of [22.8,23.53])quad(p(-38,h,-4.9),p(38,h,-4.9),p(38,h+.046,-4.9),p(-38,h+.046,-4.9),0,iron)
  // Folded rock faces, in shadow behind the openings and lit along the ridge.
  for(let i=-10;i<10;i++){
    const crag=(n,k)=>p(n*4.7+1.2*Math.sin(n*7+k*3),k*8+Math.cos(5*n+k)*2-2,-8-3.6*k+2*Math.cos(n*4.3-k))
    for(let k=0;k<6;k++){
      const a=crag(i,k),b=crag(i+1,k),c=crag(i+1,k+1),d=crag(i,k+1)
      quad(a,b,c,c,25,0x897968,0,0,1,1,k<2?.51:.91)
      quad(a,c,d,d,25,0x81796b,0,0,1,1,k<2?.55:1)
    }
  }
  quad(p(-32,-.2,9),p(35,-.2,7),p(35,-.2,-12),p(-32,-.2,-12),0,0x77787b)
  // Chapel: ochre render, a recessed door, rose window and a tiled belfry.
  const rose=0xe8be93,trim=0xf7e6ca,tiles=0xab5736
  slab(5,15,0,8.1,1,7,rose)
  quad(p(5,8.1,7),p(15,8.1,7),p(10,11.55,7),p(10,11.55,7),0,rose)
  for(const side of [-1,1]){
    const x=10+side*5.4
    quad(p(x,7.95,7.4),p(10,11.62,7.4),p(10,11.62,.7),p(x,7.95,.7),24,tiles,0,0,6.6,6.7)
    quad(p(x,7.95,7.41),p(10,11.62,7.41),p(10,11.21,7.41),p(x,7.54,7.41),0,trim)
    post(10+side*4.55,0,8,7,.23,trim)
  }
  slab(8.45,11.55,0,4,7,7.22,trim);slab(8.86,11.14,0,3.64,7.21,7.28,0x4d3027)
  for(const x of [6.8,13.2]){
    slab(x-.63,x+.63,2.45,5.57,7,7.16,trim)
    slab(x-.43,x+.43,2.66,5.35,7.14,7.19,0x32343b)
    post(x,2.65,5.4,7.22,.044,trim)
  }
  for(const h of [.9,5.16,7.75])slab(4.72,15.28,h,h+.14,7,7.34,trim)
  for(let j=0;j<12;j++){
    const arc=(i,r)=>arch(10,3.6,r,Math.PI*i/12,7.31)
    quad(arc(j,1.52),arc(j+1,1.52),arc(j+1,1.14),arc(j,1.14),0,trim)
    quad(arc(j,1.14),arc(j+1,1.14),p(10,3.6,7.31),p(10,3.6,7.31),0,0x422d24)
  }
  for(let i=0;i<20;i++){
    const window=(r,j,z)=>arch(10,6.53,r,j*Math.PI/10,z)
    quad(window(1.2,i,7.12),window(1.2,i+1,7.12),window(.86,i+1,7.12),window(.86,i,7.12),0,trim)
    quad(window(.89,i,7.11),window(.89,i+1,7.11),p(10,6.53,7.11),p(10,6.53,7.11),0,i%2?0x4d5660:0x24242c)
  }
  slab(14.6,18.2,0,13.4,2,5.6,rose)
  for(const y of [8.9,12.9,13.4])slab(14.29,18.51,y,y+.28,1.69,5.91,trim)
  for(const x of [15.54,16.54])slab(x,x+.72,10.1,12.25,5.6,5.68,0x332c2a)
  const top=p(16.4,17.4,3.8),corners=[p(14.2,13.68,1.6),p(18.6,13.68,1.6),p(18.6,13.68,6),p(14.2,13.68,6)]
  for(let i=0;i<4;i++)quad(corners[i],corners[(i+1)%4],top,top,24,tiles,0,0,4,4)
  post(16.4,17.3,18.76,3.8,.068,iron);slab(15.98,16.82,18.2,18.32,3.73,3.87,iron)
}

function passerelle(quad){
  const p=frame(crossing),{slab,post}=courses(quad,p)
  slab(-12,12,5.72,6.14,-2.33,2.33,steel)
  for(const sign of [-1,1]){
    const z=sign*2.24
    for(const y of [6.08,7.24,9.12])slab(-12,12,y,y+.15,z-.13,z+.13,white)
    for(let i=0;i<12;i++){
      const x=i*2-12,a=i%2?6.16:9.16,b=i%2?9.16:6.16
      // Polished panels behind the diagonal steel tubes.
      quad(p(x,6.21,z*.946),p(x+2,6.21,z*.946),p(x+2,7.26,z*.946),p(x,7.26,z*.946),8,0x97c8dc,0,.18,2,.86)
      const web=(dx,dz,y)=>p(x+dx,y,z+dz)
      for(const k of [-.1,.1])quad(web(-.12,k,a),web(1.88,k,b),web(2.12,k,b),web(.12,k,a),0,white)
      for(const k of [-.12,.12])quad(web(k,-.1,a),web(k+2,-.1,b),web(k+2,.1,b),web(k,.1,a),0,steel)
      if(sign===1){slab(x-.07,x+.07,9.1,9.26,-2.24,2.24,white);slab(x-.09,x+.09,5.61,5.73,-2.24,2.24,iron)}
    }
    // Separate the sponsor fascia from the open truss above it.
    for(const x of [-12,0])quad(p(x,5.58,z*1.073),p(x+12,5.58,z*1.073),p(x+12,6.96,z*1.073),p(x,6.96,z*1.073),13,white,0,.501,1,.624)
    for(const h of [5.5,6.96])slab(-12,12,h,h+.084,z*1.073-.03,z*1.073+.03,red)
    for(const x of [-10,10]){
      post(x,-.6,5.75,z*.78,.33,white);post(x,-.6,1.15,z*.78,.48,steel)
      post(x,4.75,5.66,z*.78,.48,white)
    }
    const X=sign*10
    // One approach stair on each bank. Each tread has a distinct riser.
    for(let i=0;i<32;i++){
      const z=sign*(2.33+.304*i),y=6.14*(1-i/32)
      slab(X-1.24,X+1.24,y-.2,y,z,z+sign*.307,white)
      if(i%4===0)for(const d of [-1.22,1.22])post(X+d,y-.06,y+1.08,z,.042,iron)
    }
    for(const d of [-1.22,1.22])for(const y of [-.35,1.07]){
      const x=X+d
      quad(p(x,6.14+y,sign*2.33),p(x,y,sign*12.06),p(x,y+.11,sign*12.06),p(x,6.25+y,sign*2.33),0,iron)
    }
  }
}

function hairpin(quad){
  // The island is a rigid planter. Offset strips would fold back on the return leg.
  const centre=at(1220,-10),ring=(i,r,y)=>point(centre.x+1.44*r*Math.cos(i*Math.PI/10),y,centre.z+1.82*r*Math.sin(i*Math.PI/10))
  for(let i=0;i<20;i++){
    quad(ring(i,1,14.4),ring(i+1,1,14.4),ring(i+1,1,17.4),ring(i,1,17.4),0,limestone)
    quad(ring(i,1,17.4),ring(i+1,1,17.4),ring(i+1,.85,17.4),ring(i,.85,17.4),0,white)
    quad(ring(i,.85,17.35),ring(i+1,.85,17.35),ring(i,0,17.35),ring(i,0,17.35),0,0x475b32)
    if(i%3===0)treeCards(quad,ring(i,.65,17.33),.66,.44,i,6,0xb7d471,1,1,true)
  }
  treeCards(quad,ring(0,0,17.34),6.2,1.65,1.7,7,0xc0e392,.96,3)
  const p=(s,x,y)=>at(s,x,y+17-at(s).y)
  for(let s=1196;s<1244;s+=2){
    const t=s+2
    const wall=(x,y,Y,c,id=0)=>quad(p(s,x,y),p(t,x,y),p(t,x,Y),p(s,x,Y),id,c,s/2,0,t/2,1)
    const shelf=(x,X,y,c)=>quad(p(s,x,y),p(t,x,y),p(t,X,y),p(s,X,y),0,c)
    wall(10.52,-7,6.2,0xc8ae8c,23)
    for(const y of [6.2,10.1,14,17.9]){
      shelf(8.58,14,y,0x918577);wall(8.58,y,y+.38,white)
      wall(12,y+.38,y+3.9,0xeac7a6,15)
      for(const h of [.62,1.32])wall(8.65,y+h,y+h+.068,iron)
      for(let i=0;i<8;i++){
        const a=s+i*.25
        quad(p(a,8.65,y+.38),p(a+.026,8.65,y+.38),p(a+.026,8.65,y+1.32),p(a,8.65,y+1.32),0,iron)
      }
    }
    shelf(10.62,15,21.8,limestone);wall(10.62,21.8,22.46,white)
    if(s%4===0){
      const f=frame(s),{post}=courses(quad,f),dy=17-at(s).y
      post(9.37,-2,6.2+dy,0,.27,limestone);post(9.37,dy+5.76,dy+6.26,0,.49,white)
      if(s%8===0){
        post(9.54,dy+6.58,dy+7.39,0,.49,0xad6442);post(9.54,dy+7.39,dy+9.8,0,.108,0x846043)
        for(let k=0;k<13;k++){
          const a=k*2.4,r=1.5+.7*Math.cos(k),leaf=(d,h,w)=>f(9.54+d*Math.cos(a)-w*Math.sin(a),dy+h,d*Math.sin(a)+w*Math.cos(a))
          quad(leaf(0,9.7,0),leaf(r*.58,10.6,.23),leaf(r,9.6+.52*Math.sin(k),0),leaf(r*.58,10.5,-.23),0,k%2?0x3b6740:0x769044)
        }
      }
    }
  }
}

// Turbine mouths lie across the road; the duct follows its local tangent.
function fans(s,quad){
  const p=frame(s)
  for(const x of [-1.15,1.15]){
    const circle=(n,r,z)=>p(x+r*Math.cos(n*Math.PI/8),4.94+r*Math.sin(n*Math.PI/8),z)
    for(let i=0;i<16;i++){
      quad(circle(i,.49,0),circle(i+1,.49,0),circle(i+1,.49,3.8),circle(i,.49,3.8),0,steel)
      for(const z of [0,3.8]){
        quad(circle(i,.5,z),circle(i+1,.5,z),circle(i+1,.39,z),circle(i,.39,z),0,white)
        quad(circle(i,.4,z),circle(i+1,.4,z),circle(i+1,0,z),circle(i,0,z),0,0x12181c)
      }
      if(i%2===0)quad(circle(i,.37,-.01),circle(i+1,.37,-.01),circle(i+2,.08,-.01),circle(i+1,.08,-.01),0,iron)
    }
    for(const z of [.26,3.54])quad(p(x-.18,5.27,z),p(x+.18,5.27,z),p(x+.18,5.69,z),p(x-.18,5.69,z),0,iron)
  }
}

export function monacoDetails(s,quad){
  if(s===168)sainteDevote(quad)
  if(s===crossing)passerelle(quad)
  if(s===1220)hairpin(quad)
  if(s>=1512&&s<1880&&s%72===0)fans(s,quad)
}
