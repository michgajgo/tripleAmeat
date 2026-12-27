import * as T from 'three'
import {splits} from './circuit.js'
import {at,length,timingLine,wrap,clamp} from './track.js'

// Keep a fixed circuit with a common scale on both axes. Leave enough
// room at the edges for the finish chequers and car markers.
export function circuitDiagram(){
  const points=Array.from({length:Math.ceil(length/9)},(_,i)=>at(i*9))
  const xs=points.map(p=>p.x),zs=points.map(p=>p.z)
  const l=Math.min(...xs),r=Math.max(...xs),top=Math.min(...zs),bottom=Math.max(...zs)
  // Keep the diagram fixed for the lap. A portrait-shaped circuit gets
  // a quarter turn to fit a wide HUD without stretching its corners.
  const rotate=bottom-top>r-l
  const k=Math.min((rotate?146:220)/(r-l),(rotate?220:146)/(bottom-top))
  const point=p=>{
    const x=(p.x-(l+r)*.5)*k,z=(p.z-(top+bottom)*.5)*k
    return rotate?[-z,x]:[x,z]
  }
  const xy=points.map(point)
  const project=p=>{
    const [x,y]=point(p)
    return x.toFixed(1)+','+y.toFixed(1)
  }
  const finish=point(at(timingLine)),next=point(at(timingLine+8))
  const angle=180/Math.PI*Math.atan2(next[1]-finish[1],next[0]-finish[0])
  // Give each sector number its own pocket of free space, even in Monaco.
  const sectors=[],edges=[0,...splits,length]
  for(let i=0;i<3;i++){
    const s=wrap(timingLine+(edges[i]+edges[i+1])/2),[x,y]=point(at(s))
    let best=-Infinity,label
    for(let n=0;n<16;n++){
      const a=n*Math.PI/8,u=clamp(x+18*Math.cos(a),-118,118),v=clamp(y+18*Math.sin(a),-80,80)
      let free=324
      for(const [px,py] of xy)free=Math.min(free,(px-u)**2+(py-v)**2)
      const score=free-(u*u+v*v)*.003
      if(score>best){label=[u,v];best=score}
    }
    sectors.push(label)
  }
  return {project,route:'M'+points.map(project).join(' L')+' Z',sectors,finish,angle}
}

// The rank has a reserved column. Limit long multiplayer names to the
// printable area without shrinking the position or the team stripe.
export function driverPlate(name,color,rank,texture){
  const canvas=texture?.image??document.createElement('canvas')
  const g=canvas.getContext('2d')
  g.font='800 34px Pretendard, Arial, sans-serif'
  const text=(name||'게스트').toUpperCase()
  const width=Math.min(352,Math.max(151,Math.ceil(g.measureText(text).width)+104))
  if(canvas.width!==width||canvas.height!==56){canvas.width=width;canvas.height=56}
  g.clearRect(0,0,width,56)
  g.fillStyle='rgba(7,9,25,.91)';g.fillRect(0,0,width,56)
  g.fillStyle='#ffffff22';g.fillRect(0,0,width,2)
  g.textBaseline='middle';g.textAlign='center'
  g.fillStyle='#f4f5ff';g.font='500 34px Arial, sans-serif'
  g.fillText(rank||'–',28,29,46)
  g.fillStyle=color;g.fillRect(56,9,9,38)
  g.fillStyle='#fff';g.textAlign='left';g.font='800 34px Pretendard, Arial, sans-serif'
  g.fillText(text,77,29,width-91)
  if(texture){texture.needsUpdate=true;return texture}
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace;tex.generateMipmaps=false;tex.minFilter=T.LinearFilter
  return tex
}

// Filter just the projected label, never the car. Limit the lag during an
// overtake and re-anchor after a camera cut or a gap in network snapshots.
export function projectPlate(p,x,y,depth,view,now,dt){
  const reset=p.view!==view||now-p.last>160||Math.abs(depth-p.depth)>12||!dt
  const k=reset?1:-Math.expm1(-dt/.042)
  const reach=p.w*.5+.017
  // A driver right behind the halo can wander a few pixels around centre.
  // Wait for a real crossing, then glide past the stay once.
  if(reset||Math.abs(x)>reach*.74)p.side=x<0?-1:1
  const target=view==='cockpit'&&Math.abs(x)<reach?p.side*reach:x
  p.x=target+clamp(((p.x??x)-target)*(1-k),-p.w,p.w)
  p.y=y+clamp(((p.y??y)-y)*(1-k),-p.h*.42,p.h*.42)
  p.label.center.set(.5-(p.x-x)/p.w,.5-(p.y-y)/p.h)
  if(reset)p.alpha=undefined
  p.view=view;p.last=now;p.depth=depth;p.axis=x
}

// Projected rectangles in screen-height units. Nearest car wins when a
// distant plate would cover its name. Reuse the candidate records each draw.
const nearFirst=(a,b)=>a.depth-b.depth
export function arrangePlates(list,dt=0){
  list.sort(nearFirst)
  let count=0
  for(const plate of list){
    const {x,y,w,h,label}=plate
    label.visible=count<6
    for(let i=0;i<count&&label.visible;i++){
      const other=list[i]
      const hiddenBehind=Math.abs(plate.axis-other.axis)<Math.min(other.w*.55,.85/other.depth)
      if(hiddenBehind&&y<=other.y+h||Math.abs(x-other.x)<(w+other.w)*.53&&Math.abs(y-other.y)<(h+other.h)*.61)label.visible=false
    }
    if(label.visible)list[count++]=plate
    if(dt>0){
      const limit=label.material.opacity,target=label.visible?limit:0
      const last=plate.alpha??target
      const tau=target>last?.076:.04
      plate.alpha=Math.min(limit,target+(last-target)*Math.exp(-dt/tau))
      label.material.opacity=plate.alpha
      label.visible=plate.alpha>.035
    }
  }
  list.length=0
}
