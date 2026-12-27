import * as T from 'three'
import {paintedTexture,type,wordmark} from './apx-livery.js'

// Single strip of ink following both the bend and the cross section of the
// titanium hoop. Its UV seam faces away from the airbox camera.
export function haloPrint(hoop){
  const xyz=[],uv=[],index=[]
  const around=8,along=64
  for(let i=0;i<=along;i++){
    const u=i/along,t=.205+.59*u
    const p=hoop.getPointAt(t),tangent=hoop.getTangentAt(t)
    const normal=new T.Vector3(0,1.16,.04).sub(p)
    normal.addScaledVector(tangent,-normal.dot(tangent)).normalize()
    const cross=new T.Vector3().crossVectors(tangent,normal)
    for(let j=0;j<=around;j++){
      const v=j/around,a=(v-.5)*1.96
      const q=p.clone().addScaledVector(normal,.03265*Math.cos(a)).addScaledVector(cross,.03265*Math.sin(a))
      xyz.push(q.x,q.y,q.z);uv.push(u,1-v)
      const k=i*(around+1)+j,b=k+around+1
      if(i<along&&j<around)index.push(k,k+1,b,b,k+1,b+1)
    }
  }
  const mesh=new T.BufferGeometry()
  mesh.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  mesh.setIndex(index);mesh.computeVertexNormals()
  return mesh
}

const partners={
  redbull:['Mobil 1','ORACLE','TAG','AT&T','zoom'],
  apex:['VECTOR','RADIAL','APX','TITAN','NOVA'],
  ferrari:['IBM','FERRARI','hp','CEVA','PUMA'],
  mclaren:['Google','McLaren','M','DELL','Cisco'],
  grid:['RADIAL','VECTOR','AAA','NOVA','RACING']
}
export function hoopInk(id){
  return paintedTexture(2048,128,g=>{
    const [l,a,crest,b,r]=partners[id]
    for(const [text,x,w] of [[l,330,247],[a,702,285],[b,1346,262],[r,1718,244]]){
      type(g,text,x,66,w,51,'#ffffff','Arial',text==='ORACLE'?500:800)
    }
    const cx=1024
    if(id==='redbull'){
      g.translate(cx,0)
      g.fillStyle='#fff';g.fill(new Path2D('M-75 6H75V83L0 124L-75 83Z'))
      g.fillStyle='#00574a';g.fillRect(-68,12,136,42)
      type(g,crest,0,34,107,35)
      g.fillStyle='#e12a33';g.fill(new Path2D('M-68 58H68V80L0 116L-68 80Z'))
      type(g,'HEUER',0,76,122,27)
    }else if(id==='apex')wordmark(g,cx,64,219,55)
    else{
      g.fillStyle=id==='ferrari'?'#1479c9':'#121724'
      g.beginPath();g.arc(cx,64,57,0,2*Math.PI);g.fill()
      g.strokeStyle='#fff';g.lineWidth=5;g.stroke()
      type(g,crest,cx,64,89,48,'#fff')
    }
  })
}

// Top-down UVs keep the painted chevrons continuous over the helmet pole.
export function crownInk(id){
  const [base,stripe,accent,num]=({
    apex:['#25242b','#f2ba67','#faf9fa','7'],
    redbull:['#eeeef1','#d62b21','#102153','1'],
    ferrari:['#f0c72b','#9d1526','#261333','44'],
    mclaren:['#121418','#ff7721','#59ccfc','4']
  })[id]
  return paintedTexture(512,512,g=>{
    g.fillStyle=base;g.fillRect(0,0,512,512)
    for(let i=0;i<2;i++){
      g.save()
      if(i){g.translate(512,0);g.scale(-1,1)}
      g.fillStyle=stripe
      g.fill(new Path2D('M254 5L203 120Q92 167 102 286L27 223L56 359L144 480L180 427Q108 267 160 212L237 117Z'))
      g.fillStyle=accent
      g.fill(new Path2D('M160 47L66 98L41 194L83 228Q102 139 167 125L210 30Z M138 302L183 343L216 425L187 409Z'))
      g.restore()
    }
    g.fillStyle=stripe
    g.fill(new Path2D('M256 125L342 214L336 314L256 400L176 314L170 214Z'))
    type(g,num,256,261,num.length===2?141:83,119,'#fff')
  })
}
