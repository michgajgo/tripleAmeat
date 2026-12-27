import {pitOuter,pitWallEnd,apronEnd,trackside,WIDEN,nearRoad} from './track.js'
import {treeCards} from './foliage.js'
import {occupiedByBuilding} from './buildings/index.js'
import {woodAt,treeHeight,species,bankCrest} from './nature.js'

// At La Source the two arms of the pit apron face each other. Extruding a
// bank from each edge makes two intersecting slopes with open ends. Stitch
// opposite pairs of actual pavement vertices, with a single rounded crown.
const divisions=10
export function bankSection(s){
  const t=apronEnd+pitWallEnd-s
  const a=trackside(s,pitOuter(s)),b=trackside(t,pitOuter(t))
  const width=Math.hypot(a.x-b.x,a.z-b.z)
  const crest=Math.min(4.6,width*.085)*Math.min(1,Math.max(0,width-2)/22)
  return Array.from({length:divisions+1},(_,i)=>{
    if(i===0)return a
    if(i===divisions)return b
    const u=i/divisions,v=a.clone().lerp(b,u)
    v.y+=crest*Math.sin(Math.PI*u)**1.55
    return v
  })
}
export function laSource(quad){
  const start=bankSection(pitWallEnd)
  let left=start
  for(let s=pitWallEnd+2;s<(pitWallEnd+apronEnd)/2;s+=2){
    const right=bankSection(s)
    for(let j=0;j<divisions;j++){
      quad(left[j],right[j],right[j+1],left[j+1],2,0xa5c27b,s-2,j*5,s,(j+1)*5)
    }
    if(s<198&&s%4===0){
      for(const i of [3,5,7]){
        const seed=s*97+i*41
        if(seed%5===0)continue
        const p=right[i].clone().lerp(right[i+1],.38+.33*Math.cos(seed))
        const kind=woodAt(p.x,p.z)
        if(!kind||nearRoad(p,18)||occupiedByBuilding(p,3))continue
        const height=treeHeight(p,kind,seed%100/100),type=species(kind,seed%100/100)
        p.y-=.84
        treeCards(quad,p,height,height*(type>=6?.41:.235),seed,type,0xc2debd,.88+.13*Math.sin(seed))
      }
    }
    left=right
  }
  // Join the last transverse row to the outer verge after the merge. Each
  // station, including the far ridge, shares the matching boundary points.
  const far=trackside(apronEnd,56+WIDEN,bankCrest(apronEnd,1))
  for(let j=0;j<divisions-1;j++)quad(start[j],start[j+1],far,far,2,0x99b974,0,j*5,22,(j+1)*5)
  const shoulder=trackside(apronEnd,14+WIDEN,.03),inner=trackside(apronEnd,25+WIDEN,1.2)
  const last=start[divisions-1]
  quad(last,start[divisions],shoulder,inner,2,0x9abb75,0,0,6,14)
  quad(last,inner,far,far,2,0x9abb75,0,14,6,40)
}
