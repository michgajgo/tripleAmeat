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
    for(const [a,b,c] of ShapeUtils.triangulateShape(footprint,[])){
      quad(corners[a],corners[b],corners[c],corners[c],0,city?0xc59479:0x70787e)
    }
    for(let k=0;k<corners.length;k++){
      const a=corners[k],b=corners[(k+1)%corners.length]
      const w=a.distanceTo(b)
      if(w<.01)continue
      const glow=.75+.23*Math.abs(b.x-a.x)/w
      const sill=base+Math.min(h*.25,2.9)
      quad(point(a,base-16),point(b,base-16),point(b,sill),point(a,sill),10,0x888984,0,0,w,16,glow)
      quad(point(a,sill),point(b,sill),b,a,marina&&i%2?8:15,shade,0,0,Math.max(1,Math.round(w/3)),Math.max(1,Math.round((h-2)/3)),glow)
      quad(a,b,point(b,roof+.27),point(a,roof+.27),0,0xe1ded5,0,0,w,1,glow)
    }
  }
}
