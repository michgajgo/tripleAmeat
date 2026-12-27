// Woods, single trees and hedges at their mapped positions (OpenStreetMap,
// ODbL 1.0). tools/nature.mjs projects them onto each circuit.
import spa from './nature/spa.json' with {type:'json'}
import monaco from './nature/monaco.json' with {type:'json'}
import silverstone from './nature/silverstone.json' with {type:'json'}
import suzuka from './nature/suzuka.json' with {type:'json'}
import yas from './nature/yas.json' with {type:'json'}
import {circuit,length} from './circuit.js'
import {trackside,ease,wrap,nearRoad,WIDEN,inGallery,pitEntry,apronEnd} from './track.js'
import {ground} from './verge.js'
import {treeCards,palm,farPalm} from './foliage.js'
import {occupiedByBuilding} from './buildings/index.js'
import {landmarkLot} from './circuit-architecture.js'
import {ShapeUtils,Vector2,Vector3} from 'three'

const site={spa,monaco,suzuka,yas,silverstone}[circuit]
const cells=new Uint8Array(site.w*site.h)
{
  let i=0
  for(const [,k,n] of site.woods.matchAll(/([o-s])([0-9a-n]+)/g)){
    const end=i+parseInt(n,24)
    cells.fill('opqrs'.indexOf(k),i,end);i=end
  }
}
// 0 open, 1 mixed, 2 broadleaved, 3 needleleaved, 4 scrub
export function woodAt(x,z){
  const i=Math.floor((x-site.x)/site.step),j=Math.floor((z-site.z)/site.step)
  return i<0||j<0||i>=site.w||j>=site.h?0:cells[j*site.w+i]
}

// How wooded each side is, averaged along the lap. Banks stand tall under
// trees and flatten out beside a field, where the view should open up.
const cover=[-1,1].map(a=>{
  const n=Math.ceil(length/6),raw=Array.from({length:n},(_,i)=>{
    let sum=0
    for(const x of [27,34,42,50]){
      const p=trackside(i*6,a*x),k=woodAt(p.x,p.z)
      sum+=k===4?.45:k?1:0
    }
    return sum/4
  })
  return Float32Array.from(raw,(_,i)=>{
    let sum=0
    for(let d=-6;d<=6;d++)sum+=(7-Math.abs(d))*raw[(i+d+n)%n]
    return sum/49
  })
})
export function bankCrest(s,a){
  const list=cover[a<0?0:1],u=wrap(s)/6,i=Math.floor(u)%list.length
  const c=list[i]+(list[(i+1)%list.length]-list[i])*(u-Math.floor(u))
  const raidillon=circuit==='spa'&&a<0?9.5*ease(Math.min(s-690,1370-s)/115):0
  return 2.3+6.2*c+raidillon
}
export function bankAt(s,a,x){
  if(circuit==='monaco')return -1.4
  const inner=25+WIDEN,outer=56+WIDEN
  return x<14+WIDEN?.03:x<inner?.03+1.17*(x-14-WIDEN)/11:1.2+(bankCrest(s,a)-1.2)*Math.min(1,(x-inner)/(outer-inner))
}

const needle=[0,1,2,3,4,5],broad=[6,7]
export function species(kind,roll){
  const list=kind===3||kind===1&&roll<.52?needle:broad
  return list[Math.floor(roll*97)%list.length]
}
const tints=[0xe7fbf8,0xd9ecc4,0xf3f4cf,0xc7dcc0]

// Nearest rows on the bank beside the road. Same planting budget per metre as
// before, but only where the map has woodland.
export function grove(quad,rand,s,side,base,levels=3){
  for(let j=0;j<levels;j++){
    const x=base+j*10+rand()*(j===2?13:8),u=s+rand()*4,p=trackside(u,side*x),roll=rand(),size=rand(),turn=rand()*Math.PI,shade=.72+rand()*.5
    const kind=woodAt(p.x,p.z)
    if(!kind||landmarkLot(p.x,p.z)||nearRoad(p,20)||occupiedByBuilding(p,3))continue
    const type=species(kind,roll),scrub=kind===4
    const h=scrub?1.9+size*3.2:9+size*13+j*4
    const w=h*(scrub?.62+roll*.4:type>=6?.39+roll*.145:.18+roll*.145)
    p.y+=bankAt(u,side,x)-(scrub?.5:.9)
    // The first row facing the road gets the full crown, wherever it starts.
    const q=trackside(u,side*(x-10)),front=j===0||!woodAt(q.x,q.z)
    treeCards(quad,p,h,w,turn,scrub?6+(roll>.5?1:0):type,j===2&&!scrub&&!front?0xb5d4fe:tints[Math.floor(roll*53)%4],shade,scrub?1:front?3:j===1?2:1,scrub)
  }
}

// Mapped single trees, sorted by the two-metre section they stand beside.
const beside=new Map(),distant=[]
for(let i=0;i<site.trees.length;i+=5){
  const [x,z,kind,d,s]=site.trees.slice(i,i+5)
  if(circuit==='yas'?d>78:d>58)distant.push([x,z,kind,s])
  else{
    const list=beside.get(s)||[];list.push([x,z,kind,d]);beside.set(s,list)
  }
}
export function plantBeside(quad,s){
  for(const [x,z,kind] of beside.get(s)||[]){
    const p=new Vector3(x,ground(x,z),z)
    if(landmarkLot(x,z)||occupiedByBuilding(p,1.5)||nearRoad(p,circuit==='monaco'?8.6:15))continue
    const seed=Math.abs(x*7+z*13)
    if(circuit==='yas'){palm(quad,p,seed,1.34);continue}
    if(circuit==='monaco'){
      // Pavement level next to the street. Trees on other terraces belong to
      // the building plinths, which have no planting surface.
      const q=trackside(s),r=trackside(s,1).sub(q)
      const pitSide=(x-q.x)*r.x+(z-q.z)*r.z>0&&(s>=pitEntry||s<apronEnd)
      if(pitSide||inGallery(s)||Math.hypot(q.x-x,q.z-z)>10.6)continue
      p.y=q.y-.14
      if(kind!==2&&kind!==3){palm(quad,p,seed);continue}
    }
    const h=(circuit==='monaco'?6:9)+seed%5,type=species(kind||2,seed%100/100)
    treeCards(quad,p,h,h*(type>=6?.46:.22),seed,type,tints[seed%4],.85+seed%7*.05,3)
  }
}

// One static layer for everything past the banks: woodland up to 340 m away,
// boundary hedges, lawns and the trees along the access roads.
export function farNature(quad){
  if(circuit==='monaco')return
  const noise=(x,z)=>{const v=Math.sin(x*12.9898+z*78.233)*43758.5453;return v-Math.floor(v)}
  const line=[]
  for(let s=0;s<length;s+=12)line.push(trackside(s))
  const away=(x,z)=>{let d=Infinity;for(const p of line)d=Math.min(d,(p.x-x)**2+(p.z-z)**2);return Math.sqrt(d)}
  for(let j=0;j<site.h;j+=2)for(let i=0;i<site.w;i+=2){
    const kind=cells[j*site.w+i]
    if(!kind)continue
    const n=noise(i,j),m=noise(j+7,i+3)
    const x=site.x+(i+2*n)*site.step,z=site.z+(j+2*m)*site.step,d=away(x,z)
    if(d<59||woodAt(x,z)===0)continue
    // Thin out with distance; crowns widen to keep the canopy closed.
    const far=d>230?2:d>135?1:0
    if(far&&(i/2+j/2)%2||far===2&&(i/2)%2)continue
    const p=new Vector3(x,ground(x,z)-1.2,z)
    if(landmarkLot(x,z)||occupiedByBuilding(p,4))continue
    const type=species(kind,n),h=kind===4?3+n*4:14+m*9
    const w=h*(type>=6||kind===4?.52:.27)*(1+.32*far)
    treeCards(quad,p,h,w,n*3,kind===4?6:type,far?0xb9d2ea:0xcfe2dc,.7+.34*m,1,kind===4)
  }
  for(let i=0;i<site.hedges.length;i+=4){
    const [x,z,d]=site.hedges.slice(i,i+3)
    if(d<56)continue
    const p=new Vector3(x,ground(x,z)-.5,z),n=noise(x,z)
    if(!occupiedByBuilding(p,1))treeCards(quad,p,2.6+1.9*n,4.2,n*3,n<.5?6:7,0xc8e2bc,.7+.3*n,1,true)
  }
  for(const [x,z,kind] of distant){
    const p=new Vector3(x,ground(x,z)-(circuit==='yas'?0:.6),z),seed=Math.abs(x*7+z*13)
    if(occupiedByBuilding(p,1))continue
    if(circuit==='yas')farPalm(quad,p,seed)
    else{
      const type=species(kind||2,seed%100/100),h=8+seed%6
      treeCards(quad,p,h,h*(type>=6?.46:.24),seed,type,0xd6e8d6,.9,1)
    }
  }
  for(const lawn of site.lawns){
    const flat=lawn.map(([x,z])=>new Vector2(x,z))
    const top=lawn.map(([x,z])=>new Vector3(x,ground(x,z)+.13,z))
    for(const [a,b,c] of ShapeUtils.triangulateShape(flat,[]))
      quad(top[a],top[b],top[c],top[c],2,0xb8d78a,flat[a].x,flat[a].y,flat[c].x,flat[c].y)
  }
}
