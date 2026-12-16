import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {at,pitStart,WIDEN} from './track.js'

// Local +X goes into the garage, -Z runs down pit lane. The opening is 12 m wide.
export function makeGarage(){
  const room=new T.Group(),groups=new Map()
  room.position.copy(at(pitStart,24.7+WIDEN))
  const side=at(pitStart,25.7+WIDEN).sub(room.position).normalize()
  room.rotation.y=Math.atan2(-side.z,side.x)
  const dark=0x181b22,steel=0x646b78,red=0xd00821,black=0x090a0e,white=0xe9edf6
  function add(geo,color,x,y,z,light=false){
    geo.translate(x,y,z)
    const key=color+(light?0x1000000:0)
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(geo)
  }
  function box(color,x,y,z,w,h,d,light){add(new T.BoxGeometry(w,h,d),color,x,y,z,light)}
  function graphic(x,y,z,w,h,paint){
    const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=384
    paint(canvas.getContext('2d'))
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
    const panel=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}))
    panel.position.set(x,y,z);panel.rotation.y=Math.PI;room.add(panel)
  }
  box(dark,1.6,4.14,0,13.4,.18,12)
  box(dark,8.25,2,0,.25,4.2,12)
  for(const sign of [-1,1]){
    box(dark,1.6,2,sign*6,13.5,4.2,.18)
    box(black,-5,2,sign*5.87,.36,4.15,.36)
    box(white,-4.79,2,sign*5.69,.055,4,.045,true)
    box(red,1.6,2.88,sign*5.86,13.1,.15,.08)
    box(red,1.6,2.75,sign*5.86,13.1,.035,.08,true)
    box(steel,1.6,.16,sign*5.86,13,.32,.06)
    for(let x=-4;x<=7;x++){
      box(black,x,2,sign*5.89,.027,4,.04)
      box(black,x,3.93,0,.12,.16,11.9)
    }
    for(let k=0;k<5;k++){
      const z=sign*(.65+k*1.12)
      box(steel,1.4,3.82,z,12.7,.09,.24)
      box(white,1.4,3.76,z,12.62,.04,.165,true)
    }
    // Powder-coated rolling tool chests, latches, drawer pulls and work surfaces.
    for(let i=0;i<7;i++){
      const x=6.9-i*1.27
      box(black,x,.62,sign*5.26,1.25,1.13,.91)
      box(steel,x,1.21,sign*5.26,1.25,.063,.96)
      for(let j=0;j<6;j++){
        box(i%3===2?red:dark,x,.26+j*.163,sign*4.79,1.18,.15,.055)
        box(steel,x,.314+j*.163,sign*4.75,1.04,.018,.03)
      }
      box(white,x,1.24,sign*4.8,1.24,.012,.025,true)
    }
    for(const x of [-4.3,-2.55,3.1,7.3]){
      box(steel,x,2,sign*5.75,.115,4,.15)
      box(white,x,2.08,sign*5.66,.044,3.63,.05,true)
    }
    // Reel and coiled pneumatic hose next to the garage door.
    box(red,-3.77,2.68,sign*5.42,.52,.47,.45)
    for(let j=0;j<7;j++)add(new T.TorusGeometry(.235+j*.006,.019,6,36),black,-3.77,1.47,sign*(5.25-j*.035))
    box(black,-3.98,2,sign*5.1,.044,1.1,.044)
    box(steel,-3.56,1.12,sign*5.08,.07,.28,.07)
  }
  graphic(1.85,2.03,5.64,4.85,1.26,g=>{
    g.fillStyle='#10121a';g.fillRect(0,0,1536,384)
    g.transform(1,0,-.23,1,94,0);g.fillStyle='#f40e2b';g.fillRect(0,35,435,314)
    g.fillStyle='white';g.font='900 290px Arial';g.fillText('07',48,295)
    for(let i=0;i<10;i++){
      g.fillStyle=i<3?'#e31125':'#363944';g.fillRect(510+i*98,65,68,250)
    }
  })
  for(const x of [-1.37,5.84]){
    graphic(x,1.96,5.05,1.77,1.02,g=>{
      g.fillStyle='#040610';g.fillRect(0,0,1536,384)
      for(let i=0;i<11;i++){
        g.fillStyle=['#2ddca5','#f24057','#eaedf4'][i%3]
        for(let j=0;j<6;j++)g.fillRect(50+j*108,i*30+27,43+(i*j*31)%57,9)
      }
      for(let i=0;i<3;i++){
        g.strokeStyle=['#27adef','#e9e34f','#e53164'][i];g.lineWidth=6;g.beginPath()
        for(let j=0;j<740;j++)g.lineTo(756+j,72+i*105+35*Math.sin(j*.037+i)+8*Math.sin(j*.23))
        g.stroke()
      }
    })
    box(black,x,1.54,5.22,.15,.6,.15)
  }
  for(const z of [-4.2,4.2]){
    for(let i=0;i<4;i++){
      const y=.21+i*.417
      add(new T.CylinderGeometry(.36,.36,.41,48),black,-2.74,y,z)
      add(new T.CylinderGeometry(.365,.365,.015,48),i%2?white:red,-2.74,y+.169,z)
    }
  }
  for(const [key,geos] of groups){
    const color=key&0xffffff
    const material=key>0xffffff?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color,roughness:.46,metalness:.37,envMapIntensity:.14})
    room.add(new T.Mesh(mergeGeometries(geos),material));geos.forEach(g=>g.dispose())
  }
  const floor=new T.Mesh(new T.PlaneGeometry(13.45,12),new T.ShaderMaterial({
    vertexShader:`varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;
    void main(){
      vec2 q=p+vec2(1.58,0.0);
      float grain=fract(sin(dot(floor(q*165.),vec2(28.87,75.41)))*18245.5);
      float light=smoothstep(2.,5.2,-q.x);
      float gloss=pow(abs(cos(q.y*2.8+grain*.08)),12.);
      vec3 c=vec3(.21,.225,.25)+.027*grain+vec3(.33,.36,.4)*light+.045*gloss;
      c*=1.-.48*smoothstep(3.,5.5,abs(q.y));
      c*=1.-.42*(1.-smoothstep(.7,2.,abs(q.y)))*(1.-smoothstep(1.9,3.4,abs(q.x)));
      if(abs(abs(q.y)-1.45)<.042&&q.x<3.2)c=vec3(.87,.88,.91);
      if(abs(abs(q.y)-1.57)<.056&&q.x<3.2)c=vec3(.92,.05,.12);
      if(abs(abs(q.x)-1.55)<.05&&abs(abs(q.y)-1.28)<.22)c=vec3(.94);
      if(abs(q.y)>3.8)c+=vec3(.16,.005,.01)*smoothstep(3.8,5.,abs(q.y));
      gl_FragColor=vec4(c,1.);
    }`
  }))
  floor.rotation.x=-Math.PI/2;floor.position.set(1.58,.034,0);room.add(floor)
  return room
}
