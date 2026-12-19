import {route as points,length,timingLine,suzuka,monaco,yas} from './circuit.js'
import suzukaHeight from './suzuka-height.json' with {type:'json'}
import profile from './profile.json' with {type:'json'}
import {CatmullRomCurve3,Vector3} from 'three'

export {length}
// Widen the ribbon by 0.6 m on each side. Every edge, kerb, runoff, barrier
// and pit coordinate below uses the same offset so the car stays on pavement.
export const chunkCount=Math.round(length/200)
export const WIDEN = .6
export const roadHalf = monaco?4.95:6.17 + WIDEN
export const trackLimit = monaco?5.52:7.23 + WIDEN
export const barrierX = monaco?6.9:13.5 + WIDEN
export const lampSpacing = monaco?32:yas?40:52
export const lampX = monaco?7.66:14.7 + WIDEN
export const lampHeight = 15.2
export const wrap = s => (s%length+length)%length
export const clamp = (n,a,b)=>Math.max(a,Math.min(b,n))
// Projected centreline: Tomislav Bacinger, f1-circuits, MIT. Keep the long straights straight.
const spine=[]
for(let i=0;i<points.length;i++){
  const [x,z]=points[i], [u,v]=points[(i+1)%points.length]
  const n=Math.ceil(Math.hypot(x-u,z-v)/36)
  for(let j=0;j<n;j++) spine.push(new Vector3(x+(u-x)*j/n,0,z+(v-z)*j/n))
}
const curve=new CatmullRomCurve3(spine,true)
curve.arcLengthDivisions=14008
const path=curve.getSpacedPoints(length)
// OpenF1 9935, lap 16: smoothed elevation and speed projected onto this centreline every 10 m.
const speed=new Float32Array(length)
for(let s=0;s<length;s++){
  if(suzuka){
    // OpenF1 10002, driver 1 lap 16, registered to this centreline (+193 m).
    const u=s*suzukaHeight.length/length,i=Math.floor(u)
    path[s].y=suzukaHeight[i]+(suzukaHeight[(i+1)%suzukaHeight.length]-suzukaHeight[i])*(u-i)
    speed[s]=96;continue
  }
  if(yas){
    path[s].y=4+2.4*Math.sin(2*Math.PI*s/length)+4.3*Math.exp(-((s-510)**2)/36000)
    speed[s]=92;continue
  }
  if(monaco){
    const grades=[[0,4],[185,5],[580,42],[820,39],[1020,27],[1230,16],[1480,6],[2000,4],[3337,4]]
    const j=grades.findIndex(([m])=>m>s),[m,h]=grades[j-1],[n,k]=grades[j]
    path[s].y=h+(k-h)*(s-m)/(n-m);speed[s]=81
    continue
  }
  const a=Math.floor(s/10),b=(a+1)%profile.length,t=(s-a*10)/Math.min(10,length-a*10)
  path[s].y=profile[a][0]*(1-t)+profile[b][0]*t
  speed[s]=(profile[a][1]*(1-t)+profile[b][1]*t)/3.6
}
export function smooth(values,radius){
  return Float32Array.from({length},(_,i)=>{
    let sum=0
    for(let d=-radius;d<=radius;d++)sum+=(radius+1-Math.abs(d))*values[wrap(i+d)]
    return sum/(radius+1)**2
  })
}
const altitude=smooth(path.map(p=>p.y),9)
const radius=yas?12:suzuka?10:5
const east=smooth(path.map(p=>p.x),radius),south=smooth(path.map(p=>p.z),radius)
for(let i=0;i<length;i++)path[i].set(east[i],altitude[i],south[i])
const sample=s=>path[wrap(s)]
export function at(s,lateral=0,up=0,out=new Vector3()){
  const i=Math.floor(s), f=s-i, p=sample(i), q=sample(i+1)
  const a=sample(i-2), b=sample(i+2), c=sample(i-1), d=sample(i+3)
  const dx=(b.x-a.x)*(1-f)+(d.x-c.x)*f,dz=(b.z-a.z)*(1-f)+(d.z-c.z)*f
  const scale=lateral/Math.hypot(dx,dz)
  return out.set(p.x+(q.x-p.x)*f-dz*scale,p.y+(q.y-p.y)*f+up,p.z+(q.z-p.z)*f+dx*scale)
}
export const bend=Float32Array.from(path,(_,i)=>{
  const a=sample(i-8),b=sample(i),c=sample(i+8)
  return Math.atan2((b.x-a.x)*(c.z-b.z)-(c.x-b.x)*(b.z-a.z),(b.x-a.x)*(c.x-b.x)+(b.z-a.z)*(c.z-b.z))/8
})
export const steeringCurve=smooth(bend,17)
// Exact tangent of the same basis used in at(). Keep world heading invariant
// when changing track coordinates, including the wrap at +/- pi.
const headings=Float64Array.from({length},(_,i)=>{
  const a=sample(i-2),b=sample(i+2)
  return Math.atan2(b.z-a.z,b.x-a.x)
})
export const angleDelta=a=>a>Math.PI?a-2*Math.PI:a< -Math.PI?a+2*Math.PI:a
export function heading(s){
  const i=Math.floor(s),a=headings[wrap(i)]
  return a+angleDelta(headings[wrap(i+1)]-a)*(s-i)
}
// Work backwards from corner speeds, extending the braking zone before asking for stronger braking.
export function brakingProfile(grip){
  const targets=Float32Array.from(speed,v=>v*Math.sqrt(grip)+.7+Math.max(0,v-78)*.52)
  for(let i=length*2-1;i>=0;i--){
    const j=i%length,next=targets[(j+1)%length]
    targets[j]=Math.min(targets[j],Math.sqrt(next*next+2*(19+next*.075)*grip))
  }
  return smooth(targets,32)
}
export {timingLine}
export const grid={s:timingLine-10.8,x:2.85}
export const pitStart=timingLine-22
export const pitBox={start:pitStart-4,end:pitStart+4,left:14.65+WIDEN,right:19.6+WIDEN}
export const pitEntry=suzuka?5490:monaco?3032:yas?4970:6668,pitWallStart=suzuka?5600:monaco?3096:yas?5040:6730,pitWallEnd=monaco?42:yas?48:108
export const apronEnd=monaco?128:yas?146:370
export const pitWall=s=>s>=pitWallStart||s<pitWallEnd
export const teamBox=slot=>pitStart-9*slot
export const inPitBox=(s,x,box=pitStart)=>Math.abs(s-box)<=3.6&&x>=pitBox.left+.6&&x<=pitBox.right-.6
export const drsZones=suzuka?[{start:5660,end:270}]:yas?[{start:1500,end:2370},{start:2673,end:3400}]:monaco?[{start:3003,end:105}]:[{start:1131+305,end:2171},{start:6657+30,end:124}]
export const inZone=s=>drsZones.some(z=>z.start<z.end?s>=z.start&&s<z.end:s>=z.start||s<z.end)
export function ease(t){const x=clamp(t,0,1);return x*x*(3-2*x)}
// A lateral offset at the centre of curvature folds back through the road.
// Bound the inside bank by the measured local radius, then taper the cap on
// both approaches so fences and grass stay continuous through the apex.
function insideMargin(side){
  const margin=new Float32Array(length).fill(130)
  for(let i=0;i<length;i++){
    const curvature=angleDelta(heading(i+1)-heading(i-1))*.5*side
    if(curvature<=.006)continue
    const safe=Math.max(1.2,.85/curvature-roadHalf)
    for(let d=-140;d<=140;d++){
      const j=wrap(i+d)
      margin[j]=Math.min(margin[j],safe+.024*d*d)
    }
  }
  return margin
}
const leftMargin=suzuka&&insideMargin(-1),rightMargin=suzuka&&insideMargin(1)
export function tracksideX(s,x){
  if(suzuka&&Math.abs(x)>roadHalf){
    const limits=x<0?leftMargin:rightMargin
    const i=Math.floor(s),a=limits[wrap(i)],b=limits[wrap(i+1)]
    const margin=a+(b-a)*(s-i),w=Math.abs(x)-roadHalf
    const knee=.42*margin
    return w<=knee?x:Math.sign(x)*(roadHalf+knee+(margin-knee)*Math.tanh((w-knee)/(margin-knee)))
  }
  if(!yas||Math.abs(x)<=roadHalf)return x
  const distance=x<0?Math.abs(s-2446):Math.min(Math.abs(s-2508),Math.abs(s-4159))
  if(distance>=40)return x
  const factor=.22+.78*ease((distance-12)/28)
  return Math.sign(x)*(roadHalf+(Math.abs(x)-roadHalf)*factor)
}
export const trackside=(s,x=0,y=0,out)=>at(s,tracksideX(s,x),y,out)
export function pitX(s){
  const u=s>=pitEntry?s-length:s
  if((monaco||yas)&&s<apronEnd)return 12.6-9*ease((s-20)/108)
  return 12+WIDEN+3.5*ease((s-pitStart+43)/43)*(1-ease((s-pitStart)/40))-4.3*ease((u-80)/134)-2.9*ease((u-271)/102)
}
// Smoothly taper the apron. Keep pavement beyond the full steered body, not just the lane centre.
export function pitOuter(s){return s>=pitEntry?19.7+WIDEN:Math.max(10.6+WIDEN,pitX(s)+2.9,19.7+WIDEN-9.1*ease((s-pitWallEnd)/85))}
export const hill=Float32Array.from(path,(_,i)=>(sample(i+2).y-sample(i-2).y)/4)
export function nearRoad(p,r){
  for(let i=0;i<length;i+=10){
    if((path[i].x-p.x)**2+(path[i].z-p.z)**2<r*r)return true
  }
  return false
}
export function runoff(s){if(suzuka)return s>380&&s<670||s>1950&&s<2300||s>3350&&s<3850||s>4750&&s<5050;if(monaco||yas)return false;return (s>146&&s<305)||(s>2060&&s<2460)||(s>2790&&s<3050)||(s>3540&&s<4030)||(s>4240&&s<4630)||(s>4840&&s<5120)||(s>6460&&s<6700)}
