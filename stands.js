// One seat plan for both renderers. Coordinates are measured along the
// stepped decks built in scenery.js, including runoff and the local grade.
import {trackside,heading,WIDEN,length} from './track.js'
import {hasStand} from './scenery.js'
import {silverstone} from './circuit.js'

// UV edges between neighbouring silhouettes, original atlas 1774 x 887.
const cuts=[[8,263,461,701,891,1133,1330,1566,1760],[8,263,459,688,885,1127,1331,1561,1770]]
export function supporters(start,end,emit){
  for(const side of silverstone?[-1,1]:[-1]){
    for(let s=start;s<Math.min(end,length);s+=2){
      if(!hasStand(s,side))continue
      let seed=(s+12347)*(side+12)
      const random=()=>((seed=seed*16807%2147483647)/2147483647)
      for(let row=0;row<11;row++){
        const offset=side*(15.81+WIDEN+row*.85)
        const width=trackside(s,offset).distanceTo(trackside(s+2,offset))
        const count=Math.min(5,Math.max(1,Math.round(width/.555)))
        for(let j=0;j<count;j++){
          const station=s+2*(j+.45+random()*.1)/count
          if(station%24<1.32||random()<.048)continue
          const pose=random()<.43?1:0
          const model=random()<(row<3?.26:.085)
          const tile=Math.floor(random()*8)
          let u=(cuts[pose][tile]+3)/1774,U=(cuts[pose][tile+1]-3)/1774
          if(random()<.5)[u,U]=[U,u]
          const scale=.925+.155*random()
          const y=1.56+row*.62
          const p=trackside(station,offset,y,undefined)
          const turn=(side>0?Math.PI:0)-heading(station)
          const w=Math.min(.685,width/count*1.09)
          const dim=(.86+.28*random())*(1-.023*row)
          emit({station,row,pose,model,p,turn,w,h:scale*1.27,dim,u,U,v:pose?.006:.501,V:pose?.488:.999})
        }
      }
    }
  }
}
