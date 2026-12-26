// Derived from OpenStreetMap building footprints (ODbL 1.0).
// The street-level mesh is independent of the two-metre road strips.
import spa from './spa.json' with {type:'json'}
import monaco from './monaco.json' with {type:'json'}
import silverstone from './silverstone.json' with {type:'json'}
import suzuka from './suzuka.json' with {type:'json'}
import yas from './yas.json' with {type:'json'}
import {circuit} from '../circuit.js'
import {ShapeUtils,Vector2,Vector3} from 'three'

const sites={spa,monaco,suzuka,yas,silverstone}[circuit]
const boxes=sites.map(([,,poly])=>{
  const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1])
  return [Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)]
})

export function occupiedByBuilding(p,margin){
  for(const b of boxes)if(p.x>b[0]-margin&&p.x<b[2]+margin&&p.z>b[1]-margin&&p.z<b[3]+margin)return true
  return false
}

export function makeDistrict(quad){
  const city=circuit==='monaco',marina=circuit==='yas'
  const palette=city?[0xe7b598,0xf4e6ca,0xe2d5bd,0xf3dccf,0xd4957c]:[0xdbdbd5,0xbfc2c3,0xf1f1ef,0x95a2a6,0xb6b5ae]
  for(const [i,[base,h,poly]] of sites.entries()){
    const roof=base+h,shade=palette[i%palette.length]
    const footprint=poly.map(([x,z])=>new Vector2(x,z))
    const corners=poly.map(([x,z])=>new Vector3(x,roof,z))
    const point=(p,y)=>new Vector3(p.x,y,p.z)
    const count=corners.length,winding=Math.sign(ShapeUtils.area(footprint))||1
    let convex=true,cx=0,cz=0,span=0
    for(let k=0;k<count;k++){
      const a=footprint[k],b=footprint[(k+1)%count],c=footprint[(k+2)%count]
      if(((b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x))*winding<-.01)convex=false
      cx+=a.x/count;cz+=a.y/count
    }
    for(const p of footprint)span=Math.max(span,Math.hypot(p.x-cx,p.y-cz))
    // Low hipped tile roofs over the old town, flat decks everywhere else.
    const chalet=circuit==='spa'&&convex&&span<32&&h<17
    const hipped=chalet||city&&convex&&span<17&&h<26
    if(hipped){
      const peak=new Vector3(cx,roof+Math.min(3.4,span*.27),cz)
      for(let k=0;k<count;k++){
        const a=corners[k],b=corners[(k+1)%count],w=a.distanceTo(b)
        quad(a,b,peak,peak,24,chalet?0x495461:[0xb9663f,0xa85a3c,0xc4774b][i%3],0,0,w,span)
      }
    }else{
      for(const [a,b,c] of ShapeUtils.triangulateShape(footprint,[])){
        quad(corners[a],corners[b],corners[c],corners[c],20,city?0xb39a84:0x7d8388)
      }
      if(convex&&span>7){
        // Lift overrun and a row of air handling units behind the parapet.
        const box=(x,z,w,d,y,id,color)=>{
          const v=(a,b,c)=>new Vector3(cx+x+a*w,roof+b*y,cz+z+c*d)
          const ring=[[-1,-1],[1,-1],[1,1],[-1,1]]
          ring.forEach(([m,n],k)=>{
            const [M,N]=ring[(k+1)%4]
            quad(v(m,0,n),v(M,0,N),v(M,1,N),v(m,1,n),id,color,0,0,k%2?2*d:2*w,1)
          })
          quad(v(-1,1,-1),v(1,1,-1),v(1,1,1),v(-1,1,1),0,0xa9aeb2)
        }
        const r=span*.16
        box(-r,-r*.4,1.9,1.5,2.5,20,0xc6c2b8)
        for(let k=0;k<3;k++)box(r+k*1.7-1.7,r*.7,.62,.85,1.15,21,0x9aa3aa)
      }
    }
    for(let k=0;k<count;k++){
      const a=corners[k],b=corners[(k+1)%count]
      const w=a.distanceTo(b)
      if(w<.01)continue
      const glow=.75+.23*Math.abs(b.x-a.x)/w
      const sill=base+Math.min(h*.25,2.9),glass=marina&&i%2
      quad(point(a,base-16),point(b,base-16),point(b,sill),point(a,sill),23,city?0xc9b89d:0xa8a69f,0,0,w,16,glow)
      const floors=Math.max(1,Math.round((h-2)/3))
      quad(point(a,sill),point(b,sill),b,a,glass?8:15,shade,0,0,Math.max(1,Math.round(w/3))*(glass?2:1),floors,glow)
      quad(a,b,point(b,roof+(hipped?.05:.62)),point(a,roof+(hipped?.05:.62)),20,0xe1ded5,0,0,w,1,glow)
      // Projecting cornice and string course throw a real edge at the skyline.
      const nx=(b.z-a.z)/w*winding,nz=-(b.x-a.x)/w*winding
      for(const [y,out,deep] of [[roof,.42,.34],[sill,.16,.2]]){
        const A=new Vector3(a.x+nx*out,y,a.z+nz*out),B=new Vector3(b.x+nx*out,y,b.z+nz*out)
        const low=v=>new Vector3(v.x,y-deep,v.z)
        quad(low(A),low(B),B,A,0,0xe9e4d8,0,0,1,1,glow)
        quad(A,B,point(b,y),point(a,y),0,0xf0ece2)
        quad(point(a,y-deep),point(b,y-deep),low(B),low(A),0,0x8f8a80)
      }
      // Keep trim on the surveyed facade plane, including concave lots.
      // Long edges only. All details share the district's existing batch.
      if(w<8||h<4.2)continue
      const at=(u,y,d)=>new Vector3(a.x+(b.x-a.x)*u/w+nx*d,y,a.z+(b.z-a.z)*u/w+nz*d)
      function band(y,Y,d,D,tint,l=.48,r=w-.48){
        quad(at(l,y,d),at(r,y,d),at(r,Y,D),at(l,Y,D),0,tint,0,0,1,1,glow)
      }
      if(city){
        if(i%3===0||floors<2)continue
        // Projecting balconies and retractable sunblinds, aligned to window bays.
        const dy=(roof-sill)/floors
        for(let j=1;j<floors;j+=Math.max(1,Math.ceil(floors/5))){
          const y=sill+j*dy
          band(y,y,.01,.92,0xb1a391)
          band(y-.19,y,.92,.92,0xf0e4ce)
          band(y,y+.73,.90,.90,0x87999d)
          band(y+.73,y+.82,.92,.92,0xf6e8cc)
          if((j+i+k)%3===0)band(y+dy-.12,y+dy-.54,.03,.88,[0xb95945,0xe1c490,0x387e79][i%3])
        }
      }else if(marina){
        // Solar shades in front of the glazing, with white blade ends.
        for(let j=1;j<=Math.min(floors,5);j++){
          const y=sill+(roof-sill)*j/Math.min(floors,5)-.43
          band(y,y-.15,.05,1.05,0x929fac)
          band(y-.15,y-.04,1.05,1.05,0xf2f1ed)
        }
        for(const d of [.5,w-.5])quad(at(d,sill,.02),at(d,sill,.98),at(d,roof,.98),at(d,roof,.02),0,0xe0e7eb)
      }else if(circuit==='spa'){
        band(roof-.3,roof-.64,.04,.86,0x404751)
        band(sill,sill+.23,.2,.2,0x74523d)
        const n=Math.min(10,Math.ceil(w/4))
        for(let j=0;j<=n;j++){
          const l=.55+(w-1.1)*j/n
          band(sill,roof-.25,.06,.06,0x684a39,l-.09,l+.09)
        }
      }else if(circuit==='suzuka'){
        band(sill+.48,sill+.28,.03,.97,0xe3e6e5)
        band(sill+.11,sill+.28,.97,.97,i%2?0xb72f36:0x1d566e)
        band(roof-.85,roof-.63,.035,.035,0x414e5c)
      }else{
        // Sloped service canopies and ribbed steel framing at Silverstone.
        band(roof-.46,roof-.18,.06,1.1,0x72808e)
        band(roof-.36,roof-.18,1.1,1.1,0xc4c8ca)
        const n=Math.min(9,Math.ceil(w/7))
        for(let j=0;j<=n;j++){
          const l=.45+(w-.9)*j/n
          band(sill,roof-.45,.19,.19,0x495361,l-.12,l+.12)
        }
      }
    }
  }
}
