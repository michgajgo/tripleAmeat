// Bake a light, continuous landscape for the standalone time trial. No network
// or procedural placement in the player. Laterally mirror Z just like the road.
import {readFileSync} from 'node:fs'
import {circuit,monaco,silverstone,yas} from '../circuit.js'
import {species,treeHeight,woodAt} from '../nature.js'
import {onLand} from '../verge.js'
import {occupiedByBuilding} from '../buildings/index.js'
import {landmarkLot} from '../circuit-architecture.js'

export function bakeGroves(path,roadHalf){
  const map=JSON.parse(readFileSync(new URL(`../nature/${circuit}.json`,import.meta.url)))
  const {x:x0,z:z0}=map, step=map.step*2
  const cols=Math.ceil(map.w/2)+1,rows=Math.ceil(map.h/2)+1
  const elevation=[],plants=[]
  const centre=path.filter((_,i)=>i%2===0)
  const grade=silverstone?.04:monaco?.08:.17
  // Keep every vertex of a cell covering the ribbon below its lower deck,
  // including at Suzuka's crossing. Heights are signed centimetres.
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const x=x0+i*step,z=z0+j*step
    let y=yas?.85:Infinity
    if(!yas)for(const p of centre){
      const d=Math.sqrt((x-p.x)**2+(z+p.z)**2)
      y=Math.min(y,p.y-.55+grade*Math.max(0,d-2.5*step))
    }
    elevation.push(Math.round(100*y))
  }
  // The nearest road sample is at most 1.5 m down the centreline. Keep
  // crowns clear even on the inside of a bend, and skip unplanted cells.
  function distance(x,z){
    let d=Infinity
    for(const p of path)d=Math.min(d,(x-p.x)**2+(z+p.z)**2)
    return Math.sqrt(d)
  }
  const noise=(x,z)=>{const n=Math.sin(x*12.9898+z*78.233)*43758.5453;return n-Math.floor(n)}
  function plant(x,z,h,type,d){
    if(!onLand(x,z)||d<roadHalf+(monaco?3.5:5.8)||silverstone&&d<56||
       occupiedByBuilding({x,z},1)||landmarkLot(x,z))return
    const width=Math.min(d-roadHalf-1,12,type===9?3:type===8?h*.9:h*(type<6?.27:.46))
    // Triples and nested arrays have a high JsonUtility cost. Keep one flat
    // stream: X and mirrored Z in decimetres, height, half-width, atlas index.
    plants.push(Math.round(10*x),Math.round(-10*z),Math.round(h*10),Math.round(width*10),type)
  }
  for(let j=0;j<map.h;j++)for(let i=0;i<map.w;i++){
    const x=x0+(i+.2+.6*noise(i,j))*map.step,z=z0+(j+.2+.6*noise(j,i))*map.step
    const kind=woodAt(x,z)
    if(!kind)continue
    const d=distance(x,z),roll=noise(i+5,j+7)
    if(d<18||noise(i+8,j+3)>(d>220?.06:d>120?.14:d>56?.25:1))continue
    plant(x,z,treeHeight({x,z},kind,roll),kind===4?8:species(kind,roll),d)
  }
  const crowns=map.crowns.slice(-map.trees.length/5)
  for(let i=0;i<map.trees.length;i+=5){
    const [x,z,kind]=map.trees.slice(i,i+3),roll=noise(x,z)
    const palm=kind===5||!kind&&(yas||monaco)
    const h=parseInt(crowns[i/5],36)||(palm?7+roll*3:6+roll*6)
    plant(x,z,Math.max(palm?4:3,h),palm?9:species(kind||2,roll),distance(x,z))
  }
  for(let i=0;i<map.hedges.length;i+=4){
    const [x,z,d]=map.hedges.slice(i,i+3)
    if(d>=56)plant(x,z,2.6+noise(x,z)*1.9,8,d)
  }
  return {x0,z0:-z0,step,cols,rows,elevation,plants}
}
