// Road UVs are lateral offset and distance along the lap, both in metres.
// Sample the same water at the tyre's point of contact as in the road shader.
export const waterField=`
float hash21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise2(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  float a=hash21(i),b=hash21(i+vec2(1.,0.)),c=hash21(i+vec2(0.,1.)),d=hash21(i+vec2(1.,1.));
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
float puddleField(vec2 p){
  return (noise2(p*.19)+.55*noise2(p*.47+vec2(7.3,2.1))+.3*noise2(p*1.35+vec2(2.1,5.7)))/1.85;
}
float standingWater(float field,float wet){
  // Only the depressions fill. Keep patches separated even at full saturation.
  float edge=.70-.13*wet;
  return smoothstep(edge,edge+.075,field)*smoothstep(.13,.65,wet);
}`
