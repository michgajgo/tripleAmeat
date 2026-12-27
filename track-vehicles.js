import {Vector3} from 'three'
import {monaco,yas} from './circuit.js'
import {at,heading,nearRoad} from './track.js'
import {occupiedByBuilding} from './buildings/index.js'

// Signed berth stations in metres, positive on the right bank.
const quays=monaco?[
  [-1924,18,29],[-1960,18,31],[-1996,18,25],[-2044,19,22],
  [-2128,17,26],[-2164,17,28],[-2320,18,26],[-2354,19,23],
  [-2412,18,25],[-2450,18,30],[-2480,18,20],[-2648,18,27],
  [-2682,18,25],[-2722,19,28],[-2762,18,27],[-2800,18,25],
  [-1980,45,43],[-2144,49,42],[-2336,50,34],[-2440,49,40],[-2716,51,39]
]:yas?[
  [3674,26,30],[3716,25,33],[3758,25,29],[3798,26,34],[3840,26,31],[3880,26,28],
  [3744,58,43],[3822,55,46],[3900,56,33],[-4458,26,27],[-4496,25,31],[-4538,25,30],
  [-4580,26,32],[-4624,26,29],[-4484,58,38],[-4554,61,43],[-4634,56,42]
]:[]
const white=0xf2f4f3,dark=0x17222e,glass=0x23405a,alloy=0xaebcc8,coal=0x13171c
function frame(s,x,y,scale=1,dir=1){
  const origin=at(s,x),a=heading(s),c=Math.cos(a),d=Math.sin(a),side=Math.sign(x)
  return (u,h,z)=>new Vector3(origin.x+scale*(c*z*dir-d*u*side),
    y+scale*h,origin.z+scale*(d*z*dir+c*u*side))
}

const plan=new Map()
function add(s,item){
  if(!plan.has(s))plan.set(s,[])
  plan.get(s).push(item)
}
for(const [i,[distance,offset,size]] of quays.entries()){
  const s=Math.abs(distance),a=Math.sign(distance),x=a*offset,y=yas?.5:2.48
  const point=frame(s,x,y)
  if([-1,0,1].some(k=>[-1,1].some(j=>{
    const p=point(j*size*.12,0,k*size*.5)
    return nearRoad(p,yas?15:10)||occupiedByBuilding(p,1)
  })))continue
  add(s,{s,x,y,kind:'yacht',a,index:i,size})
}
export const fleet=[...plan.values()].flat()

// The hull and all its fittings share a single mooring phase.
function model(q,p,motion){
  function panel(a,b,c,d,col,id=0){
    q(a,b,c,d,id===8?31:id===16?32:30,col,motion,0,motion,1)
  }
  function wall(x,y,Y,z,Z,col,id=0){
    panel(p(x,y,z),p(x,y,Z),p(x,Y,Z),p(x,Y,z),col,id)
  }
  function front(x,X,y,Y,z,col,id=0){
    panel(p(x,y,z),p(X,y,z),p(X,Y,z),p(x,Y,z),col,id)
  }
  function deck(x,X,h,z,Z,col){
    panel(p(x,h,z),p(x,h,Z),p(X,h,Z),p(X,h,z),col)
  }
  function box(x,X,y,Y,z,Z,col,id=0){
    for(const u of [x,X])wall(u,y,Y,z,Z,col,id)
    for(const v of [z,Z])front(x,X,y,Y,v,col,id)
    deck(x,X,Y,z,Z,col)
  }
  function rail(a,b,w,col){
    const axis=b.clone().sub(a).normalize(),n=new Vector3(axis.z,0,-axis.x)
    if(n.lengthSq()<.0001)n.set(1,0,0)
    n.setLength(w*.5)
    for(const r of [n,n.clone().cross(axis)])panel(a.clone().sub(r),a.clone().add(r),b.clone().add(r),b.clone().sub(r),col)
  }
  return {panel,wall,front,deck,box,rail}
}

function yacht(q,{s,x,y,size,index}){
  const p=frame(s,x,y,size/30,index%2?1:-1)
  const {panel,wall,front,deck,box,rail}=model(q,p,s*.031)
  const hull=index%3===0?0x213851:index%3===1?0xc9d1d9:white,teak=0xb39069
  // A flared bow rises above the chine. Carry the stem, rub strip and
  // guardrails through each station instead of scaling a rectangular hull.
  const lines=[[-14.8,2.28,1.41],[-13.6,3.14,1.82],[-9,3.6,2.12],[1,3.65,2.25],[7,3.36,2.53],[11,2.53,2.92],[13.6,1.21,3.16],[15,.045,3.31]]
  const ring=(i,side,k,dy)=>p(lines[i][1]*side*k,lines[i][2]+dy,lines[i][0])
  for(const a of [-1,1]){
    for(let j=0;j<lines.length-1;j++){
      const v=(i,k,h)=>ring(i,a,k,h)
      const water=(i,depth,k)=>p(lines[i][1]*a*k,depth,lines[i][0]*.968)
      panel(water(j,-.62,.73),water(j+1,-.62,.73),water(j+1,.43,.88),water(j,.43,.88),dark)
      panel(water(j,.43,.88),water(j+1,.43,.88),v(j+1,1,-.18),v(j,1,-.18),hull)
      panel(v(j,1,-.18),v(j+1,1,-.18),v(j+1,1,0),v(j,1,0),white)
      panel(v(j,1,0),v(j+1,1,0),v(j+1,0,0),v(j,0,0),teak)
      rail(v(j,.99,.8),v(j+1,.99,.8),.071,alloy)
      const n=Math.ceil((lines[j+1][0]-lines[j][0])/1.55)
      for(let l=0;l<n;l++)rail(v(j,.99,0).lerp(v(j+1,.99,0),l/n),v(j,.99,.8).lerp(v(j+1,.99,.8),l/n),.051,alloy)
    }
    for(let k=0;k<8;k++)wall(a*(k<2?3.52:3.63),1.36,1.71,-9.7+1.75*k,-8.5+1.75*k,glass,8)
    for(const z of [-8,-3,2,6]){
      const f=p(a*3.67,1.53,z)
      rail(p(a*3.49,2.95,z),f,.046,coal)
      rail(f,p(a*3.8,.61,z),.44,dark)
    }
  }
  front(-2.3,2.3,-.36,1.45,-14.8,hull)
  deck(-2.53,2.53,.79,-15.59,-14.46,teak)
  for(let level=0;level<(size<26?1:2);level++){
    const h=2.18+level*2.27,w=3.12-level*.46,bow=8-level*3.2,aft=-9.2+level*2
    box(-w,w,h,h+.66,aft,bow,white)
    for(const side of [-1,1]){
      const u=w*side
      panel(p(u,h+.66,aft),p(u,h+.66,bow),p(u*.94,h+2.02,bow-2),p(u*.94,h+2.02,aft-.65),glass,8)
      for(let z=aft;z<bow;z+=2.31)rail(p(u,h+.64,z),p(u*.94,h+2.08,z-.82),.119,dark)
      rail(p(u,h+.02,aft-2.84),p(u,h+2.11,aft-1.03),.21,white)
      wall(u*1.008,h+.41,h+.48,aft,bow,0xffc280,16)
    }
    panel(p(-w,h+.65,bow),p(w,h+.65,bow),p(w*.94,h+2.02,bow-2),p(-w*.94,h+2.02,bow-2),glass,8)
    front(-w,w,h+.64,h+2.09,aft,glass,8)
    box(-w-.21,w+.21,h+2.01,h+2.27,aft-3.07,bow-.97,white)
    deck(-w+.05,w-.05,h+2.28,aft-2.97,bow-1.16,teak)
  }
  const top=size<26?4.45:6.72
  for(const a of [-1,1]){
    rail(p(a*2.04,top,-5),p(a*1.78,top+1.82,-3.9),.28,white)
    rail(p(a*2.04,top,1),p(a*1.78,top+1.82,-.17),.16,white)
    const dome=(u,j)=>{
      const b=u*Math.PI/6,e=j*Math.PI/8,r=.61*Math.cos(e)
      return p(1.26*a+r*Math.cos(b),top+2.22+.68*Math.sin(e),-2.59+r*Math.sin(b))
    }
    for(let i=0;i<12;i++)for(let j=-3;j<4;j++)panel(dome(i,j),dome(i+1,j),dome(i+1,j+1),dome(i,j+1),white)
  }
  box(-2.26,2.26,top+1.79,top+2.01,-5,1,white)
  rail(p(0,top+1.97,-1),p(0,top+5.14,-2.44),.17,alloy)
  rail(p(-1.88,top+3.08,-1.53),p(1.88,top+3.08,-1.53),.15,dark)
  for(const side of [-1,1])rail(p(side*1.54,top+3.08,-1.53),p(side*1.54,top+4.64,-1.53),.061,alloy)
  // A pontoon with timber decking and mooring cleats sits on the quay side.
  if(Math.abs(x)<35){
    box(-5.76,-4.14,-.44,.59,-13,13,dark)
    deck(-5.74,-4.16,.62,-13,13,teak)
    for(const z of [-10,10]){
      box(-4.56,-4.27,.62,.89,z-.22,z+.22,alloy)
      rail(p(-4.4,.83,z),p(-3.52,2.39,z*.79),.065,0xdad9cd)
    }
  }
}

export function trackVehicles(s,q){
  const items=plan.get(s)
  if(items)for(const item of items)yacht(q,item)
}
