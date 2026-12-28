import {Vector3} from 'three'

// Pack a common phase into the integer part of the atlas row. Both crossed
// planes then bend together, while the tips can flutter independently.
export function treeCards(quad,p,h,w,angle,type,tint,shade,bands=3,bush=false){
  const u=type/8,phase=2*(Math.abs(Math.round(p.x*3.11+p.z*2.23))%127+(bush?128:0))
  const base=bush?.36:0
  const faces=bands>=3&&!bush?3:2
  for(let face=0;face<faces;face++){
    const a=angle+face*Math.PI/faces
    const dx=w*Math.cos(a),dz=w*Math.sin(a)
    const point=(n,t)=>new Vector3(p.x+n*dx,p.y+t*h,p.z+n*dz)
    const tone=t=>shade*(.76+.24*t)*(.95+.06*Math.cos(a*2))
    for(let i=0;i<bands;i++){
      const lo=i/bands,hi=(i+1)/bands
      quad(point(-1,lo),point(1,lo),point(1,hi),point(-1,hi),5,tint,
        u+.001,phase+base+(.998-base)*lo,u+.124,phase+base+(.998-base)*hi,tone(lo),tone(hi))
    }
  }
}

// One displacement function for colour, depth and shadow draws. Use a
// travelling gust over the whole grove, with less excursion in heavy rain.
export const windVertex=`
uniform float uTime,uWind,uRain;
vec2 breeze(vec3 origin){
  float phase=dot(origin.xz,vec2(.0081,.0043))-uTime*.71;
  float crosswind=.24*sin(uTime*.32+phase*.37)+.09*sin(phase*1.94);
  return vec2(.879,.476)+vec2(-.476,.879)*crosswind;
}
vec3 windShift(vec3 origin,float id,vec2 p){
  if(id==36.){
    float f=p.x*8.-uTime*5.+.22*origin.z;
    origin.xz+=breeze(origin)*p.x*(.13+.18*uWind)*sin(f+p.y*.53);
    origin.y+=.067*p.x*cos(.79*f-p.y);
  }
  if(id==5.||id==34.){
    float h=mod(p.y,2.),seed=floor(p.y*.5);
    if(seed>=128.)h=clamp((h-.361)/.637,0.,1.);
    if(h<=.001)return origin;
    vec2 flow=breeze(origin);
    float gust=dot(origin.xz,vec2(.031,.017))-uTime*1.38;
    float push=.76+.23*sin(gust)+.14*sin(.49*gust+.7);
    float trunk=.29*push+.23*sin(gust+.64*sin(seed));
    float limb=sin(2.56*uTime+seed+.43*origin.y+gust*.38);
    float flutter=sin(6.2*uTime+seed+dot(origin.xz,vec2(.74,.83)));
    float sail=id==34.?p.x:1.;
    float response=(.35+uWind*1.24)*(1.-.19*uRain);
    // Outermost twigs bend separately while the trunk remains rooted.
    float crown=id==5.?abs(fract(p.x*8.)*2.-1.):0.;
    flutter+=crown*.77*sin(seed*.57+gust*1.91+uTime*7.2);
    float bend=h*h*(trunk+sail*(.128*limb+.046*h*flutter));
    origin.xz+=response*(flow*bend+vec2(-flow.y,flow.x)*(.062*h*h*sail*limb));
    origin.y+=response*h*h*sail*(.031*flutter-.046*abs(bend));
  }else if(id>=30.&&id<=32.){
    origin.y+=(.038+.045*uWind)*sin(p.x+uTime*1.46)+.02*sin(p.x*2.1+uTime*.71);
  }else if(id==28.){
    float reach=p.x,phase=origin.x*.18+origin.z*.19+reach*7.-uTime*(3.5+uWind*5.);
    float wetWeight=1.-uRain*.57;
    origin.xz+=breeze(origin)*reach*(.08+.22*uWind)*wetWeight*sin(phase);
    origin.y+=reach*(.06*sin(phase+reach)-.21*uRain-.08*(1.-uWind));
  }
  return origin;
}`

// A tapered trunk and two ranks of folded fronds. At the crown the frond
// roots and top ring have the same wind weight, so there is no moving gap.
function trunkHeight(height,fallback){return height?Math.max(3.4,Math.min(16,height-.8)):fallback}
export function palm(quad,base,seed,scale=1,height=0){
  const tilt=seed*2.4,h=trunkHeight(height,(6.8+1.1*Math.sin(seed*.54))*scale),phase=2*(Math.abs(seed)%127)
  const axis=t=>base.clone().add(new Vector3(.41*t*t*Math.cos(tilt),t*h,.41*t*t*Math.sin(tilt)))
  const ring=(j,t)=>{
    const a=j*Math.PI/3,r=.24-.115*t
    return axis(t).add(new Vector3(Math.cos(a)*r,0,Math.sin(a)*r))
  }
  for(let j=0;j<6;j++)for(let n=0;n<3;n++){
    const t=n/3,T=(n+1)/3
    quad(ring(j,t),ring(j+1,t),ring(j+1,T),ring(j,T),34,0x986d47,0,phase+t,0,phase+T,.88,1)
  }
  const crown=axis(1)
  for(let i=0;i<13;i++){
    const a=tilt+i*2.4,c=Math.cos(a),s=Math.sin(a)
    const droop=1.45+.4*(i%3)+.32*Math.sin(i+seed)
    const length=(2.3+.43*(i%3)+.24*Math.cos(i*5+seed))*Math.min(1,h/5.5)
    const point=(t,edge)=>{
      const reach=length*t,width=.38*Math.sin(t*Math.PI)*edge
      const rise=t*(2.4-.34*(i%3)-t*droop)-Math.abs(width)*.57
      return new Vector3(crown.x+c*reach-s*width,crown.y+rise,crown.z+s*reach+c*width)
    }
    const tint=[0x638c46,0x437442,0x517b38][i%3]
    for(let k=0;k<4;k++){
      const t=k/4,T=(k+1)/4
      for(const edge of [-1,1]){
        quad(point(t,0),point(T,0),point(T,edge),point(t,edge),34,tint,t,phase+1,T,phase+1,1.12,.8)
      }
    }
  }
}

// Eight folded fronds on a plain trunk, for avenues beyond the circuit fence.
export function farPalm(quad,base,seed,height=0){
  const h=trunkHeight(height,8.6+1.6*Math.sin(seed*.54)),phase=2*(seed%127),tilt=seed*2.4
  const point=(x,y,z)=>new Vector3(base.x+x,base.y+y,base.z+z)
  for(let j=0;j<2;j++){
    const x=.24*Math.cos(j*1.571),z=.24*Math.sin(j*1.571)
    quad(point(-x,0,-z),point(x,0,z),point(x*.6,h,z*.6),point(-x*.6,h,-z*.6),34,0x86654a,0,phase,0,phase+1,.88,1)
  }
  for(let i=0;i<8;i++){
    const a=tilt+i*.785,c=Math.cos(a),s=Math.sin(a),l=(2.9+.5*(i%3))*Math.min(1,h/5.5),drop=.5+1.1*(i%2)
    const tint=[0x638c46,0x437442,0x517b38][i%3]
    quad(point(0,h,0),point(c*l*.55-s*.5,h+.75,s*l*.55+c*.5),point(c*l,h-drop,s*l),point(c*l*.55+s*.5,h+.75,s*l*.55-c*.5),34,tint,0,phase+1,1,phase+1,1.1,.82)
  }
}
