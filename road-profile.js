import * as T from 'three'

// A periodic lookup, sampled in metres by every streamed section. RG data:
// lateral offset at the racing line, then the speed drop over the next 32 m.
export function roadProfile(line,speeds){
  const n=2048,data=new Uint8Array(n*2)
  for(let j=0;j<n;j++){
    const i=Math.floor((j+.5)*line.length/n)
    data[j*2]=Math.round(255*Math.max(0,Math.min(1,.5+line[i]/12)))
    data[j*2+1]=Math.round(255*Math.min(1,Math.max(0,speeds[i]-speeds[(i+32)%line.length])/12))
  }
  const tex=new T.DataTexture(data,n,1,T.RGFormat)
  tex.wrapS=T.RepeatWrapping;tex.minFilter=tex.magFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}
