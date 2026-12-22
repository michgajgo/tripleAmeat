import * as T from 'three'

// Pixel footprint of the 2 m track width. Hysteresis prevents detail thrash
// on successive frames of a close pass. Damage must not reattach at distance.
const edges=[102,29,11]
export function detailLevel(previous,pixels,damaged){
  let level=previous
  while(level<3&&pixels<edges[level]*.91)level++
  while(level>0&&pixels>edges[level-1]*1.09)level--
  return damaged?Math.min(1,level):level
}

export async function loadFormula(){
  try{
    const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js')
    const {MeshoptDecoder}=await import('three/addons/libs/meshopt_decoder.module.js')
    const url=new URL('./art/formula-apex.glb',import.meta.url)
    const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url.href)
    for(const name of ['Hub0','Hub1','Hub2','Hub3','Aero','Paint','FrontWing','RearWing','RainLight','Flap']){
      if(!scene.getObjectByName(name)?.geometry?.attributes.color)throw Error('Incomplete formula mesh')
    }
    return scene
  }catch{return null}
}

export function middleRig(source,team,lamp){
  const model=source.clone(true),paint=model.getObjectByName('Paint')
  paint.material=paint.material.clone()
  paint.material.color=team.color
  const light=model.getObjectByName('RainLight')
  light.material=lamp
  const flap=model.getObjectByName('Flap'),front=model.getObjectByName('FrontWing'),rear=model.getObjectByName('RearWing')
  rear.attach(flap)
  const hubs=Array.from({length:4},(_,i)=>model.getObjectByName('Hub'+i))
  model.traverse(o=>{if(o.isMesh)o.receiveShadow=true})
  function pose(spin,steer,angle,damage,lift,out){
    model.position.y=lift
    front.visible=!(damage&16);rear.visible=!(damage&32)
    front.rotation.z=((damage>>10)&15)*.008
    rear.rotation.z=-((damage>>14)&15)*.013
    flap.rotation.x=angle
    for(let i=0;i<4;i++){
      const wheel=hubs[i],flat=damage&(64<<i)
      wheel.visible=!(damage&(1<<i))
      wheel.position.x=(i%2?1:-1)*((i<2?.839:.789)+out)
      wheel.position.y=flat?.282:.365
      wheel.scale.set(1,flat?.77:1,flat?.77:1)
      wheel.rotation.set(spin,i<2?-steer*.34:0,0,'YXZ')
    }
  }
  return {model,pose,dispose:()=>paint.material.dispose()}
}

// Very distant silhouettes retain the rear plane and gaps beside the nose.
export function horizonGeometry(){
  const geo=new T.BufferGeometry(),v=[],idx=[]
  function block(x,y,z,w,h,d){
    const base=v.length/3
    for(const dz of [-1,1])for(const dy of [-1,1])for(const dx of [-1,1])
      v.push(x+dx*w/2,y+dy*h/2,z+dz*d/2)
    for(const i of [0,2,1,1,2,3,4,5,6,5,7,6,0,1,4,1,5,4,2,6,3,6,7,3,0,4,2,2,4,6,1,3,5,3,7,5])idx.push(base+i)
  }
  block(0,.34,-.24,.53,.42,4.49)
  block(0,.35,.17,1.58,.44,1.83)
  block(0,.8,.45,.36,.56,.85)
  block(0,.16,-2.45,1.92,.15,.5)
  block(0,.8,2.06,1.22,.32,.44)
  for(const side of [-1,1])for(const z of [-1.54,1.58])block(side*.81,.35,z,.38,.7,.64)
  geo.setAttribute('position',new T.Float32BufferAttribute(v,3))
  geo.setIndex(idx);geo.computeVertexNormals()
  return geo
}
