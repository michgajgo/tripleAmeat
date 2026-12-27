// Woods, trees, hedges, lawns and extra building footprints from OpenStreetMap.
// node tools/nature.mjs <course> <overpass "out geom" json> <f1-circuits.geojson>
// Requires uv for the one-off CHM window read; the game never calls a map service.
import {readFileSync,writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const [,,course,extract,circuits]=process.argv
globalThis.localStorage={getItem:()=>course}
const {trackside,length,roadHalf}=await import('../track.js')
const {route,circuit}=await import('../circuit.js')
const {ground}=await import('../verge.js')
if(circuit!==course)throw Error('unknown course '+course)
const root=new URL('../',import.meta.url)
const REACH=340,STEP=6

// Fit the published centreline to the game's route. The two differ by a
// rotation, a scale within 0.2% and a mirrored axis.
const id={spa:'be-1925',monaco:'mc-1929',yas:'ae-2009',suzuka:'jp-1962',silverstone:'gb-1948'}[course]
const line=JSON.parse(readFileSync(circuits)).features.find(f=>f.properties.id===id).geometry.coordinates.slice(0,-1)
const kx=Math.cos(line[0][1]*Math.PI/180)*111320
const flat=(lon,lat)=>[lon*kx,-lat*110950]
const G=line.map(p=>flat(...p)),R=route.map(p=>[p[0],p[1]])
function fit(pairs){
  const n=pairs.length,q=[0,0],r=[0,0]
  for(const [a,b] of pairs){q[0]+=a[0]/n;q[1]+=a[1]/n;r[0]+=b[0]/n;r[1]+=b[1]/n}
  let re=0,im=0,d=0
  for(const [a,b] of pairs){
    const x=a[0]-q[0],y=a[1]-q[1],u=b[0]-r[0],v=b[1]-r[1]
    re+=u*x+v*y;im+=v*x-u*y;d+=x*x+y*y
  }
  re/=d;im/=d
  const project=p=>[re*(p[0]-q[0])-im*(p[1]-q[1])+r[0],im*(p[0]-q[0])+re*(p[1]-q[1])+r[1]]
  project.lonLat=(x,z)=>{
    const a=x-r[0],b=z-r[1],scale=re*re+im*im
    return [(q[0]+(re*a+im*b)/scale)/kx,-(q[1]+(re*b-im*a)/scale)/110950]
  }
  return project
}
const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const nearest=(p,list)=>list.reduce((a,b)=>gap(p,b)<gap(p,a)?b:a)
let best
for(let k=0;k<G.length;k++){
  const n=Math.min(40,R.length),m=fit(Array.from({length:n},(_,i)=>[G[(i+k)%G.length],R[i]]))
  const e=G.reduce((sum,p)=>sum+gap(m(p),nearest(m(p),R)),0)
  if(!best||e<best[0])best=[e,m]
}
let map=best[1]
for(let i=0;i<20;i++){
  const pairs=G.map(p=>[p,nearest(map(p),R)]).filter(([p,r])=>gap(map(p),r)<4)
  map=fit(pairs)
}
const error=Math.max(...G.map(p=>gap(map(p),nearest(map(p),R))))
if(error>1.6)throw Error('centreline mismatch '+error)

const path=Array.from({length:Math.floor(length/4)},(_,i)=>{const p=trackside(i*4);return [p.x,p.z,i*4]})
const cells=new Map()
for(const p of path){
  const key=`${Math.floor(p[0]/60)},${Math.floor(p[1]/60)}`
  if(!cells.has(key))cells.set(key,[]);cells.get(key).push(p)
}
function station(x,z){
  let d=Infinity,s=0
  const a=Math.floor(x/60),b=Math.floor(z/60)
  for(let r=0;r<8;r++){
    for(let i=a-r;i<=a+r;i++)for(let j=b-r;j<=b+r;j++){
      if(Math.max(Math.abs(i-a),Math.abs(j-b))!==r)continue
      for(const p of cells.get(`${i},${j}`)||[]){const v=Math.hypot(p[0]-x,p[1]-z);if(v<d){d=v;s=p[2]}}
    }
    if(d<r*60)break
  }
  return [d,s]
}
const inside=(poly,x,z)=>{
  let on=false
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [a,b]=poly[i],[c,d]=poly[j]
    if(b>z!==d>z&&x<(c-a)*(z-b)/(d-b)+a)on=!on
  }
  return on
}
const area=p=>Math.abs(p.reduce((n,[a,b],i)=>{const [c,d]=p[(i+1)%p.length];return n+a*d-b*c},0))/2
function simplify(p,tolerance){
  if(p.length<4)return p
  const [a,b]=[p[0],p.at(-1)],l=gap(a,b)
  let far=0,at=0
  for(let i=1;i<p.length-1;i++){
    const d=l<.01?gap(p[i],a):Math.abs((b[0]-a[0])*(a[1]-p[i][1])-(a[0]-p[i][0])*(b[1]-a[1]))/l
    if(d>far){far=d;at=i}
  }
  return far<tolerance?[a,b]:[...simplify(p.slice(0,at+1),tolerance).slice(0,-1),...simplify(p.slice(at),tolerance)]
}

// A large boundary is often split into several ways. Chain them end to end.
function join(parts){
  const done=[]
  while(parts.length){
    let p=parts.pop()
    for(let i=0;gap(p[0],p.at(-1))>.5&&i<parts.length;){
      const q=parts[i],k=[[p.at(-1),q[0]],[p.at(-1),q.at(-1)]].findIndex(([a,b])=>gap(a,b)<.5)
      if(k<0){i++;continue}
      p=[...p,...(k?q.toReversed():q).slice(1)];parts.splice(i,1);i=0
    }
    done.push(p)
  }
  return done
}

// 1 mixed, 2 broadleaved, 3 needleleaved, 4 scrub
const leaves={mixed:1,broadleaved:2,needleleaved:3}
const common={spa:1,monaco:1,yas:2,suzuka:1,silverstone:2}[course]
function leafKind(t){
  if(leaves[t.leaf_type])return leaves[t.leaf_type]
  if(/^(Taxus|Picea|Abies|Pinus|Cupressus)\b/.test(t.genus||t.species))return 3
  if(/^(Phoenix|Washingtonia|Arecaceae)\b/.test(t.genus||t.species))return 5
  return t.leaf_cycle==='deciduous'?2:0
}
const woods=[],clearings=[],trees=[],hedges=[],lawns=[],houses=[]
for(const e of JSON.parse(readFileSync(extract)).elements){
  const t=e.tags||{}
  if(e.type==='node'){
    if(t.natural==='tree')trees.push([map(flat(e.lon,e.lat)),leafKind(t)])
    continue
  }
  const rings=e.geometry?[['outer',e.geometry.map(q=>map(flat(q.lon,q.lat)))]]:['outer','inner'].flatMap(role=>
    join((e.members||[]).filter(m=>m.geometry&&(m.role||'outer')===role).map(m=>m.geometry.filter(Boolean).map(q=>map(flat(q.lon,q.lat))))).map(p=>[role,p]))
  for(const [role,p] of rings){
    const closed=p.length>3&&gap(p[0],p.at(-1))<1
    const wood=t.natural==='wood'||t.landuse==='forest'?leaves[t.leaf_type]||common:t.natural==='scrub'||t.landuse==='orchard'?4:0
    if(wood&&closed)(role==='inner'?clearings:woods).push([p,wood])
    else if(t.natural==='tree_row')for(let i=1;i<p.length;i++){
      const n=Math.max(1,Math.round(gap(p[i-1],p[i])/9))
      for(let j=0;j<n;j++)trees.push([[p[i-1][0]+(p[i][0]-p[i-1][0])*j/n,p[i-1][1]+(p[i][1]-p[i-1][1])*j/n],leafKind(t)])
    }else if(t.barrier==='hedge')for(let i=1;i<p.length;i++){
      const n=Math.max(1,Math.round(gap(p[i-1],p[i])/6))
      for(let j=0;j<n;j++)hedges.push([p[i-1][0]+(p[i][0]-p[i-1][0])*j/n,p[i-1][1]+(p[i][1]-p[i-1][1])*j/n])
    }else if(course==='yas'&&closed&&role!=='inner'&&(t.landuse==='grass'||t.landuse==='greenery'))lawns.push(p)
    else if(t.building&&closed&&role!=='inner')houses.push([p,t])
  }
}
// Smaller patches describe the detail inside a larger one.
woods.sort((a,b)=>area(b[0])-area(a[0]))
const box=p=>[Math.min(...p.map(q=>q[0])),Math.min(...p.map(q=>q[1])),Math.max(...p.map(q=>q[0])),Math.max(...p.map(q=>q[1]))]
const layers=[...woods,...clearings.map(([p])=>[p,0])].map(([p,k])=>[p,k,box(p)])
const [x0,z0,x1,z1]=box(path).map((v,i)=>Math.floor((v+(i<2?-REACH:REACH))/STEP)*STEP)
const w=(x1-x0)/STEP,h=(z1-z0)/STEP
let run='',last=-1,count=0
const samples=[]
const flush=()=>{if(count)run+='opqrs'[last]+count.toString(24)}
for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const x=x0+(i+.5)*STEP,z=z0+(j+.5)*STEP
  let k=0
  if(station(x,z)[0]<REACH)for(const [p,kind,b] of layers)if(x>b[0]&&x<b[2]&&z>b[1]&&z<b[3]&&inside(p,x,z))k=kind
  if(k)samples.push(map.lonLat(x,z))
  if(k!==last){flush();last=k;count=0}
  count++
}
flush()
const kept=(list,reach)=>list.map(v=>{const p=Array.isArray(v[0])?v[0]:v;return [Math.round(p[0]),Math.round(p[1]),Array.isArray(v[0])?v[1]:0,...station(...p)]}).filter(v=>v[3]<reach)
const single=kept(trees,course==='monaco'?90:240),row=kept(hedges,260)
// One base-36 digit per occupied cell, followed by one per individual tree.
// A zero preserves the mapped tree but uses the species fallback at runtime.
const queries=[...samples,...single.map(([x,z])=>map.lonLat(x,z))]
const result=spawnSync('uv',['run','-q','--script',fileURLToPath(new URL('./canopy.py',import.meta.url))],{
  input:JSON.stringify(queries),encoding:'utf8',stdio:['pipe','pipe','inherit']
})
if(result.status!==0)throw result.error||Error('Canopy height lookup failed for '+course)
const heights=JSON.parse(result.stdout)
if(heights.length!==queries.length)throw Error('Canopy sample count mismatch')
const crowns=heights.map(v=>Math.min(v,35).toString(36)).join('')
const grass=lawns.map(p=>simplify(p,1.4).slice(0,-1).map(q=>q.map(Math.round))).filter(p=>p.length>2&&area(p)>60&&Math.min(...p.map(q=>station(...q)[0]))<190&&Math.min(...p.map(q=>station(...q)[0]))>roadHalf+12)
writeFileSync(new URL(`nature/${course}.json`,root),JSON.stringify({
  x:x0,z:z0,step:STEP,w,h,woods:run,crowns,
  trees:single.flatMap(([x,z,k,d,s])=>[x,z,k,Math.round(d),s]),
  hedges:row.flatMap(([x,z,,d,s])=>[x,z,Math.round(d),s]),lawns:grass
})+'\n')

// Footprints away from the banks and not already in the hand-checked set.
const file=new URL(`buildings/${course}.json`,root),sites=JSON.parse(readFileSync(file))
let added=0
if(course!=='monaco')for(const [p,t] of houses){
  const poly=simplify(p,.8).slice(0,-1)
  if(poly.length<3||poly.length>26||area(poly)<70)continue
  const near=Math.min(...p.map(q=>station(...q)[0]))
  if(near<62||near>300)continue
  const b=box(poly)
  if(sites.some(([,,q])=>{const c=box(q);return b[0]<c[2]&&b[2]>c[0]&&b[1]<c[3]&&b[3]>c[1]}))continue
  const levels=parseFloat(t.height)||3.4*parseFloat(t['building:levels'])||(area(poly)>1800?10:area(poly)>420?7.5:5.5)
  const base=Math.min(...poly.map(q=>ground(...q)))
  sites.push([+(base-1).toFixed(1),+(Math.min(levels,34)+1).toFixed(1),poly.map(q=>q.map(v=>+v.toFixed(1)))]);added++
}
if(added)writeFileSync(file,JSON.stringify(sites)+'\n')
console.log(course,'fit',error.toFixed(2)+'m','wood cells',samples.length,'canopy',heights.filter(v=>v>0).length+'/'+queries.length,'trees',single.length,'hedge',row.length,'lawns',grass.length,'buildings +'+added)
