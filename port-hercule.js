import decks from './club-decks.json' with {type:'json'}
import {Vector3} from 'three'
import {at} from './track.js'
import {treeCards,palm} from './foliage.js'

// Cross sections between Quai des États-Unis and the much higher street
// to its north. Pair stations manually so the bank does not turn into the
// escape lane of the chicane. Offsets are metres from the lower centreline.
const sections=[
  [1906,638,14],[1950,603,13],[2000,556,15],[2036,525,16],
  [2050,512,19],[2110,473,22],[2128,449,15],[2150,422,13],
  [2180,392,12],[2210,363,12],[2240,332,12],[2270,301,12],
  [2300,271,11],[2320,251,11],[2336,230,11]
]
const sand=0xd0bda4,cap=0xece3ce,bronze=0x525043
const flicker=i=>.5+.5*Math.sin(i*68.13)
function pair([s,t,x]){
  const front=at(s,x,-.14),back=at(t,10.38,-.14)
  return {front,back,curb:at(s,10.4,-.12)}
}
// Keep the two-level promenade visible from both directions even when
// the road mesh on the far side of the hill has left the streaming range.
export function harbourBank(q){
  for(let k=1;k<sections.length;k++){
    const a=pair(sections[k-1]),b=pair(sections[k])
    const bays=Math.max(2,Math.round(a.front.distanceTo(b.front)/7.7))
    const pos=(u,t,h)=>{
      const l=a.front.clone().lerp(b.front,u/bays),r=a.back.clone().lerp(b.back,u/bays)
      const p=l.clone().lerp(r,t)
      p.y=l.y+(r.y-l.y)*h
      return p
    }
    q(a.curb,b.curb,b.front,a.front,10,0xbbafa1)
    const floor=(i,t,T,h,H,color,id=23)=>{
      q(pos(i,t,h),pos(i+1,t,h),pos(i+1,T,H),pos(i,T,H),id,color,0,0,3,2,.74,1)
    }
    for(let i=0;i<bays;i++){
      const seed=i+21*k,run=flicker(seed)
      const p=(u,t,h,dy=0)=>{const v=pos(i+u,t,h);v.y+=dy;return v}
      const band=(t,h,y,Y,tint,u=0,v=1)=>q(p(u,t,h,y),p(v,t,h,y),p(v,t,h,Y),p(u,t,h,Y),0,tint)
      floor(i,0,0,-.45,.285,0x998c7c)
      floor(i,0,.28,.285,.285,0x71724b,2)
      // Irregular limestone outcrops and deep planting beds below the climb.
      const rock=(j,top)=>pos(j,top?.56+.14*flicker(j+3*k):.24,top?.68+.11*flicker(j+3*k):.285)
      q(rock(i,0),rock(i+1,0),rock(i+1,1),rock(i,1),20,run>.45?0x998e7d:0xac9f8c)
      q(rock(i,1),rock(i+1,1),p(1,.76,.75),p(0,.76,.75),2,0x768449)
      floor(i,.76,.76,.75,1,sand)
      floor(i,.76,1,1,1,0xa99985,10)
      for(const [t,h] of [[-.008,.285],[.747,1]]){
        band(t,h,-.44,-.28,bronze)
        band(t,h,-.28,.06,cap)
        for(const y of [.42,.97])band(t,h,y,y+.07,bronze)
        for(let j=0;j<5;j++)band(t,h,.04,1.04,bronze,j/5,j/5+.01)
      }
      // Arched bays facing the harbour. Differentiate the recessed openings
      // from the stone spandrels and the pale radial wedges around each arch.
      const high=Math.min(p(0,0,.285).y-p(0,0,0).y,p(1,0,.285).y-p(1,0,0).y)
      if(high>4.35&&k>=6){
        const spring=high-2.64
        const arc=(j,d,r)=>p(.5+.34*r*Math.cos(j*Math.PI/10),d,0,spring+1.75*r*Math.sin(j*Math.PI/10))
        const dark=seed%3?0x2d3940:0x6e6658
        band(-.01,0,0,spring,dark,.16,.84)
        for(let j=0;j<10;j++){
          q(arc(j,-.01,1),arc(j+1,-.01,1),p(.5,-.01,0,spring),p(.5,-.01,0,spring),0,dark)
          q(arc(j,-.01,1),arc(j+1,-.01,1),arc(j+1,-.035,1),arc(j,-.035,1),0,0x645346)
          q(arc(j,-.035,1),arc(j+1,-.035,1),arc(j+1,-.035,1.17),arc(j,-.035,1.17),0,j%3?cap:sand)
        }
        for(const u of [.10,.84]){
          band(-.035,0,0,spring,sand,u,u+.06)
          band(-.042,0,spring-.16,spring+.06,cap,u-.015,u+.075)
        }
        for(let j=1;j<6;j++)band(-.014,0,0,spring,bronze,.16+.112*j,.17+.112*j)
      }
      for(const [t,h] of [[.15,.285],[.68,.75]]){
        const plant=p(.23+.51*run,t,h,-.13)
        const height=2.2+run*1.7
        treeCards(q,plant,height,3+flicker(seed*3),seed,seed%2?6:7,0xa8c180,.93,2,true)
        if(t<.5&&seed%3===1)palm(q,plant,seed,1,7.4+3*run)
        else if(seed%3!==0)treeCards(q,plant,6.4+4*run,2.4+run*1.7,seed,6,0xb5c993,.94,2)
      }
    }
  }
}

// A planted island with a rounded stone kerb inside the Fairmont switchback.
// Its absolute frame avoids self-intersections from tightly offset curves.
export function fairmontGarden(q){
  const height=at(1222).y-.26
  const p=(j,r,y)=>{
    const a=j*Math.PI/18
    return new Vector3(772.1+3.65*r*Math.cos(a),height+y,-34.1+3.19*r*Math.sin(a))
  }
  for(let j=0;j<36;j++){
    q(p(j,1,-4),p(j+1,1,-4),p(j+1,1,.35),p(j,1,.35),23,sand)
    q(p(j,1,.35),p(j+1,1,.35),p(j+1,.9,.39),p(j,.9,.39),0,cap)
    for(const [r,R,y,tint] of [[.9,.75,.4,0x47572e],[.75,.5,.55,0xb73543],[.5,0,.67,0x697d41]]){
      const l=y+.07*flicker(j)
      q(p(j,r,y),p(j+1,r,y),p(j+1,R,l+.09),p(j,R,l+.09),0,tint)
    }
    if(j%3===0)treeCards(q,p(j,.76,.36),.6+.3*flicker(j),.81,j,6,0xc3e297,1,1,true)
  }
  treeCards(q,p(0,0,.57),2.2,1.33,1.2,7,0x9bb577,.95,3,true)
}

// Blender's deck axis follows the Port Hercule quay. Keep this in the same
// static batch as the hillside so it is visible through the tunnel openings.
export function yachtClub(q){
  const origin=at(1928,-27)
  const along=at(1929).sub(at(1927)).setY(0).normalize()
  const out=new Vector3(along.z,0,-along.x)
  const world=([u,v,h])=>origin.clone().addScaledVector(along,u).addScaledVector(out,v).setY(2.48+h)
  for(const [id,[color,points,faces]] of decks.entries()){
    const vertices=points.map(world)
    for(const [i,j,k,l=k] of faces){
      const a=vertices[i],b=vertices[j],c=vertices[k],d=vertices[l]
      if(id===1&&Math.abs(a.y-b.y)<.01&&Math.abs(a.y-d.y)>3)
        q(a,b,c,d,8,color,0,0,a.distanceTo(b)*.48,1)
      else q(a,b,c,d,id===2?21:0,color)
    }
  }
  q(world([-46,-12,1.49]),world([45,-12,1.49]),world([45,-19,1.49]),world([-46,-19,1.49]),10,0xb2b1a9)
}
