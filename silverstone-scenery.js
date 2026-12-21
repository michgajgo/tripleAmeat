// Approximate road stations from the Silverstone OSM extract, in race direction.
// Scenery is batched into the same two-metre sections as the racing surface.
import {Vector3} from 'three'
import {trackside as at,nearRoad,length,barrierX} from './track.js'
import {occupiedByBuilding} from './buildings/index.js'

// The inside spectator banks face the opposite way to the main grandstands.
export function infieldStand(s){
  return s>=218&&s<300||s>=1382&&s<1434||s>=1606&&s<1648||s>=3268&&s<3336
}

const suites=[
  [124,190,-1],[430,508,-1],[776,892,-1],[998,1114,1],
  [1340,1456,-1],[1800,1876,-1],[2010,2088,1],[2520,2600,-1],
  [3000,3078,1],[3430,3510,1],[3820,3910,1],[4056,4150,-1],
  [4344,4456,1],[4550,4620,-1],[4888,4996,-1],[5340,5412,-1],[5688,5780,-1]
]
const cameraTowers=new Map([[392,1],[744,-1],[1234,1],[1516,-1],[1716,1],[2136,1],
  [2630,-1],[2920,1],[3182,-1],[3636,1],[4122,1],[4312,-1],[4654,1],[5254,-1]])
// Smooth embankments. At the lap seam both ends of the same strip must agree.
export function bankHeight(s,a){
  const u=2*Math.PI*s/length
  return 1.56+.72*Math.sin(13*u+.65*a)+.41*Math.sin(27*u-1.37*a)
}
const forest=(s,a)=>a<0?
  s>340&&s<640||s>1080&&s<1680||s>2880&&s<3510||s>3880&&s<4240||s>4290&&s<4610||s>4800&&s<5090:
  s>590&&s<840||s>1320&&s<1710||s>2800&&s<3120||s>3530&&s<3710||s>4240&&s<4660||s>4860&&s<5020

export function silverstoneScenery({quad,strip,wall,across,rand}){
  // Sample the actual bank triangles under a tree. Every trunk starts inside
  // the slope, including on the tighter inside edge of a curved section.
  function tree(s,t,a,x,bush){
    const k=rand(),h0=bankHeight(s,a),h1=bankHeight(t,a)
    const h=(b,c)=>x<36?.24+(b-.24)*(x-25)/11:b+(c-b)*(x-36)/16
    const p=at(s,a*x,h(h0,.05)).lerp(at(t,a*x,h(h1,.05)),k)
    if(nearRoad(p,23)||occupiedByBuilding(p,bush?1.2:4.5))return
    const height=bush?1.8+rand()*2.7:8.6+rand()*8.5
    const w=height*(bush?.78+rand()*.47:.43+rand()*.21)
    const u=(rand()<.53?6:7)/8,angle=rand()*Math.PI
    // Use the crowns of the broadleaf species for the hedgerows.
    const shade=.73+rand()*.35,green=rand()<.51?0xe1efa9:0xc8e2bc
    p.y-=bush?.58:.65
    for(let j=0;j<2;j++){
      const d=angle+j*Math.PI/2,dx=w*Math.cos(d),dz=w*Math.sin(d)
      function leaf(side,y){return new Vector3(p.x+dx*side,p.y+y,p.z+dz*side)}
      quad(leaf(-1,0),leaf(1,0),leaf(1,height),leaf(-1,height),
        5,green,u+.001,bush?.36:0,u+.124,.998,shade*.73,shade)
    }
  }
  // Infield service crossings on Wellington and Hangar Straights.
  function crossing(s){
    const span=28,depth=9,brand=s===1316?5:2
    strip(s,s+depth,-span,span,6.48,6.48,0,0x41464d)
    strip(s,s+depth,-span,span,7.6,7.6,10,0x717578)
    for(const u of [s,s+depth]){
      across(u,-span,span,6.44,7.73,20,0xc0bcab,0,0,56,1.29)
      across(u,-span,span,7.73,9.46,4,0x758089,-28,0,28,1.73)
      for(const y of [7.75,8.54,9.45])across(u,-span,span,y,y+.095,0,0x525e64)
      for(let x=-span;x<span;x+=2)across(u,x,x+.075,7.72,9.48,0,0x737d81)
    }
    across(s-.06,-14.2,14.2,6.56,9.35,13,0xffffff,0,1-(brand+1)/8+.001,1,1-brand/8-.001)
    for(let z=0;z<depth;z+=1.5)across(s+z,-17,17,6.24,6.5,0,0x343c43)
    for(const side of [-1,1]){
      const x=side*16
      wall(s,s+depth,x,-.5,6.5,20,0xabaca6)
      across(s,x,side*span,-.5,6.5,20,0xcbcaba,0,0,12,7)
      across(s+depth,x,side*span,-.5,6.5,20,0xb6b5aa,0,0,12,7)
      for(const z of [s-30,s+depth]){
        const low=z<s?.05:7.6,high=z<s?7.6:.05
        quad(at(z,x),at(z+30,x),at(z+30,x,high),at(z,x,low),20,0x949793,0,0,30,7)
        quad(at(z,x,low),at(z,side*span,low),at(z+30,side*span,high),at(z+30,x,high),2,0x95b264,0,0,12,30)
      }
    }
  }

  // Roof peaks, glazing and flags break up the silhouette of the event
  // pavilions. A row is built in sections so it streams with the track.
  function pavilion(s,a){
    const x=17.9*a,X=24.8*a,m=(x+X)/2
    const y=4.84
    wall(s,s+10,x,.05,2.3,20,0xe1e1de)
    wall(s,s+10,x,2.3,y,8,0x496083,0,0,4,1)
    wall(s,s+10,x-a*.08,1.82,2.33,0,0x152853)
    wall(s,s+10,x-a*.09,1.69,1.82,0,0xd9223d)
    for(const u of [s,s+10])across(u,x,X,0,y,20,0xc2c4c8,0,0,7,5)
    const tip=at(s+5,m,7.68),corners=[at(s,x,y),at(s+10,x,y),at(s+10,X,y),at(s,X,y)]
    for(let i=0;i<4;i++)quad(corners[i],corners[(i+1)%4],tip,tip,0,[0xf5f6f4,0xabb0b9,0xc6c9ce,0xd8dbe0][i])
    for(const u of [s,s+5]){
      wall(u,u+.13,x-a*.12,.12,y,0,0xeeeef0)
      strip(u,u+5,x-a*.25,x,y,y,0,0xfafafa)
    }
    if(s%30===0){
      const d=x+a*1.4
      wall(s,s+.09,d,y,9.6,0,0x495362)
      across(s,d,d+.09,y,9.6,0,0x687477)
      // Triangular banners on short poles, shaded folds facing the straight.
      const tip=at(s+2.4,d+.75,8.84)
      quad(at(s,d,8.1),tip,tip,at(s,d,9.6),0,s%60===0?0xb72336:0x183876)
    }
  }

  function tower(s,a){
    const x=18*a,X=21*a,top=11.3
    for(const b of [x,X]){
      for(const z of [s,s+3]){
        across(z,b-.09,b+.09,0,top,0,0x444b53)
        wall(z,z+.16,b,0,top,0,0x8a9297)
      }
      for(let i=0;i<4;i++){
        const z=i%2?s:s+3,Z=i%2?s+3:s,y=i*2.8
        quad(at(z,b,y),at(Z,b,y+2.8),at(Z,b,y+3),at(z,b,y+.2),0,0x46505c)
        quad(at(s,b,y),at(s,b===x?X:x,y+2.8),at(s,b===x?X:x,y+3),at(s,b,y+.2),0,0x59626c)
      }
      wall(s,s+3,b,top,top+1.12,0,0x213451)
      wall(s,s+3,b,top+1.12,top+2.34,8,0x39495d)
    }
    for(const z of [s,s+3]){
      across(z,x,X,top,top+1.12,0,0x263a54)
      across(z,x,X,top+1.12,top+2.34,8,0x39495d)
      across(z,x-a*.2,X+a*.2,top+2.34,top+2.6,0,0xe3e5e8)
    }
    strip(s-.2,s+3.2,x-a*.2,X+a*.2,top+2.6,top+2.6,0,0xc1c7ca)
  }

  // The pit entrance runs alongside the paddock rather than the lawn.
  // Keep the parked race transporters clear of the wall and the Club apex.
  function paddock(s,t){
    strip(s,t,20.3,26,0,.24,10,0x7a7f82)
    strip(s,t,26,42,.24,.25,10,0x858785)
    wall(s,t,42,-6,.25,10,0x868685)
    if(s%20||s>5240&&s<5340||s>5440||occupiedByBuilding(at(s+8,28),3))return
    const color=[0x2c405b,0xe9ece9,0xa02335][s/20%3]
    for(const x of [26.6,29.2]){
      wall(s,s+13,x,.78,4.35,0,color)
      wall(s,s+13,x-.015,2.9,3.14,0,0x9da8b3)
      wall(s+13.3,s+16,x,.55,3.56,0,color)
      wall(s+14,s+15.96,x-.02,2.16,3.32,8,0x434854)
      for(const u of [1,2.3,11.8,14.7])wall(s+u,s+u+1,x-.03,.22,1.12,0,0x23272a)
    }
    for(const u of [s,s+13])across(u,26.6,29.2,.78,4.35,0,color)
    across(s+16,26.6,29.2,.55,3.56,0,color)
    across(s+16.02,26.7,29.1,2.16,3.27,8,0x394149)
    strip(s,s+13,26.6,29.2,4.35,4.35,0,0xbfc3c6)
    strip(s+13.3,s+16,26.6,29.2,3.56,3.56,0,color)
  }

  return function outfield(s,t,a,stand,pit=false){
    if(pit){paddock(s,t);return}
    if(a===1&&(s===1316||s===4208))crossing(s)
    const clear=!nearRoad(at(s,a*46),25)
    strip(s,t,a*barrierX,a*25,.03,.24,2,0xb3d178)
    if(clear){
      const h=bankHeight(s,a),H=bankHeight(t,a)
      quad(at(s,a*25,.24),at(s,a*36,h),at(t,a*36,H),at(t,a*25,.24),2,0xafc578,25,s,36,t)
      quad(at(s,a*36,h),at(s,a*52,.05),at(t,a*52,.05),at(t,a*36,H),2,0x99b571,36,s,52,t)
      wall(s,t,a*52,-6,.05,2,0x859f53)
      const dense=forest(s,a)
      if(dense||Math.sin(s*.023+a*2.7)>.18){
        if(s%4===0&&rand()<.82)tree(s,t,a,30+rand()*6,true)
        if(s%6===0&&rand()<(dense?.91:.51))tree(s,t,a,36+rand()*7,false)
        if(dense&&s%8===0)tree(s,t,a,44+rand()*6,false)
      }
    }else wall(s,t,a*25,-6,.24,2,0x91ac73)
    if(stand||a>0&&s>=2350&&s<2660||Math.abs(s-1320)<36||Math.abs(s-4212)<36)return
    if(cameraTowers.get(s)===a)tower(s,a)
    if(s%10===0&&suites.some(([l,r,d])=>a===d&&s>=l&&s+10<=r)&&!nearRoad(at(s+5,a*22),18))pavilion(s,a)
  }
}
