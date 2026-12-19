import * as T from 'three'

// Tileable 2/2 twill height derivatives, encoded as tangent-space normals.
// Average mips converge to the flat normal, including at grazing incidence.
export function twill(u,v){
  const n=128,data=new Uint8Array(n*n*4)
  const height=(x,y)=>{
    const warp=((x>>3)+(y>>3))&3
    const thread=warp<2?x:y
    return Math.sin(Math.PI*((thread&7)+.5)/8)**2*(warp<2?.85:1)
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const dx=height(x-1,y)-height(x+1,y),dy=height(x,y-1)-height(x,y+1)
    const i=4*(y*n+x),s=127/Math.hypot(dx,dy,2)
    data[i]=128+s*dx;data[i+1]=128+s*dy;data[i+2]=128+2*s;data[i+3]=255
  }
  const tex=new T.DataTexture(data,n,n)
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(u,v)
  tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter
  tex.magFilter=T.LinearFilter;tex.anisotropy=4;tex.needsUpdate=true
  return tex
}
