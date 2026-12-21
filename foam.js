import * as T from 'three'

// Clip the printed face into convex cells. More seeds near the tyre make the
// impact area crumble while the edges tear off in larger, legible sections.
function cell(seed,seeds,w){
  let polygon=[[-w,-.575],[w,-.575],[w,.575],[-w,.575]]
  for(const q of seeds){
    if(q===seed)continue
    const dx=q[0]-seed[0],dy=q[1]-seed[1]
    const mid=((q[0]+seed[0])*dx+(q[1]+seed[1])*dy)*.5
    const distance=([x,y])=>dx*x+dy*y-mid
    const next=[]
    let a=polygon.at(-1),da=distance(a)
    for(const b of polygon){
      const db=distance(b)
      if((da>0)!==(db>0)){
        const t=da/(da-db)
        next.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])])
      }
      if(db<=0)next.push(b)
      a=b;da=db
    }
    polygon=next
  }
  return polygon
}

// A single dynamic surface per shattered marker, sharing its original ink.
// Once the last fragment sleeps there are no more uploads for this board.
export function fracture(board,impact,speed){
  const w=board.width/2,random=Math.random,seeds=[],pieces=[],xyz=[],uv=[]
  const cols=Math.max(2,Math.ceil(board.width*2.5)),rows=speed>24?3:2
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    seeds.push([(x+.15+.7*random())*2*w/cols-w,(y+.15+.7*random())*1.15/rows-.575])
  }
  for(let i=0;i<Math.min(15,3+speed*.18);i++){
    seeds.push([impact*.78+(random()-.5)*w*.43,-.34+random()*.39])
  }
  function add(poly,leg=false){
    const count=poly.length,start=xyz.length/3
    const x=poly.reduce((s,p)=>s+p[0],0)/count,y=poly.reduce((s,p)=>s+p[1],0)/count
    const depth=leg?.033:.0475
    function vertex(p,z,ink=false){
      xyz.push(p[0]-x,p[1]-y,z)
      if(ink&&!leg)uv.push(.5+p[0]/(w*2),.5+p[1]/1.15)
      else uv.push(.07,.92) // unprinted white margin on sides and back
    }
    for(let i=0;i<count;i++){
      const a=poly[i],b=poly[(i+1)%count]
      if(i>0&&i<count-1){
        vertex(poly[0],depth,true);vertex(a,depth,true);vertex(b,depth,true)
        vertex(poly[0],-depth);vertex(b,-depth);vertex(a,-depth)
      }
      vertex(a,-depth);vertex(b,-depth);vertex(b,depth)
      vertex(a,-depth);vertex(b,depth);vertex(a,depth)
    }
    const radius=Math.max(...poly.map(p=>Math.hypot(p[0]-x,p[1]-y)))
    pieces.push({x,y,radius,depth,start,end:xyz.length/3,leg})
  }
  for(const seed of seeds)add(cell(seed,seeds,w))
  for(const x of [-.62*w,.62*w])add([[x-.035,-.94],[x+.035,-.94],[x+.035,-.575],[x-.035,-.575]],true)
  const geo=new T.BufferGeometry(),pos=new T.Float32BufferAttribute(xyz,3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position',pos);geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  const ink=board.part.material?.[4],mesh=new T.Mesh(geo,ink||new T.MeshStandardMaterial())
  board.part.visible=false;board.obj.rotation.set(0,0,0);board.obj.add(mesh)
  const point=new T.Vector3(),transform=new T.Matrix4()
  return {pieces,write(f){
    f.obj.updateMatrix();f.part.updateMatrix();transform.multiplyMatrices(f.obj.matrix,f.part.matrix)
    for(let i=f.cell.start;i<f.cell.end;i++){
      point.fromArray(xyz,3*i).applyMatrix4(transform).sub(board.obj.position)
      pos.setXYZ(i,point.x,point.y,point.z)
    }
  },finish(){
    pos.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingSphere()
  },dispose(){
    board.obj.remove(mesh);geo.dispose();if(!ink)mesh.material.dispose()
  }}
}
