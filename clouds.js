import * as T from 'three'

// One sheet of cloud, read by the sky, the ground under it, the sea and the
// car. The lattice lives in a small texture because a float hash rounds
// differently on every GPU, and the shade on the road has to match the cloud
// that is actually in front of the sun.
const SIZE=64,HEIGHT=520,SPREAD=.62
const lattice=new Uint8Array(SIZE*SIZE)
for(let i=0,seed=0x2f6e2b1;i<lattice.length;i++){
  seed=Math.imul(seed^seed>>>15,seed|1);seed^=seed+Math.imul(seed^seed>>>7,seed|61)
  lattice[i]=(seed^seed>>>14)>>>24;seed=seed+0x6d2b79f5|0
}
const texture=new T.DataTexture(lattice,SIZE,SIZE,T.RedFormat)
texture.needsUpdate=true
export const cloudUniforms={cloudLattice:{value:texture},cloudWind:{value:new T.Vector2()},cloudSun:{value:new T.Vector2()},
  cloudEdge:{value:new T.Vector2(1,2)},cloudDim:{value:0}}

export const cloudPattern=`
uniform sampler2D cloudLattice;
uniform vec2 cloudWind,cloudSun,cloudEdge;
uniform float cloudDim;
float cloudNoise(vec2 p){
  ivec2 i=ivec2(floor(p));vec2 f=fract(p);f=f*f*(3.-2.*f);
  float a=texelFetch(cloudLattice,i&63,0).r,b=texelFetch(cloudLattice,(i+ivec2(1,0))&63,0).r;
  float c=texelFetch(cloudLattice,(i+ivec2(0,1))&63,0).r,d=texelFetch(cloudLattice,(i+1)&63,0).r;
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
float cloudLow(vec2 p){return (cloudNoise(p)+.5*cloudNoise(mat2(.8,.6,-.6,.8)*p*2.03+vec2(1.7,9.2)))*.6667;}
// 0 in the sun, 1 where a cloud stands between this point and the sun.
float cloudShade(vec2 ground){
  if(cloudDim<=0.)return 0.;
  return cloudDim*smoothstep(cloudEdge.x,cloudEdge.y,cloudLow(ground*${(SPREAD/HEIGHT).toFixed(7)}+cloudSun)*.84+.17);
}`
export const cloudHeight=HEIGHT,cloudSpread=SPREAD

const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
function noise(x,y){
  const i=Math.floor(x),j=Math.floor(y),ease=t=>t*t*(3-2*t),u=ease(x-i),v=ease(y-j)
  const at=(a,b)=>lattice[(b&63)*SIZE+(a&63)]/255,mix=(a,b,t)=>a+(b-a)*t
  return mix(mix(at(i,j),at(i+1,j),u),mix(at(i,j+1),at(i+1,j+1),u),v)
}
export const cloudCover=cloud=>[.831-.563*cloud,1.015-.524*cloud]

let elapsed=0,travel=0
export function moveClouds(env,dt,reduced=false){
  elapsed+=dt
  // Integrate velocity, not elapsed time times the *current* wind. A late
  // weather transition must not teleport the sky.
  travel+=dt*env.wind*(1+.12*Math.sin(elapsed*.63))
  const u=cloudUniforms,[x,y,z]=env.sunDir,low=Math.max(y,.12)+.105
  if(reduced)u.cloudWind.value.set(0,0)
  else u.cloudWind.value.set(travel*.0068,travel*.0021+elapsed*.0009)
  u.cloudSun.value.set(x/low*SPREAD,z/low*SPREAD).sub(u.cloudWind.value)
  u.cloudEdge.value.fromArray(cloudCover(env.cloud))
  // A closed sky has no edges to show. Its loss of light is already in the
  // shared conditions.
  u.cloudDim.value=Math.min(1,4.2*env.cloud*(1-env.cloud))*smooth(.05,.35,env.sunPower)
}
export function cloudShade(x,z){
  const {cloudSun:{value:sun},cloudEdge:{value:edge},cloudDim:{value:dim}}=cloudUniforms
  if(dim<=0)return 0
  const px=x*SPREAD/HEIGHT+sun.x,py=z*SPREAD/HEIGHT+sun.y
  const low=(noise(px,py)+.5*noise((.8*px-.6*py)*2.03+1.7,(.6*px+.8*py)*2.03+9.2))*.6667
  return dim*smooth(edge.x,edge.y,low*.84+.17)
}
