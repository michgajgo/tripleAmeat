import {monaco,yas,silverstone} from './circuit.js'
import {onDeck,apronEnd,pitEntry,roadHalf,runoff,steeringCurve,wrap,clamp,tracksideX} from './track.js'

const G=9.81,trackWidth=1.68,inertia=1.5
// Rolling resistance as a share of vertical load, and grip against dry asphalt.
export const surfaces={
  paved:{roll:.035,grip:.9},
  grass:{roll:.115,grip:.42},
  stones:{roll:.27,grip:.44}
}
// Stones pile up ahead of a sunken tyre. At a crawl a firm throttle lifts the
// car over the bed; without it the tyres dig in and the car bogs down.
const sink=.9,plough=.0001
export const freshGround=()=>({paved:new Float64Array(4),grass:new Float64Array(4),stones:new Float64Array(4),drag:0,pull:0,grip:1,loose:0,dirt:0,trap:0})

// How much of one contact patch lies on the kerb, the paved edge, grass and gravel.
export function wheelPatch(car,i,yaw=car.yaw,out={}){
  out.kerb=out.grass=out.stones=out.paved=out.edge=0
  if(car.condition.broken&(1<<i))return out
  const sin=Math.sin(yaw),cos=Math.cos(yaw)
  const side=i%2?1:-1,axle=i<2?1.54:-1.58,width=i<2?.32:.42
  const x=car.x+side*(1-width*.5)*cos+axle*sin
  const s=wrap(Math.floor(car.s+axle*cos-side*.83*sin))
  if(x>0&&(s>=pitEntry||s<apronEnd))return out
  const distance=Math.abs(x)-roadHalf+width*.5
  out.edge=clamp((distance+.15)/width,0,1)
  if(!out.edge)return out
  const overlap=clamp(distance/width,0,1),bend=steeringCurve[s],turn=Math.abs(bend)>.00165
  out.kerb=turn&&!onDeck(s)?overlap*clamp((1.16-distance)/width,0,1):0
  let loose=0
  if(!monaco&&!yas&&!onDeck(s)){
    const start=silverstone&&turn&&bend*x<0&&!runoff(s)?Math.abs(tracksideX(s,Math.sign(x)*10.72))-roadHalf:
      silverstone&&!turn?0:1.93
    loose=clamp((distance-start)/width,0,1)
  }
  if(runoff(s))out.stones=loose
  else out.grass=loose
  out.paved=Math.max(0,overlap-loose-out.kerb)
  return out
}

// Sum real forces over the four tyres. Everything is per kilogram of car, so
// the result adds straight to the longitudinal acceleration.
const patch={}
export function groundForces(c,v,step){
  const g=c.ground
  g.drag=g.pull=g.loose=g.trap=0;g.grip=1
  const heading=c.yaw+(c.condition.rotation||0)
  const near=!c.pit&&(!c.air||c.air.settling)&&Math.abs(c.x)+Math.abs(Math.sin(heading))*1.6+1.01>roadHalf-.15
  const across=near?Math.abs(Math.sin(heading-c.slipAngle)):0
  const press=G+.003*v*v,moving=Math.min(1,v/1.2),throwing=clamp(v/2.5,0,1)*(1-.8*(c.gas||0)*(1-clamp((v-4)/6,0,1)))
  for(let i=0;i<4;i++){
    g.paved[i]=g.grass[i]=g.stones[i]=0
    if(!near)continue
    wheelPatch(c,i,heading,patch)
    const {paved,grass,stones}=patch,side=i%2?1:-1
    if(!paved&&!grass&&!stones)continue
    g.paved[i]=paved;g.grass[i]=grass;g.stones[i]=stones
    const share=.25*clamp(1-side*(c.load||0)*.33,.6,1.4),load=press*share
    const soft=surfaces.grass.roll*(1+.35*c.wet)
    let force=load*(paved*surfaces.paved.roll+grass*soft+stones*surfaces.stones.roll)
    // A tyre dragged sideways bulldozes with its whole wall.
    force+=stones*throwing*(sink*(1-.55*Math.min(1,v/60))*load+share*plough*v*v)*(1+1.4*across)
    force*=moving
    g.drag+=force
    g.pull+=side*force*trackWidth*.5/inertia
    g.grip-=.25*(paved*(1-surfaces.paved.grip)+grass*(1-surfaces.grass.grip)+stones*(1-surfaces.stones.grip))
    g.loose+=.25*(grass+stones);g.trap+=.25*stones
  }
  // Mud and dust are picked up within a car's length and scrubbed off over
  // the next 200 to 400 metres of clean road.
  const travel=v*step
  if(g.loose)g.dirt+=(1-g.dirt)*(1-Math.exp(-travel*g.loose/6))
  else if(g.dirt){g.dirt*=Math.exp(-travel/105);if(g.dirt<.004)g.dirt=0}
  g.grip*=1-.17*g.dirt*(1-g.loose)
  return g
}
