import * as T from 'three'
import {at, bend, wrap, length, runoff, nearRoad} from './track.js'

function signs(){
  const c=document.createElement('canvas');c.width=2048;c.height=1024
  const ctx=c.getContext('2d')
  ctx.fillStyle='#171d26';ctx.fillRect(0,0,2048,1024)
  ctx.fillStyle='#fdfdfd';ctx.textAlign='center';ctx.font='italic 900 138px Arial, sans-serif'
  ctx.fillText('CIRCUIT DE SPA',1024,166)
  ctx.fillStyle='#e92031';ctx.fillRect(0,236,2048,20);ctx.fillRect(0,256,2048,256)
  ctx.fillStyle='#fff';ctx.font='italic 900 166px Arial';ctx.fillText('TRIPLE A     ///     RACING',1024,445)
  ctx.fillRect(0,512,2048,256);ctx.fillStyle='#131820';ctx.font='bold 168px Arial'
  ;['150','100','50','❯❯'].forEach((s,i)=>ctx.fillText(s,256+512*i,703))
  ctx.fillStyle='#aeb6be';ctx.fillRect(0,768,2048,256)
  for(let i=0;i<8;i++){
    let x=i*256;ctx.fillStyle='#222834';ctx.fillRect(x+13,790,230,230)
    ctx.fillStyle='#d7dce0';ctx.font='bold 25px Arial';ctx.fillText(String(i+1).padStart(2,'0'),x+128,819)
    const grad=ctx.createLinearGradient(0,821,0,1024);grad.addColorStop(0,'#727a81');grad.addColorStop(1,'#222634');ctx.fillStyle=grad;ctx.fillRect(x+20,828,216,196)
    ctx.fillStyle='#242830';for(let y=830;y<1024;y+=9)ctx.fillRect(x+20,y,216,2)
  }
  const t=new T.CanvasTexture(c);t.wrapS=T.RepeatWrapping;return t
}

// All trackside surfaces in one shader. UVs for roads and grass use metres, not chunk indices.
const vert=`
attribute vec3 tint;
attribute float layer;
varying vec3 world, tone;
varying vec2 coord;
varying float kind;
void main(){world=position; tone=tint; coord=uv; kind=layer;
  gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0);}`
const frag=`
uniform sampler2D asphalt,grass,sand,trees,labels;
uniform float haze;
varying vec3 world, tone;
varying vec2 coord;
varying float kind;
void main(){
  vec3 eye=world-cameraPosition; float dist=length(eye); vec3 dir=normalize(eye);
  vec3 col=tone; vec2 p=coord; float sun=max(0.,dot(dir,normalize(vec3(.55,.29,-.8))));
  int id=int(kind+.5);
  if(id==1){
    float tex=texture2D(asphalt,p/10.).r;
    float grit=texture2D(asphalt,p/1.6).r;
    float rubber=smoothstep(.18,1.8,abs(abs(p.x+sin(p.y*.037)*1.25)-1.15));
    col*= (.75*tex+.48*grit)*mix(.79,1.,rubber);
    float glint=pow(max(0.,dot(reflect(dir,vec3(0.,1.,0.)),normalize(vec3(.55,.29,-.8)))),8.);
    col+=vec3(1.,.89,.75)*glint*(.04+grit*.24)+vec3(.04,.05,.065)*(1.-abs(dir.y));
    if(abs(p.x)>5.98) col=vec3(.93,.93,.88)*tone*(.83+grit*.48);
  } else if(id==2){
    col*=texture2D(grass,p/5.).rgb*(1.07+.16*sin(p.x*1.4)+.15*sin(p.y*.3));
  } else if(id==3){col*=texture2D(sand,p/5.).rgb;}
  else if(id==4){
    vec2 wire=abs(fract(vec2(p.x+p.y,p.x-p.y)*5.2)-.5);
    if(min(wire.x,wire.y)>.035 || dist>49.) discard;
    col=mix(col,vec3(.55,.59,.6),smoothstep(7.,70.,dist));
  } else if(id==5){
    vec4 t=texture2D(trees,p);if(t.a<.4)discard;
    col*=t.rgb*(.64+.53*p.y);
  } else if(id==6){col*=texture2D(labels,p).rgb;}
  else if(id==7){float w=sin(p.y*24.);
    col*=.81+.23*w+.22*pow(abs(w),6.)+.13*sun;}
  else if(id==8){col*=.65+.35*fract(p.y)+.13*sin(p.x*1.65);if(fract(p.x*.53)<.055)col=vec3(.12);}
  else if(id==9){col*=.86+.3*texture2D(asphalt,p*.38).r;}
  float fog=1.-exp(-dist*dist*haze);
  col=mix(col,vec3(.74,.813,.87)+vec3(.2,.12,.06)*pow(sun,5.),fog);
  col+=vec3(1.,.76,.5)*pow(sun,25.)*.09;
  gl_FragColor=vec4(col,1.);
}`

export function chunk(start,end){
  const pos=[],uv=[],tint=[],layer=[],index=[],offsets=[]
  let seed=start+51
  function rand(){seed=seed*16807%2147483647;return seed/2147483647}
  function quad(a,b,c,d,id,color=0xffffff,u=0,v=0,U=1,V=1,shade=1,shade2=shade){
    const base=layer.length, r=(color>>16)/255,g=(color>>8&255)/255,f=(color&255)/255
    for(const pt of [a,b,c,d]){pos.push(pt.x,pt.y,pt.z);layer.push(id)}
    for(const l of [shade,shade,shade2,shade2]) tint.push(r*l,g*l,f*l)
    uv.push(u,v,U,v,U,V,u,V);index.push(base,base+1,base+2,base,base+2,base+3)
  }
  function strip(s,t,x,X,y,Y,id,col,l=1,m=l){
    quad(at(s,x,y),at(s,X,Y),at(t,X,Y),at(t,x,y),id,col,x,s,X,t,l,m)
  }
  function wall(s,t,x,y,Y,id,col,u=s,v=y,U=t,V=Y){
    quad(at(s,x,y),at(t,x,y),at(t,x,Y),at(s,x,Y),id,col,u,v,U,V)
  }
  function across(s,x,X,y,Y,id,col,u=0,v=0,U=1,V=1){
    quad(at(s,x,y),at(s,X,y),at(s,X,Y),at(s,x,Y),id,col,u,v,U,V)
  }
  function light(s,x){
    const n=s+.64*x
    const shadow=.5*Math.sin(n*.4)+.25*Math.sin(n*1.07)+.35*Math.sin(n*.08)
    return .94+.05*Math.cos(n*.055)-(s>330&&s<6500&&shadow>.31?.24:0)
  }
  for(let s=start;s<end;s+=2){
    offsets.push(index.length)
    const t=s+2,turn=Math.abs(bend[s])>.0023, pit=s>=6730||s<152
    const L=light(s,0),R=light(t,0)
    strip(s,t,-6.17,6.17,0,0,1,0xe1e2e6,L,R)
    if(s===0){for(let j=0;j<24;j++)strip(s,s+1,j*.5-6,j*.5-5.5,.012,.012,0,j%2?0xffffff:0x232328)}
    if(s>6770&&s%8===0){const x=s%16===0?-2.85:2.85
      strip(s,s+.14,x-1.4,x+1.4,.018,.018,0,0xeeeeee)
      for(const p of [x-1.4,x+1.4])strip(s-.8,s,p,p+.08,.015,.015,0,0xeeeeee)
    }
    for(const side of [-1,1]){
      const a=side, sand=runoff(s)&&!pit
      strip(s,t,a*6.17,a*7.18,0,turn?.065:0,9,turn?(s%4?0xf5c229:0xe2212f):0x397c60,L,R)
      strip(s,t,a*7.18,a*8.1,turn?.065:0,0,9,turn?0x318768:0x397c60,L,R)
      strip(s,t,a*8.1,a*14,0,.03,sand?3:2,sand?0xfff5e3:0xcaf495,L,R)
      strip(s,t,a*14,a*25,.03,1.2,2,0xb9d580)
      if(!nearRoad(at(s,a*39),24))strip(s,t,a*25,a*56,1.2,8.5,2,0x91b675)
      const x=a*13.5, barrier=pit||turn||sand
      if(barrier){
        wall(s,t,x,0,1.12,9,pit?0xd1d1cb:(s%12<6?0xe12431:0xfed12a))
        strip(s,t,x,x+a*.46,1.12,1.12,0,pit?0xffffff:0xc5b79d)
      }else wall(s,t,x,.05,.93,7,0xa8b1bf)
      wall(s,t,x+a*.13,.91,4.15,4,0x373f46)
      wall(s,t,x+a*.13,4.12,4.18,0,0x606775)
      if(s%4===0){wall(s,s+.135,x+a*.08,0,4.25,0,0x727a7b);across(s,x,x+.13,.1,4.27,0,0x3e4348)}
      if(pit){
        if(a>0){
          wall(s,t,18,0,4.2,6,0xffffff,s/48,0,t/48,.249)
          wall(s,t,18,4.2,12,8,0x627d93)
          for(const y of [4.2,8.1,12]){strip(s,t,15,24,y,y,0,0x43474b);wall(s,t,15,y,y+.52,0,0xd2d5db)}
          if(s%6===0)wall(s,s+.34,15,0,12,0,0x919597)
        }else{
          for(let j=0;j<8;j++){
            wall(s,t,-15-j,1+j*.62,1.62+j*.62,0,j%3?0x696f75:0xa41c2e)
            strip(s,t,-15-j,-16-j,1.62+j*.62,1.62+j*.62,0,0xb9bec5)
          }
          wall(s,t,-23,5,10,8,0x394251);strip(s,t,-12,-24,10.7,9.6,0,0x3e4148);wall(s,t,-12,10.7,11.2,0,0xd8dbdd)
          if(s%8===0)wall(s,s+.3,-16,1,10.4,0,0x939599)
        }
      }
      if(s%4===0){
        for(let j=0;j<3;j++){
          const dist=(pit?31:21)+j*10+rand()*8, p=at(s+rand()*4,a*dist,(dist-20)*.21-2.3)
          if(nearRoad(p,20))continue
          const h=13+rand()*14+j*3,w=h*(.19+rand()*.105),r=rand()*Math.PI, u=Math.floor(rand()*4)/4
          const shade=.68+rand()*.59
          for(const angle of [r,r+Math.PI/2]){
            const dx=w*Math.cos(angle),dz=w*Math.sin(angle)
            const vertex=(n,l)=>new T.Vector3(p.x+n*dx,p.y+l,p.z+n*dz)
            quad(vertex(-1,0),vertex(1,0),vertex(1,h),vertex(-1,h),5,0xd8faff,u+.001,0,u+.249,1,shade)
          }
        }
      }
    }
    if([76,824,2010,3380,4690,6220].includes(s)){
      across(s,-14,14,5.8,9.3,6,0xffffff,0,s===76?.75:.50,1,s===76?1:.749)
      for(const x of [-12,12])across(s,x-.35,x+.35,0,6,0,0x535963)
      strip(s+3,s+6,-6,6,.019,.019,1,0x91949b)
    }
    for(const corner of [234,2218,2848,3670,4320,4830,6570]){
      const n=(150-corner+s)/50
      if(n>=0&&n<3&&Number.isInteger(n))across(s,-9.6,-7,.25,1.65,6,0xffffff,n/4,.251,n/4+.25,.499)
    }
  }
  offsets.push(index.length)
  return {position:new Float32Array(pos),uv:new Float32Array(uv),tint:new Float32Array(tint),layer:new Float32Array(layer),index:new Uint16Array(index),offsets:new Uint32Array(offsets)}
}

export async function landscape(scene,worker,software){
  const loader=new T.TextureLoader()
  const [road,grass,sand,trees,sky]=await Promise.all(['road','grass','sand','forest','sky'].map(n=>loader.loadAsync('/'+n+'.webp')))
  for(const tex of [road,grass,sand]){tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=software?1:4}
  sky.mapping=T.EquirectangularReflectionMapping;sky.colorSpace=T.SRGBColorSpace;scene.background=sky;scene.environment=sky
  const mat=new T.ShaderMaterial({vertexShader:vert,fragmentShader:frag,side:T.DoubleSide,uniforms:{asphalt:{value:road},grass:{value:grass},sand:{value:sand},trees:{value:trees},labels:{value:signs()},haze:{value:.0000041}}})
  const chunks=new Map(),pending=new Set()
  let wanted=new Set(),ready
  const initial=new Promise(done=>ready=done)
  worker.onmessage=({data:{n,attributes}})=>{
    pending.delete(n)
    if(!wanted.has(n))return
    const geo=new T.BufferGeometry()
    for(const name of ['position','uv','tint','layer'])geo.setAttribute(name,new T.BufferAttribute(attributes[name],name==='uv'?2:name==='layer'?1:3))
    geo.setIndex(new T.BufferAttribute(attributes.index,1));geo.computeBoundingSphere()
    const obj=new T.Mesh(geo,mat);obj.userData.offsets=attributes.offsets;chunks.set(n,obj);scene.add(obj)
    if(chunks.has(0)&&chunks.has(1)&&chunks.has(34))ready()
  }
  let last=-1
  // Keep only the local section and a look-ahead buffer resident on the GPU.
  function update(s,far){
    const base=Math.min(34,Math.floor(wrap(s)/200)),key=base*10+far
    const distance=far===2?226:far===3?395:736
    mat.uniforms.haze.value=2.25/(distance*distance)
    for(const [n,obj] of chunks){
      const delta=wrap(n*200-s+3502)-3502, offsets=obj.userData.offsets
      const start=Math.max(0,Math.floor((-delta-18)/2)),end=Math.min(offsets.length-1,Math.ceil((distance-delta)/2))
      obj.visible=end>start
      if(obj.visible){obj.geometry.setDrawRange(offsets[start],offsets[end]-offsets[start]);obj.renderOrder=Math.round(delta)}
    }
    if(key===last)return
    last=key;wanted=new Set()
    for(let i=-1;i<=far;i++){
      const n=(base+i+35)%35;wanted.add(n)
      if(!chunks.has(n)&&!pending.has(n)){pending.add(n);worker.postMessage(n)}
    }
    for(const [n,obj] of chunks)if(!wanted.has(n)){
      scene.remove(obj);obj.geometry.dispose();chunks.delete(n)
    }
  }
  update(0,3);await initial
  return update
}
