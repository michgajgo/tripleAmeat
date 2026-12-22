// A partial/older structured clone must not be transferred to the renderer.
export function cachedSection(record,revision){
  if(record?.revision!==revision||!record.mesh)return null
  const mesh=record.mesh,{position,uv,tint,layer,index,offsets}=mesh,n=layer?.length
  if(!n||!(layer instanceof Float32Array)||!(position instanceof Float32Array)||position.length!==3*n||
    !(uv instanceof Float32Array)||uv.length!==2*n||!(tint instanceof Float32Array)||tint.length!==3*n||
    !(index instanceof Uint16Array||index instanceof Uint32Array)||!index.length||index.length%3||
    !(offsets instanceof Uint32Array)||offsets.length<2||offsets.at(-1)!==index.length)return null
  for(let i=1;i<offsets.length;i++)if(offsets[i]<offsets[i-1]||offsets[i]%3)return null
  const fields=[position,uv,tint,layer,index,offsets]
  if(new Set(fields.map(a=>a.buffer)).size!==6)return null
  return {position,uv,tint,layer,index,offsets}
}
