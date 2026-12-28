// Optional 2K track surfaces. Vite fingerprints each file separately. Only
// the high tier requests them, sequentially, without blocking a new grid.
const maps=[
  ['asphalt',new URL('./TripleAmeat-Unity/Assets/Resources/aerial_asphalt_01.jpg',import.meta.url).href],
  ['grass',new URL('./TripleAmeat-Unity/Assets/Resources/grass_ground.jpg',import.meta.url).href],
  ['sand',new URL('./TripleAmeat-Unity/Assets/Resources/gravelly_sand.jpg',import.meta.url).href],
  ['concrete',new URL('./TripleAmeat-Unity/Assets/Resources/concrete_wall_004.jpg',import.meta.url).href],
  ['pitSurface',new URL('./TripleAmeat-Unity/Assets/Resources/asphalt_pit_lane.jpg',import.meta.url).href]
]
export function trackDetail(uniforms,load,dirty){
  const defaultMaps=maps.map(([name])=>uniforms[name].value)
  let generation=0,active=false
  return async enabled=>{
    if(active===enabled)return
    active=enabled
    const version=++generation
    const flags=uniforms.detailMaps.value
    if(!enabled){
      maps.forEach(([key],i)=>{
        const binding=uniforms[key]
        if(binding.value!==defaultMaps[i])binding.value.dispose()
        binding.value=defaultMaps[i]
      })
      flags.set(0,0,0);dirty()
      return
    }
    for(const [i,[key,path]] of maps.entries()){
      let tex
      try{tex=await load(path)}catch{
        if(version!==generation)return
        continue
      }
      if(version!==generation){tex.dispose();return}
      const small=defaultMaps[i]
      tex.wrapS=small.wrapS;tex.wrapT=small.wrapT
      tex.anisotropy=small.anisotropy;tex.colorSpace=small.colorSpace
      uniforms[key].value=tex
      if(key==='grass')flags.x=1
      if(key==='concrete')flags.y=1
      if(key==='pitSurface')flags.z=1
      dirty()
    }
  }
}
