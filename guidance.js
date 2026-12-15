import * as T from 'three'
import {at,wrap,pitEntry,pitStart,inboundX,pitX} from './track.js'
import {gridLine,line,exitLine} from './trajectory.js'

// One short strip conforms to the road. Only advance the geometry at the
// two-metre track samples; relative speed and colour stay live between them.
const intervals=74
export function makeGuidance(scene){
  const geo=new T.BufferGeometry(),indices=[]
  const pos=new T.BufferAttribute(new Float32Array((intervals+1)*6),3).setUsage(T.DynamicDrawUsage)
  const guide=new T.BufferAttribute(new Float32Array((intervals+1)*8),4).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position',pos);geo.setAttribute('guide',guide)
  for(let i=0;i<intervals*2;i+=2)indices.push(i,i+1,i+3,i,i+3,i+2)
  geo.setIndex(indices)
  const uniforms={start:{value:0},car:{value:0},speed:{value:0}}
  const surface=new T.ShaderMaterial({uniforms,side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:`attribute vec4 guide;varying vec4 track;
      void main(){track=guide;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec4 track;uniform float start,car,speed;
      void main(){
        float ahead=track.y-car;
        float x=abs(track.x);
        float predicted=sqrt(speed*speed+2.*max(ahead,0.)*clamp(12.-speed*.132,.35,10.));
        float excess=predicted-track.z;
        float warning=max(smoothstep(-6.,4.,excess)*smoothstep(.05,.57,track.w),smoothstep(.2,7.,excess));
        vec3 color=mix(vec3(.16,1.,.34),vec3(1.,.88,.095),smoothstep(.03,.46,warning));
        color=mix(color,vec3(1.,.115,.075),smoothstep(.45,.85,warning));
        // 1200 fixed chevrons per lap, including across the circuit seam.
        float period=7004./1200.;
        float s=start+track.y+x*1.34;
        float y=abs(mod(s+period*.5,period)-period*.5);
        float edge=max(x-1.025,y-.61);
        float aa=clamp(fwidth(s)*.5,.035,.72);
        float body=1.-smoothstep(-aa,aa,edge);
        float glow=1.-smoothstep(.0,.58,edge);
        float fade=smoothstep(1.5,4.3,ahead)*(1.-smoothstep(53.,139.,ahead));
        gl_FragColor=vec4(color+vec3(.09*body),fade*(.67*body+.24*glow));
      }`})
  const mesh=new T.Mesh(geo,surface);mesh.frustumCulled=false;mesh.renderOrder=-1;scene.add(mesh)
  let cached='',lastPlan
  return (c,enabled)=>{
    mesh.visible=enabled&&c.gear>0
    if(!mesh.visible)return
    const start=Math.floor(c.s/2)*2
    uniforms.start.value=start;uniforms.car.value=c.s-start;uniforms.speed.value=c.speed
    const approaching=c.requested&&c.s<pitEntry&&c.s>pitEntry-160
    const key=`${start}/${c.launch}/${approaching}/${c.pit}/${c.inbound}/${c.joining}`
    if(key===cached&&c.limit===lastPlan)return
    cached=key;lastPlan=c.limit
    for(let j=0;j<=intervals;j++){
      const distance=j*2,s=wrap(start+distance)
      let x=gridLine(s,c.launch),speed=c.limit[s],fall=(speed-c.limit[wrap(s+10)])/3
      if(c.inbound||approaching&&s>=pitEntry){
        x=inboundX(s,c.inbound?c.origin:line[pitEntry],c.inbound?c.entrySlope:0)
        speed=Math.min(100/3.6,Math.sqrt(16*Math.max(0,pitStart-s)));fall=s>pitStart-50?1:0
        if(s>=pitStart){geo.setDrawRange(0,Math.max(0,j-1)*6);break}
      }else if(c.pit||c.joining){
        x=s<380&&s>=82?exitLine(s):pitX(s)
        if(s>=pitStart||s<82){speed=100/3.6;fall=0}
      }
      for(let k=0;k<2;k++){
        const lateral=k?1.67:-1.67,p=at(s,x+lateral,.034)
        pos.setXYZ(j*2+k,p.x,p.y,p.z);guide.setXYZW(j*2+k,lateral,distance,speed,fall)
      }
      if(j===intervals)geo.setDrawRange(0,j*6)
    }
    pos.needsUpdate=true;guide.needsUpdate=true
  }
}
