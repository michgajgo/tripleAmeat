import * as T from 'three'

// A gloved right hand closed around the wheel's side grip, in the wheel's own
// space (metres). Bones give the pose; one smooth skin is drawn over them, so
// knuckles, webbing and creases come from the anatomy and not from loose tubes.
const V=(...p)=>new T.Vector3(...p)
export const PAD=.0106
export const wrist=V(.18,-.064,.081)
// Fingers close in planes tipped 16 degrees up from the grip's cross-section.
const tip=.28,forward=V(0,Math.sin(tip),-Math.cos(tip)),stack=V(0,-Math.cos(tip),-Math.sin(tip))
const lane=[
  {y:.0335,r:.0099,start:-.98,bones:[.042,.026,.018]},
  {y:.0125,r:.0103,start:-1.02,bones:[.046,.029,.019]},
  {y:-.0085,r:.0099,start:-.98,bones:[.043,.027,.019]},
  {y:-.0282,r:.009,start:-.86,bones:[.034,.021,.017]}
]
export const fingers=lane.map(({y,r,start,bones})=>{
  const hold=.0190+r,centre=V(.157,y,0),points=[]
  let a=start
  const at=()=>centre.clone().addScaledVector(V(1,0,0),hold*Math.cos(a)).addScaledVector(forward,hold*Math.sin(a))
  points.push(at())
  for(const length of bones){a+=2*Math.asin(Math.min(.98,length/2/hold));points.push(at())}
  return {r,points}
})
// The index finger reaches past the rim and waits behind the shift paddle.
fingers[0].points=[fingers[0].points[0],V(.1885,.0335,-.018),V(.1765,.0325,-.0465),V(.1555,.0305,-.0565)]
const along=fingers[1].points[0].clone().sub(wrist).normalize()
const across=stack.clone().addScaledVector(along,-stack.dot(along)).normalize()
const dorsal=across.clone().cross(along)

export const thumbBones=[.046,.0355,.027]
const thumbRoot=V(.1725,-.0525,.0800),thumbRest=V(.1165,.0080,.0335)
const chain=[V(),V(),V(),V()],heading=V(),bow=V(),swing=[0,0,0]

// One flexion angle closes the chain: bisect it to the reach, then stand the
// chain on the line to the pad with its knuckles bowed away from the wheel.
export function thumbPose(pad,out=chain,root=thumbRoot){
  const [a,b,c]=thumbBones
  heading.subVectors(pad,root)
  const span=heading.length(),most=a+b+c-.0012,reach=Math.min(most,span)
  heading.divideScalar(span)
  out[0].copy(pad).addScaledVector(heading,-reach)
  let low=0,high=2.1,x=0,y=0
  for(let i=0;i<26;i++){
    const flex=(low+high)/2
    x=a+b*Math.cos(flex)+c*Math.cos(flex*1.9);y=b*Math.sin(flex)+c*Math.sin(flex*1.9)
    if(Math.hypot(x,y)>reach)low=flex
    else high=flex
  }
  const flex=(low+high)/2,lead=Math.atan2(y,x)
  bow.set(.34,.42,.84);bow.addScaledVector(heading,-bow.dot(heading)).normalize()
  swing[0]=lead;swing[1]=lead-flex;swing[2]=lead-1.9*flex
  for(let i=0;i<3;i++){
    out[i+1].copy(out[i]).addScaledVector(heading,thumbBones[i]*Math.cos(swing[i])).addScaledVector(bow,thumbBones[i]*Math.sin(swing[i]))
  }
  out[3].copy(pad)
  return out
}
const zAxis=V(),yAxis=V(),xAxis=V(),basis=new T.Matrix4()
export function thumbTurn(points,i,quaternion){
  zAxis.subVectors(points[i+1],points[i]).normalize()
  xAxis.subVectors(points[3],points[0]).cross(bow).normalize()
  yAxis.crossVectors(zAxis,xAxis).normalize()
  return quaternion.setFromRotationMatrix(basis.makeBasis(xAxis,yAxis,zAxis))
}
export const restPad=thumbRest

// Glove cloth laid flat, in millimetres: across the knuckles, then up from the
// wrist. The painted panels and stitches use the same sheet for every team.
export const sheet={left:-138,bottom:-22,size:226}
const cones=[]
function cone(part,a,b,ra,rb,flatA,flatB,normal){
  const axis=b.clone().sub(a),length=axis.length();axis.divideScalar(length)
  const side=axis.clone().cross(normal).normalize()
  cones.push({part,a,axis,length,ra,rb,flatA,flatB,side,slope:(rb-ra)/length})
}
const spread=[-19,-6.5,6.5,18],knuckles=[-32,-10.5,10.5,30]
const head=fingers.map(f=>f.points[0])
const base=spread.map(u=>wrist.clone().addScaledVector(across,u*.00092))
head.forEach((p,i)=>cone('palm',base[i],p,.0165-.0012*Math.abs(i-1.5),[.0127,.0132,.0125,.0112][i],[spread[i],0],[knuckles[i],94-3*Math.abs(i-1)],dorsal))
// The heel of the hand rounds out the palm beside the little finger.
cone('palm',wrist.clone().addScaledVector(across,.016).addScaledVector(along,.012),wrist.clone().addScaledVector(across,.02).addScaledVector(along,.055),.0165,.0135,[17,12],[21,55],dorsal)
fingers.forEach((f,i)=>{
  let run=94-3*Math.abs(i-1)
  for(let j=0;j<3;j++){
    const a=f.points[j],b=f.points[j+1],length=a.distanceTo(b)*1000
    const out=a.clone().add(b).multiplyScalar(.5).sub(V(.157,lane[i].y,0)).normalize()
    cone('finger'+i,a,b,f.r*[1.2,1.05,.97][j],f.r*[1.05,.97,.86][j],[knuckles[i],run],[knuckles[i],run+length],out)
    run+=length
  }
})
const rest=thumbPose(thumbRest,[V(),V(),V(),V()]).map(p=>p.clone()),restBow=bow.clone()
const flatThumb=[[-24,22],[-60,52],[-90,77],[-112,95]]
for(let j=0;j<3;j++)cone('thumb'+j,rest[j],rest[j+1],[.0185,.0142,.0124][j],[.0142,.0124,PAD][j],flatThumb[j],flatThumb[j+1],restBow)
// Skin web from the thumb's knuckle to the base of the index finger.
cone('web',rest[0].clone().lerp(rest[1],.7),head[0].clone().lerp(base[0],.2),.0102,.0098,[-49,43],[-31,75],dorsal)
cone('web',rest[1].clone().lerp(rest[2],.12),head[0].clone().lerp(base[0],.04),.0078,.0088,[-60,56],[-32,90],dorsal)

const soft=(a,b,k)=>{const h=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-h*h*k*.25}
const hits=new Float64Array(cones.length)
function measure(x,y,z){
  for(let i=0;i<cones.length;i++){
    const c=cones[i],dx=x-c.a.x,dy=y-c.a.y,dz=z-c.a.z
    const t=Math.max(0,Math.min(c.length,dx*c.axis.x+dy*c.axis.y+dz*c.axis.z))
    hits[i]=Math.hypot(dx-t*c.axis.x,dy-t*c.axis.y,dz-t*c.axis.z)-c.ra-c.slope*t
  }
}
const index=name=>cones.map((c,i)=>c.part===name?i:-1).filter(i=>i>=0)
const palmParts=index('palm'),webParts=index('web'),fingerParts=[0,1,2,3].map(i=>index('finger'+i)),thumbParts=[0,1,2].flatMap(i=>index('thumb'+i))
const chainOf=(parts,k)=>{let d=1;for(const i of parts)d=soft(d,hits[i],k);return d}
// The grip's centre line. Gloved flesh flattens against it, 1.1 mm into the foam.
const core=[[.149,.05],[.161,.028],[.157,.001],[.156,-.03],[.151,-.057]]
function gripAxis(x,y,z){
  let nearest=1
  for(let i=1;i<core.length;i++){
    const [ax,ay]=core[i-1],ux=core[i][0]-ax,uy=core[i][1]-ay
    const t=Math.max(0,Math.min(1,((x-ax)*ux+(y-ay)*uy)/(ux*ux+uy*uy)))
    nearest=Math.min(nearest,Math.hypot(x-ax-t*ux,y-ay-t*uy,z))
  }
  return nearest
}
export function distance(x,y,z){
  measure(x,y,z)
  const palm=chainOf(palmParts,.011),web=chainOf(webParts,.016)
  const thumb=chainOf(thumbParts,.004)
  let d=soft(soft(palm,web,.012),thumb,.008)
  // Neighbouring fingers press together: the crease is as wide as a seam.
  for(const parts of fingerParts){
    const finger=chainOf(parts,.0035)
    d=soft(d,soft(palm,finger,.007),.0022)
  }
  return Math.max(d,.0169-gripAxis(x,y,z))
}

const ramp=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
let cached
// Blender reprojects the original cloth UVs, normals and four weights.
export function decodeGlove(data){
  const [magic,n,m]=new Uint32Array(data,0,3)
  if(magic!==0x31505247||!n||n>65535||!m||m%3||12+n*68+m*2!==data.byteLength)
    throw Error('Invalid glove mesh')
  let offset=12
  function read(count,Type=Float32Array){
    const view=new Type(data,offset,count)
    offset+=view.byteLength
    return view
  }
  return {position:read(n*3),normal:read(n*3),uv:read(n*2),shade:read(n*3),
    joints:read(n*4,Uint16Array),weights:read(n*4),triangles:Array.from(read(m,Uint16Array))}
}
export async function loadGlove(url=new URL('./art/glove.bin',import.meta.url)){
  try{
    const response=await fetch(url)
    if(response.ok)cached=decodeGlove(await response.arrayBuffer())
  }catch{/* A stale cache or offline start can still generate the surface. */}
}
// Surface nets on a 2.4 mm lattice. Coarse cells far from the skin are skipped.
export function handShape(){
  if(cached)return cached
  const h=.0024,low=V(.092,-.098,-.072),n=[50,66,79],block=5
  const row=n[0]+1,slab=row*(n[1]+1),field=new Float32Array(slab*(n[2]+1)).fill(1)
  const reach=h*block*Math.sqrt(3)/2+h*1.8
  for(let k=0;k<=n[2];k+=block)for(let j=0;j<=n[1];j+=block)for(let i=0;i<=n[0];i+=block){
    const half=(block-1)/2,d=distance(low.x+(i+half)*h,low.y+(j+half)*h,low.z+(k+half)*h)
    if(Math.abs(d)>reach){
      if(d<0)for(let c=k;c<Math.min(k+block,n[2]+1);c++)for(let b=j;b<Math.min(j+block,n[1]+1);b++)field.fill(-1,c*slab+b*row+i,c*slab+b*row+Math.min(i+block,row))
      continue
    }
    for(let c=k;c<Math.min(k+block,n[2]+1);c++)for(let b=j;b<Math.min(j+block,n[1]+1);b++)for(let a=i;a<Math.min(i+block,row);a++){
      field[c*slab+b*row+a]=distance(low.x+a*h,low.y+b*h,low.z+c*h)
    }
  }
  const place=new Int32Array(field.length).fill(-1),position=[],triangles=[]
  const corner=[0,1,row,row+1,slab,slab+1,slab+row,slab+row+1]
  for(let k=0;k<n[2];k++)for(let j=0;j<n[1];j++)for(let i=0;i<n[0];i++){
    const o=k*slab+j*row+i
    let inside=0,x=0,y=0,z=0,cuts=0
    for(let c=0;c<8;c++)if(field[o+corner[c]]<0)inside|=1<<c
    if(inside===0||inside===255)continue
    for(let c=0;c<8;c++)for(const bit of [1,2,4]){
      const e=c|bit
      if(e===c||((inside>>c)&1)===((inside>>e)&1))continue
      const p=field[o+corner[c]],q=field[o+corner[e]],t=p/(p-q)
      x+=(c&1)+(bit===1?t:0);y+=(c>>1&1)+(bit===2?t:0);z+=(c>>2&1)+(bit===4?t:0);cuts++
    }
    place[o]=position.length/3
    position.push(low.x+(i+x/cuts)*h,low.y+(j+y/cuts)*h,low.z+(k+z/cuts)*h)
  }
  const strides=[1,row,slab]
  for(let k=1;k<n[2];k++)for(let j=1;j<n[1];j++)for(let i=1;i<n[0];i++){
    const o=k*slab+j*row+i,here=field[o]<0
    for(let axis=0;axis<3;axis++){
      if(here===field[o+strides[axis]]<0)continue
      const u=strides[(axis+1)%3],v=strides[(axis+2)%3],a=place[o-u-v],b=place[o-v],c=place[o],d=place[o-u]
      if(a<0||b<0||c<0||d<0)continue
      if(here)triangles.push(a,b,c,a,c,d)
      else triangles.push(a,c,b,a,d,c)
    }
  }
  const count=position.length/3,normal=new Float32Array(count*3),uv=new Float32Array(count*2),shade=new Float32Array(count*3)
  const joints=new Uint16Array(count*4),weights=new Float32Array(count*4),e=.0007
  for(let i=0;i<count;i++){
    const p=position.slice(i*3,i*3+3),g=[0,0,0]
    for(let pass=0;pass<2;pass++){
      const d=distance(...p)
      for(let a=0;a<3;a++){const q=[...p];q[a]+=e;g[a]=(distance(...q)-d)/e}
      const size=Math.hypot(...g)||1
      for(let a=0;a<3;a++){g[a]/=size;p[a]-=Math.max(-h,Math.min(h,d))*g[a]}
    }
    position.splice(i*3,3,...p);normal.set(g,i*3)
    // Contact shading between fingers and under the thumb.
    let open=1
    for(const [far,gain] of [[.004,.5],[.010,.34],[.020,.2]])open-=gain*Math.max(0,1-distance(p[0]+g[0]*far,p[1]+g[1]*far,p[2]+g[2]*far)/far)
    open=Math.max(.16,open);shade.fill(open,i*3,i*3+3)
    measure(...p)
    let sum=0,u=0,v=0
    const near=Math.min(...hits)
    for(let j=0;j<cones.length;j++){
      const c=cones[j],q=Math.exp((near-hits[j])/.0021),dx=p[0]-c.a.x,dy=p[1]-c.a.y,dz=p[2]-c.a.z
      const t=Math.max(0,Math.min(1.25,(dx*c.axis.x+dy*c.axis.y+dz*c.axis.z)/c.length))
      const lateral=1000*(dx*c.side.x+dy*c.side.y+dz*c.side.z)
      const fx=c.flatB[0]-c.flatA[0],fy=c.flatB[1]-c.flatA[1],size=Math.hypot(fx,fy)
      sum+=q
      u+=q*(c.flatA[0]+t*fx+lateral*fy/size);v+=q*(c.flatA[1]+t*fy-lateral*fx/size)
    }
    uv[i*2]=(u/sum-sheet.left)/sheet.size;uv[i*2+1]=(v/sum-sheet.bottom)/sheet.size
    // Bones: 0 the palm on the rim, 1 the index finger, 2 to 4 the thumb.
    const others=Math.min(chainOf(palmParts,.004),...fingerParts.map(f=>chainOf(f,.003)))
    const thumb=chainOf(thumbParts,.003),q=V(...p),share=[0,0,0,0,0]
    const lead=(j)=>{const c=cones[thumbParts[j]];return q.clone().sub(c.a).dot(c.axis)}
    const thumbShare=ramp(-.006,.006,others-thumb)*ramp(-.004,.030,lead(0))
    const second=ramp(-.0085,.0085,.5*(lead(1)+lead(0)-thumbBones[0])),third=ramp(-.0075,.0075,.5*(lead(2)+lead(1)-thumbBones[1]))
    share[2]=thumbShare*(1-second);share[3]=thumbShare*second*(1-third);share[4]=thumbShare*second*third
    const pointer=chainOf(fingerParts[0],.003),c=cones[fingerParts[0][1]]
    const rest=Math.min(chainOf(palmParts,.004),...fingerParts.slice(1).map(f=>chainOf(f,.003)))
    const bent=q.clone().sub(c.a).dot(c.axis)
    share[1]=(1-thumbShare)*ramp(-.003,.003,rest-pointer)*ramp(-.007,.009,bent)
    share[0]=Math.max(0,1-share[1]-share[2]-share[3]-share[4])
    const order=[0,1,2,3,4].sort((a,b)=>share[b]-share[a]).slice(0,4),all=order.reduce((a,b)=>a+share[b],0)
    order.forEach((bone,j)=>{joints[i*4+j]=bone;weights[i*4+j]=share[bone]/all})
  }
  return cached={position:new Float32Array(position),normal,uv,shade,joints,weights,triangles,rest}
}

// Raised piping along the thumb side of the hand, from the first knuckle back
// under the cuff. March out from the metacarpal until the skin is reached.
export function weltLine(sign){
  const out=dorsal.clone().multiplyScalar(.62).addScaledVector(across,-.78).normalize(),line=[]
  for(let i=0;i<=16;i++){
    const p=head[0].clone().lerp(base[0],i/16)
    for(let step=0;step<24;step++)p.addScaledVector(out,-Math.max(-.004,Math.min(.004,distance(p.x,p.y,p.z))))
    p.addScaledVector(out,.0002);line.push([sign*p.x,p.y,p.z])
  }
  return line
}

// Bones live in the wheel's space: the palm, the index hinge and three thumb
// phalanges. The left hand is the same pose reflected across the wheel.
const pose=[V(),V(),V(),V()],turn=new T.Quaternion()
export const indexHinge=fingers[0].points[1]
export function handBones(sign){
  const bones=['Palm','Index','Thumb1','Thumb2','Thumb3'].map(name=>{
    const bone=new T.Bone();bone.name=(sign<0?'left':'right')+name;return bone
  })
  bones[1].position.set(sign*indexHinge.x,indexHinge.y,indexHinge.z)
  return bones
}
export function placeThumb(bones,sign,pad){
  thumbPose(pad,pose)
  for(let i=0;i<3;i++){
    const bone=bones[i+2],p=pose[i]
    thumbTurn(pose,i,turn)
    bone.position.set(sign*p.x,p.y,p.z)
    bone.quaternion.set(turn.x,sign*turn.y,sign*turn.z,turn.w)
  }
}

export function handGeometry(sign){
  const s=handShape(),g=new T.BufferGeometry()
  const mirror=a=>{const b=a.slice();if(sign<0)for(let i=0;i<b.length;i+=3)b[i]*=-1;return b}
  g.setAttribute('position',new T.BufferAttribute(mirror(s.position),3))
  g.setAttribute('normal',new T.BufferAttribute(mirror(s.normal),3))
  g.setAttribute('uv',new T.BufferAttribute(s.uv,2))
  g.setAttribute('color',new T.BufferAttribute(s.shade,3))
  g.setAttribute('skinIndex',new T.BufferAttribute(s.joints,4))
  g.setAttribute('skinWeight',new T.BufferAttribute(s.weights,4))
  const t=s.triangles
  g.setIndex(sign<0?t.map((_,i)=>t[i-i%3+[0,2,1][i%3]]):t)
  return g
}
