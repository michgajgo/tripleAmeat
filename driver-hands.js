import * as T from 'three'
import {armReach,FOREARM,UPPER} from './arm-reach.js'
import {assembly,grid,material,surface,V} from './cockpit-mesh.js'
import {buttons} from './steering-layout.js'
import {twill} from './finishes.js'
import {teams} from './teams.js'

// The UV seam runs under the palm, away from the camera. Both gloves have
// a black grip insert in the thumb web, an outside welt and a stitched cuff.
export function backPanel(id){
  return surface(1024,512,g=>{
    const base='#'+teams[id].suit.toString(16).padStart(6,'0')
    const pale=id==='apex'?'#d89d56':'#f2efea'
    g.fillStyle=base;g.fillRect(0,0,1024,512)
    const web=new Path2D('M100 0H554L579 126Q561 168 566 218C520 220 468 168 396 202L100 289Z')
    g.fillStyle='#13151b';g.fill(web)
    // The dark facing folds onto the palm just past the grip.
    g.save();g.clip(web)
    const corner=new Path2D('M309 244Q449 143 501 183L545 196Q520 118 557 70')
    g.lineWidth=5;g.strokeStyle='#0b0c10';g.stroke(corner)
    g.lineWidth=2;g.strokeStyle='#717078';g.setLineDash([6,4]);g.stroke(corner)
    g.restore()
    g.fillStyle=pale;g.fill(new Path2D('M493 143C507 119 529 145 533 174Q484 166 493 143Z'))
    g.fillStyle='#171820';g.beginPath();g.arc(513,151,5,0,2*Math.PI);g.fill()
    // Backstitches and a narrow shadow under the rolled piping.
    const seam=new Path2D('M554 0Q583 122 566 218C540 304 541 355 550 394Q545 467 568 512')
    g.strokeStyle='#100b1677';g.lineWidth=19;g.stroke(seam)
    g.strokeStyle=pale;g.lineWidth=11;g.stroke(seam)
    g.save();g.translate(16,0);g.setLineDash([5,4]);g.globalAlpha=.58;g.lineWidth=2;g.stroke(seam);g.restore()
    g.strokeStyle='#12091355';g.lineWidth=6;g.beginPath();g.moveTo(0,420);g.quadraticCurveTo(455,381,1024,431);g.stroke()
    g.strokeStyle='#ffffff53';g.lineWidth=2;g.beginPath();g.moveTo(0,415);g.quadraticCurveTo(455,376,1024,426);g.stroke()
    // Ambient occlusion between the index metacarpal and the thumb, with
    // a few shallow compression folds at the wrist.
    const contact=g.createRadialGradient(326,185,24,326,185,155)
    contact.addColorStop(0,'#09050eaa');contact.addColorStop(1,'#08071300')
    g.fillStyle=contact;g.fillRect(0,0,1024,512)
    for(const [x,y,w,h] of [[475,325,174,-9],[584,314,72,-18],[436,254,136,13],[345,307,92,16],[544,365,132,12],[410,415,190,-16]]){
      const fade=g.createLinearGradient(x,y,x+w,y)
      fade.addColorStop(0,'#16101a00');fade.addColorStop(.55,'#16101a54');fade.addColorStop(1,'#16101a00')
      g.strokeStyle=fade;g.lineWidth=4;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+w*.43,y+5,x+w,y+h);g.stroke()
    }
    g.fillStyle='#07091a32';g.fillRect(0,0,1024,512)
    g.fillStyle='#07091a24'
    for(let y=0;y<512;y+=4)for(let x=0;x<1024;x+=4){
      g.fillRect(x+(y%8?2:0),y,2,2)
    }
  })
}
export function gloveMaterials(id){
  const knit=surface(128,128,g=>{
    g.fillStyle='#c4bfbe';g.fillRect(0,0,128,128)
    for(let y=0;y<128;y+=4)for(let x=0;x<128;x+=4){
      g.fillStyle='#938d89';g.fillRect(x+(y%8?1:0),y,2,1)
      g.fillStyle='#d6cecc';g.fillRect(x+1,y+2,1,1)
    }
  })
  knit.wrapS=knit.wrapT=T.RepeatWrapping;knit.repeat.set(7,8)
  const cloth={map:knit,normalMap:twill(6,4),normalScale:new T.Vector2(.16,.16),envMapIntensity:.3}
  const leather=material(teams[id].suit,.74,.015,cloth),suede=material(0x191a1d,.9,0,cloth)
  const thread=material(id==='apex'?0xe9ae5c:0xf2f1e9,.66,.04,cloth)
  const panel=backPanel(id)
  const back=material(0xffffff,.79,0,{...cloth,map:panel})
  const thumb=leather.clone()
  thumb.color=leather.color;thumb.vertexColors=true
  return {back,leather,suede,thread,thumb}
}

// Two fixed phalanges with a moving metacarpal. Only the thumb leaves
// the rim. The pad first arcs over the guard, then pushes the cap.
function thumb(wheel,sign,cloth){
  const base=V(),bend=V(),pad=V(),axis=V(),normal=V(),side=V(),along=V(),up=V(),center=V()
  const upper=.040,lower=.031,out=V(0,0,1)
  // Continuous skin across the joint, including the bunched fabric at the
  // flexion crease. Length along the bones, then cross-section radii (mm).
  const profile=[
    [-19,6,7],[-12,15,13],[-5,20,17],[0,23,18],[8,24,18],[17,22,18],
    [24,19,16.8],[31,17,16],[36,15.6,14.7],[38,15.9,15],[40,16,15.5],
    [42,15.3,14.8],[43,15.6,15],[46,14.7,14],[51,14.3,13],[58,13.6,12.9],
    [65,13.2,13],[71,12.2,12.7],[76,10.3,10.8],[80,7.2,7.2],[82,4.4,4],[83,0,0]
  ]
  const n=24,geo=grid(n,profile.length-1,()=>[0,0,0])
  const pos=geo.attributes.position,ao=new T.BufferAttribute(new Float32Array(pos.count*3),3)
  geo.setAttribute('color',ao)
  pos.setUsage(T.DynamicDrawUsage);geo.attributes.normal.setUsage(T.DynamicDrawUsage)
  const mesh=new T.Mesh(geo,cloth.thumb)
  mesh.name=(sign<0?'left':'right')+'Thumb';mesh.receiveShadow=true;wheel.add(mesh)
  const sin=[],cos=[]
  for(let i=0;i<=n;i++){
    const a=(i/n-.5)*2*Math.PI
    sin.push(Math.sin(a));cos.push(Math.cos(a))
    for(let j=0;j<profile.length;j++){
      const tone=(1-.48*Math.max(0,-cos[i]))*(1-.68*Math.max(0,(profile[j][0]-52)/31))
      ao.setXYZ(j*(n+1)+i,tone,tone,tone)
    }
  }
  let previousReach,previousPress,previousAction
  return (action,reach,press)=>{
    if(previousReach===reach&&previousPress===press&&previousAction===action)return
    previousReach=reach;previousPress=press;previousAction=action
    const [x,y]=buttons[action]
    // The lower ERS switch meets the flexed pad 0.6 mm deeper.
    const depth=.041+(action==='es'?.00194:.00254)*reach
    pad.set(sign*.118*(1-reach)+x*reach,-.011+(y+.011)*reach,depth+.038*reach*(1-reach)-.0032*press)
    // As the thumb extends along the rim, its root rolls down into the
    // web. Keep the heel of the glove in contact with the handle.
    const extension=reach*Math.min(1,Math.max(0,(y+.014)/.054))
    base.set(sign*.167,-.061,.071-.011*reach-.020*extension)
    axis.subVectors(pad,base)
    const span=axis.length(),d=Math.min(span,upper+lower-.0006)
    axis.divideScalar(span);base.addScaledVector(axis,span-d)
    const a=(upper*upper-lower*lower+d*d)/(2*d)
    normal.set(-sign*.22,-.31,.93)
    normal.addScaledVector(axis,-normal.dot(axis)).normalize()
    bend.copy(base).addScaledVector(axis,a).addScaledVector(normal,Math.sqrt(upper*upper-a*a))
    // Blend tangent and position in a 20 mm zone around the knuckle.
    normal.subVectors(bend,base).divideScalar(upper)
    axis.subVectors(pad,bend).divideScalar(lower)
    for(let j=0;j<profile.length;j++){
      const [mm,w,h]=profile[j],t=mm*.001-upper,r=.01
      const weight=Math.max(0,Math.min(1,(t+r)/(2*r)))
      const arc=t>=r?t:r*weight*weight
      center.copy(bend).addScaledVector(normal,t-arc).addScaledVector(axis,arc)
      along.copy(normal).lerp(axis,weight).normalize()
      side.crossVectors(along,out).normalize();up.crossVectors(side,along)
      for(let i=0;i<=n;i++){
        const u=.001*(w-3*extension*(1-weight))*sin[i],v=.001*h*cos[i]
        pos.setXYZ(j*(n+1)+i,center.x+u*side.x+v*up.x,center.y+u*side.y+v*up.y,center.z+u*side.z+v*up.z)
      }
    }
    pos.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingSphere()
  }
}

export function driver(wheel,cabin,m,cloth=gloveMaterials(m.id)){
  const {add,tube,dome,finish}=assembly(wheel)
  m.gloves=cloth
  const {back,leather,suede,thread}=cloth,arms=[]
  for(const sign of [-1,1]){
    const path=arr=>arr.map(([x,...tail])=>[x*sign,...tail])
    const center=new T.CatmullRomCurve3([[.18,.026,-.009],[.174,.017,.012],[.166,-.002,.024],[.159,-.019,.039],[.161,-.036,.055],[.169,-.051,.071],[.18,-.064,.081],[.182,-.067,.084]].map(p=>V(...p)))
    const radii=new T.CatmullRomCurve3([[.009,.009],[.025,.019],[.034,.025],[.04,.029],[.041,.03],[.037,.031],[.032,.03],[.017,.016]].map(p=>V(...p,0)))
    // Broad across the knuckles, narrower at the wrist. The shallow
    // diagonal folds tighten toward the wrist seam.
    const c=V(),r=V()
    function surfaceAt(u,v){
      center.getPoint(v,c);radii.getPoint(v,r)
      const a=(u-.5)*Math.PI*2,s=Math.sin(a)
      const bunch=Math.max(0,v-.46)*2
      const fold=.0014*bunch*Math.sin(58*v+s*3)*Math.cos(s*3-v*2)
      const d=Math.cos(a)*(r.y+fold)
      return [sign*(c.x+s*(r.x+fold)),c.y+d*.66,c.z+d*.751]
    }
    add(back,grid(44,46,surfaceAt,sign===1))
    const finger=new T.Group(),index=assembly(finger)
    finger.name=(sign<0?'left':'right')+'Index';wheel.add(finger)
    // Separate knuckles, flexion folds and the dark contact patches that
    // curl behind the rim. Only the index finger releases for a paddle pull.
    for(let i=0;i<4;i++){
      const y=.03-i*.021,x=.177-i*.0017,r=.0115-.00051*i
      const f=i?{tube,dome}:index
      const tip=i?-.023:-.057,fold=i?-.028:-.049
      f.tube(i?leather:suede,path([[x-.007,y-.015,.018],[x+.005,y-.006,.013],[x+.011,y,.003],[x+.007,y,-.019],[x-.008,y+.002,fold],[.146,y+.004,tip]]),r,22,12)
      f.dome(i?leather:suede,[sign*(x+.003),y-.006,.013],r*1.14,r*1.1,r*1.18)
      f.tube(suede,path([[.175,y,fold-.003],[.156,y,tip-.003],[.144,y+.004,tip]]),r*.87,8,9)
      f.dome(suede,[sign*.145,y+.004,tip+.001],r*.86,r*.88,r*.89)
      f.tube(i?suede:thread,path([[x+.018,y+.002,-.017],[x+.022,y+.001,.002],[x+.014,y-.006,.019],[x-.002,y-.014,.026]]),.00092,14,6)
      for(let j=-1;j<=1;j++)f.tube(suede,path([[x-.002+j*.003,y+.005,.01],[x+.002+j*.003,y+.003,.017],[x+.004+j*.003,y-.004,.023]]),.00072,5,5)
    }
    index.finish()
    // Flex about the first knuckle, leaving the other three fingers wrapped.
    finger.position.set(sign*.184,.024,.013)
    for(const part of finger.children)part.position.sub(finger.position)
    // The gauntlet turns with the palm. The sleeve takes half of that twist
    // and the upper arm none of it.
    const cuff=new T.Group(),arm=new T.Group(),upper=new T.Group(),sleeve=assembly(arm),shoulder=assembly(upper)
    const a=assembly(cuff)
    // Follow each fold with the seam, including on the underside of the
    // wrist at full lock. The elbow fills the joint under the upper sleeve.
    function tailor(part,sections,twist,depth){
      const shape=new T.CatmullRomCurve3(sections.map(([z,r])=>V(z,r,0)))
      const sample=V()
      function point(u,v){
        shape.getPoint(v,sample)
        const t=2*Math.PI*u+sign*twist*v
        const ripple=depth*Math.cos(8*Math.PI*v+3*Math.sin(t))*Math.sin(7*t+v*4)
        const r=sample.y+ripple
        return [r*Math.cos(t),r*Math.sin(t),sample.x]
      }
      const count=sections.length*3
      part.add(leather,grid(26,count,point))
      const u=.25-sign*.039
      part.tube(thread,Array.from({length:count+1},(_,i)=>point(u,i/count)),.00112,count,6)
    }
    tailor(sleeve,[[.028,.036],[.035,.039],[.041,.043],[.053,.045],[.066,.049],[.082,.052],[.09,.049],[.099,.052],[.114,.051],[.14,.054],[.22,.055],[.3,.055],[FOREARM,.056]],.37,.0015)
    sleeve.dome(leather,[0,0,FOREARM],.056,.056,.056)
    tailor(shoulder,[[0,.056],[.04,.059],[.09,.058],[.2,.065],[UPPER,.076]],-.3,.0012)
    a.add(leather,new T.SphereGeometry(1,24,14).scale(.036,.035,.036))
    // The wrist cinch sits over both independently twisted sleeve sections.
    a.skin(leather,[[0,0,0,.036,.035],[0,0,.009,.037,.036],[0,0,.019,.038,.037],[0,0,.022,.041,.04],[0,0,.029,.042,.041],[0,0,.034,.041,.04],[0,0,.038,.039,.038]],32)
    a.skin(suede,[[0,0,.019,.039,.038],[0,0,.021,.041,.04],[0,0,.023,.0415,.0405]],32)
    a.finish();sleeve.finish();shoulder.finish();cabin.add(cuff,arm,upper)
    cuff.name=(sign<0?'left':'right')+'Cuff';arm.name=(sign<0?'left':'right')+'Forearm';upper.name=(sign<0?'left':'right')+'UpperArm'
    arms.push({sign,cuff,arm,upper,finger,moveThumb:thumb(wheel,sign,cloth),solve:armReach(sign),
      wrist:V(.18*sign,-.064,.081),palm:V(.012*sign,-.047,.045).normalize(),back:V(0,.66,.751),seat:V(.205*sign,.6,.185)})
  }
  finish()
  const from=V(),hand=V(),rest=V(),turned=V(),up=V(),x=V(),y=V(),z=V(),basis=new T.Matrix4()
  // Lay a limb along +z with its seams toward the given side.
  function lay(group,at,to,side){
    z.subVectors(to,at).normalize();x.crossVectors(side,z).normalize();y.crossVectors(z,x)
    group.position.copy(at);group.quaternion.setFromRotationMatrix(basis.makeBasis(x,y,z))
  }
  // sway moves the shoulders by millimetres. The palms stay on the rim.
  return (motion,sway)=>{
    wheel.updateMatrix()
    for(const {sign,cuff,arm,upper,finger,moveThumb,solve,wrist,palm,back,seat} of arms){
      const action=sign<0?'drs':motion.right
      moveThumb(action,sign<0?motion.leftReach:motion.rightReach,motion[action])
      finger.rotation.y=sign*.172*(sign<0?motion.down:motion.up)
      from.copy(wrist).applyMatrix4(wheel.matrix);hand.copy(palm).applyQuaternion(wheel.quaternion)
      const {elbow,shoulder}=solve(from,rest.copy(seat).add(sway),hand)
      turned.copy(back).applyQuaternion(wheel.quaternion)
      lay(cuff,from,elbow,turned)
      lay(arm,from,elbow,up.copy(back).add(turned))
      lay(upper,elbow,shoulder,back)
    }
  }
}
