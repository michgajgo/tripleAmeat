import points from './spa.json'
import {CatmullRomCurve3,Vector3} from 'three'

export const length = 7004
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
// Authored elevation profile in metres relative to the grid, interpolated with smooth grades.
const heights=[[0,0],[230,7],[320,5],[620,-21],[880,-39],[953,-37],[1120,-10],[1240,1],[1700,19],[2200,42],[2500,43],[2720,35],[2950,15],[3190,3],[3540,-30],[3700,-36],[4020,-35],[4420,-43],[4700,-46],[5010,-54],[5320,-49],[5650,-29],[6000,-18],[6400,-13],[6640,-10],[6800,-6],[7004,0]]
function grade(i){
  if(i===0||i===heights.length-1)return .03
  const [a,b]=heights[i-1],[c,d]=heights[i+1]
  return (d-b)/(c-a)
}
for(let i=0;i<heights.length-1;i++){
  const [a,b]=heights[i], [c,d]=heights[i+1]
  for(let s=a;s<c;s++){
    const t=(s-a)/(c-a)
    path[s].y=b+(d-b)*t*t*(3-2*t)+(c-a)*t*(1-t)*((1-t)*grade(i)-t*grade(i+1))
  }
}
const sample=s=>path[wrap(s)]
export function at(s,lateral=0,up=0){
  const i=Math.floor(s), f=s-i, p=sample(i), q=sample(i+1)
  const a=sample(i-2), b=sample(i+2), c=sample(i-1), d=sample(i+3)
  const dx=(b.x-a.x)*(1-f)+(d.x-c.x)*f,dz=(b.z-a.z)*(1-f)+(d.z-c.z)*f
  const scale=lateral/Math.hypot(dx,dz)
  return new Vector3(p.x+(q.x-p.x)*f-dz*scale,p.y+(q.y-p.y)*f+up,p.z+(q.z-p.z)*f+dx*scale)
}
export const bend=Float32Array.from(path,(_,i)=>{
  const a=sample(i-8),b=sample(i),c=sample(i+8)
  return Math.atan2((b.x-a.x)*(c.z-b.z)-(c.x-b.x)*(b.z-a.z),(b.x-a.x)*(c.x-b.x)+(b.z-a.z)*(c.z-b.z))/8
})
export const limit=Float32Array.from(bend,k=>Math.min(94,Math.sqrt(22/(Math.abs(k)+.0001))))
for(let i=length*2-1;i>=0;i--){
  const j=i%length
  limit[j]=Math.min(limit[j],Math.sqrt(limit[(j+1)%length]**2+55))
}
export const hill=Float32Array.from(path,(_,i)=>(sample(i+2).y-sample(i-2).y)/4)
export function nearRoad(p,r){
  for(let i=0;i<length;i+=10){
    if((path[i].x-p.x)**2+(path[i].z-p.z)**2<r*r)return true
  }
  return false
}
export function runoff(s){return (s>146&&s<305)||(s>2060&&s<2460)||(s>2790&&s<3050)||(s>3540&&s<4030)||(s>4240&&s<4630)||(s>4840&&s<5120)||(s>6460&&s<6700)}
