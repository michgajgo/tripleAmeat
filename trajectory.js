import {roadHalf,at,clamp,wrap,length,brakingProfile,smooth,hill,grid,ease} from './track.js'

// Approximate the minimum-curvature lap inside the white lines. The samples are
// constrained to *normal* displacements, so a tight hairpin cannot be shortcut.
function solveLine(){
  const count=Math.round(length/4),step=length/count,limit=roadHalf-2.01
  const points=Array.from({length:count},(_,i)=>at(i*step))
  const normals=points.map((p,i)=>at(i*step,1).sub(p))
  const px=new Float64Array(count),pz=new Float64Array(count),curves=new Float64Array(count)
  const distance=new Float64Array(count),offset=new Float64Array(count)
  // The long stencils set the entry/exit side. Smaller ones refine linked bends.
  for(const span of [8,4,2,1]){
    for(let pass=0;pass<44;pass++){
      for(let i=0;i<count;i++){
        px[i]=points[i].x+normals[i].x*offset[i]
        pz[i]=points[i].z+normals[i].z*offset[i]
      }
      for(let i=0;i<count;i++){
        const a=(i+count-span)%count,b=(i+span)%count
        const x=px[i]-px[a],z=pz[i]-pz[a],X=px[b]-px[i],Z=pz[b]-pz[i]
        const product=Math.sqrt((x*x+z*z)*(X*X+Z*Z))
        distance[i]=product
        curves[i]=2*(x*Z-z*X)/Math.max(.001,product*Math.sqrt((x+X)**2+(z+Z)**2))
      }
      for(let i=0;i<count;i++){
        const mean=(curves[(i+count-span)%count]+curves[(i+span)%count])*.5
        const delta=clamp((curves[i]-mean)*distance[i]*.205,-1.1,1.1)
        offset[i]=clamp(offset[i]+delta,-limit,limit)
      }
    }
  }
  const metres=Float32Array.from({length},(_,i)=>{
    const n=Math.floor(i/step),t=i/step-n
    return offset[n]*(1-t)+offset[(n+1)%count]*t
  })
  return smooth(metres,8)
}

export const line=solveLine()
const path=Array.from(line,(x,i)=>at(i,x))
const point=i=>path[wrap(i)]
// Curvature and actual path length matter at the inside of a corner: travelling
// one metre along the centre of the circuit need not move the car one metre.
const metres=Float32Array.from(path,(p,i)=>p.distanceTo(point(i+1)))
const curvature=Float32Array.from(path,(p,i)=>{
  const a=point(i-8),b=point(i+8)
  const cross=(p.x-a.x)*(b.z-p.z)-(p.z-a.z)*(b.x-p.x)
  return 2*cross/(a.distanceTo(p)*p.distanceTo(b)*a.distanceTo(b))
})

export const lateralGrip=(speed,grip)=>(36+speed*speed*.0062)*grip
export function speedPlan(grip){
  const target=brakingProfile(grip)
  for(let i=0;i<length;i++){
    const k=Math.abs(curvature[i])
    // Corner speed follows the reference lap: the automatic lift only trims the
    // entry, it does not slow the car far below a real flying lap.
    const corner=Math.sqrt(34*grip/Math.max(.001,k-.00525*grip))
    target[i]=Math.min(target[i],corner)
  }
  for(let j=length*2-1;j>=0;j--){
    const i=j%length,next=target[(i+1)%length]
    const decel=(18.8+next*.042)*grip+9.81*hill[i]
    target[i]=Math.min(target[i],Math.sqrt(next*next+2*decel*metres[i]))
  }
  return smooth(target,6)
}

// Join the racing line progressively on the standing start. Later laps use
// the continuous path, including through the timing line.
export function gridLine(s,standingStart){
  if(!standingStart)return line[s]
  const d=wrap(s-grid.s+1)-1
  return grid.x+(line[s]-grid.x)*ease((d-4)/123)
}
