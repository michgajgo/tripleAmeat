import * as T from 'three'
import {armReach,FOREARM,UPPER} from './arm-reach.js'
import {assembly,grid,material,surface,V} from './cockpit-mesh.js'
import {handBones,handGeometry,wrist as wristOrigin,PAD,placeThumb,restPad,sheet,weltLine} from './hand-shape.js'
import {buttons} from './steering-layout.js'
import {twill} from './finishes.js'
import {teams} from './teams.js'

// One flat pattern for the whole glove, in millimetres up from the wrist. The
// thumb lies to the left of the index finger, as on a cutter's table.
export function backPanel(id){
  return surface(1024,1024,g=>{
    const base='#'+teams[id].suit.toString(16).padStart(6,'0')
    const pale=id==='apex'?'#d89d56':'#f2efea',dark='#15171c'
    g.fillStyle=base;g.fillRect(0,0,1024,1024)
    const scale=1024/sheet.size
    g.setTransform(scale,0,0,-scale,-sheet.left*scale,1024+sheet.bottom*scale)
    g.lineCap=g.lineJoin='round'
    // Suede fills the thumb web and runs on along the index finger.
    const web=new Path2D('M-18 101C-26 97 -34 84 -38 66C-39 53 -44 47 -51 47C-58 47 -61 53 -63 61C-62 76 -55 86 -49 97L-47 204H-19Z')
    g.fillStyle=dark;g.fill(web)
    const stitch=(path,ink=pale)=>{
      g.lineWidth=.4;g.strokeStyle=ink;g.setLineDash([1.2,.8]);g.stroke(path);g.setLineDash([])
    }
    g.lineWidth=1.3;g.strokeStyle='#08090c66';g.stroke(web)
    stitch(new Path2D('M-39.500 66C-41 54 -45 49 -51 49C-56 49 -59 54 -61 61'),'#8a8a90')
    // Grip patches: the thumb pad and the other fingertips.
    g.fillStyle=dark;g.fill(new Path2D('M-104 62L-80 91L-112 122L-138 98Z'))
    stitch(new Path2D('M-102.500 62L-78.500 91'),'#77777d')
    for(const x of [-10.5,10.5,30])g.fill(new Path2D(`M${x-9} 139H${x+9}V204H${x-9}Z`))
    // The maker's drop sits in the crook of the thumb.
    g.fillStyle=pale;g.fill(new Path2D('M-43 73C-47 69 -49.500 63 -47 60.500C-44 58 -41 63 -43 73Z'))
    // Stretch panels over the knuckles and folds where the cloth bunches.
    for(const [x,y] of [[-10.5,94],[10.5,94],[30,88]])for(let i=-2;i<=2;i++){
      g.strokeStyle='#0a060a4d';g.lineWidth=.75
      g.beginPath();g.moveTo(x-7,y+i*2.6);g.quadraticCurveTo(x,y+i*2.6+1.6,x+7,y+i*2.6);g.stroke()
    }
    const folds=[[-61,60,-49,41],[-66,57,-55,41],[-91,83,-80,69],[-94,81,-84,68],[-42,30,-27,24],[-44,20,-24,12],[-43,10,-22,4],[-14,14,20,9],[-15,6,24,2]]
    for(const [x,y,u,v] of folds){
      const fade=g.createLinearGradient(x,y,u,v)
      fade.addColorStop(0,'#0a060a00');fade.addColorStop(.5,'#0a060a58');fade.addColorStop(1,'#0a060a00')
      g.strokeStyle=fade;g.lineWidth=1.1;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo((x+u)/2+2,(y+v)/2+2,u,v);g.stroke()
    }
    // Stitched stretch gusset and three woven bars on the back of each
    // gauntlet. The decal uses the same skin coordinates as the knuckles.
    const gusset=new Path2D('M16 -8Q15 24 25 60L38 75L48 5Z')
    g.fillStyle='#07091359';g.fill(gusset)
    g.lineWidth=1.35;g.strokeStyle=pale;g.stroke(new Path2D('M15 -6Q14 24 24 60L37 75'))
    stitch(new Path2D('M12 -6Q11 24 21 60L34 75'))
    for(let i=0;i<3;i++){
      g.fillStyle=i===2?teams[id].accent:pale
      g.fill(new Path2D(`M${i*5-10} 31l6 12h3.6l-6-12Z`))
    }
    // Contrast fibres crossing the raised thumb seam.
    for(let y=0;y<128;y+=1.8){
      g.lineWidth=.32;g.strokeStyle=y%3.6<1.8?'#ffffff26':'#07081133'
      g.beginPath();g.moveTo(-116,y);g.lineTo(40,y-24);g.stroke()
    }
    // Uneven dye and wear keep the cloth from reading as moulded plastic.
    g.setTransform(1,0,0,1,0,0)
    let seed=7
    const chance=()=>(seed=seed*16807%2147483647)/2147483647
    for(let i=0;i<2600;i++){
      const x=chance()*1024,y=chance()*1024,size=6+chance()*26,fade=g.createRadialGradient(x,y,0,x,y,size)
      const ink=chance()>.42?'8,4,8':'255,255,255'
      fade.addColorStop(0,`rgba(${ink},.035)`);fade.addColorStop(1,`rgba(${ink},0)`)
      g.fillStyle=fade;g.fillRect(x-size,y-size,2*size,2*size)
    }
  })
}
export function gloveMaterials(id){
  const knit=surface(128,128,g=>{
    g.fillStyle='#ece8e6';g.fillRect(0,0,128,128)
    for(let y=0;y<128;y+=4)for(let x=0;x<128;x+=4){
      g.fillStyle='#d0cac6';g.fillRect(x+(y%8?1:0),y,2,1)
      g.fillStyle='#faf7f5';g.fillRect(x+1,y+2,1,1)
    }
  })
  knit.wrapS=knit.wrapT=T.RepeatWrapping;knit.repeat.set(7,8)
  const cloth={map:knit,normalMap:twill(6,4),normalScale:new T.Vector2(.16,.16),envMapIntensity:.3}
  const leather=material(teams[id].suit,.74,.015,cloth),suede=material(0x191a1d,.9,0,cloth)
  const thread=material(id==='apex'?0xe9ae5c:0xf2f1e9,.66,.04,cloth)
  const back=material(0xffffff,.8,0,{map:backPanel(id),normalMap:twill(12,12),normalScale:new T.Vector2(.24,.24),envMapIntensity:.47,vertexColors:true})
  return {back,leather,suede,thread}
}

// The palm and three fingers stay closed on the grip. The thumb lifts over the
// shell to a switch, and the index finger curls to draw its paddle back.
function makeHand(wheel,sign,cloth){
  const bones=handBones(sign),pad=V()
  placeThumb(bones,sign,restPad)
  const skin=new T.SkinnedMesh(handGeometry(sign),cloth.back)
  skin.name=(sign<0?'left':'right')+'Hand';skin.receiveShadow=true;skin.frustumCulled=false
  skin.add(...bones);skin.updateMatrixWorld(true);skin.bind(new T.Skeleton(bones),new T.Matrix4())
  wheel.add(skin)
  let previousReach,previousPress,previousAction
  return (action,reach,press,pull)=>{
    bones[1].rotation.y=sign*.25*pull
    if(previousReach===reach&&previousPress===press&&previousAction===action)return
    previousReach=reach;previousPress=press;previousAction=action
    const [x,y]=buttons[action]
    // The pad clears the shell on an arc, then follows the cap down.
    pad.set(Math.abs(x),y,.031+PAD).lerp(restPad,1-reach)
    pad.z+=.042*reach*(1-reach)-.0032*press
    placeThumb(bones,sign,pad)
  }
}

export function driver(wheel,cabin,m,cloth=gloveMaterials(m.id)){
  m.gloves=cloth
  const {leather,suede,thread}=cloth,arms=[]
  for(const sign of [-1,1]){
    // The gauntlet turns with the palm. The sleeve takes half of that twist
    // and the upper arm none of it.
    const piping=assembly(wheel)
    piping.tube(thread,weltLine(sign),.00105,28,6);piping.finish()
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
        // The forearm is broader across the flexors, narrowing toward
        // the wrist. Folds collect on the inside of the bent elbow.
        const flex=Math.sin(Math.PI*v),crease=Math.exp(-(((v-.86)/.115)**2))
        const inside=Math.max(0,-Math.sin(t))*crease
        const width=r*(1+.092*flex)+.0016*sign*flex*Math.cos(t)
        const thickness=r*(1-.072*flex)+.0025*inside*Math.cos(52*v+2*t)
        return [width*Math.cos(t),thickness*Math.sin(t),sample.x]
      }
      const count=sections.length*2
      part.add(leather,grid(18,count,point))
      const u=.25-sign*.039
      part.tube(thread,Array.from({length:count+1},(_,i)=>point(u,i/count)),.00112,count,6)
    }
    tailor(sleeve,[[.028,.036],[.035,.039],[.041,.043],[.053,.045],[.066,.049],[.082,.052],[.09,.049],[.099,.052],[.114,.051],[.14,.054],[.22,.055],[.3,.055],[FOREARM,.056]],.37,.0015)
    sleeve.dome(leather,[0,0,FOREARM],.056,.056,.056)
    tailor(shoulder,[[0,.056],[.04,.059],[.09,.058],[.2,.065],[UPPER,.076]],-.3,.0012)
    a.add(leather,new T.SphereGeometry(1,16,10).scale(.027,.0365,.03))
    // The wrist cinch sits over both independently twisted sleeve sections.
    a.skin(leather,[[0,0,0,.027,.0365],[0,0,.009,.031,.037],[0,0,.016,.0355,.0375],[0,0,.02,.0385,.0385],[0,0,.022,.041,.04],[0,0,.029,.042,.041],[0,0,.034,.041,.04],[0,0,.038,.039,.038]],20)
    a.skin(suede,[[0,0,.019,.039,.038],[0,0,.021,.041,.04],[0,0,.023,.0415,.0405]],20)
    a.skin(thread,[[0,0,.023,.0417,.0407],[0,0,.0244,.042,.041]],20)
    // A contrast closure and woven chevrons turn with the wrist. They
    // share the two existing fabric batches even at maximum lock.
    a.skin(suede,[[0,0,.004,.030,.037],[0,0,.009,.0325,.038],[0,0,.017,.0375,.038]],20)
    for(let band=0;band<3;band++){
      a.add(thread,grid(6,1,(u,v)=>{
        const t=(u-.5)*.45+(band-1)*.13
        const z=.008+.006*u+.0017*v
        return [Math.sin(t)*(.029+z*.55),Math.cos(t)*.0387,z]
      }))
    }
    a.finish();sleeve.finish();shoulder.finish();cabin.add(cuff,arm,upper)
    cuff.name=(sign<0?'left':'right')+'Cuff';arm.name=(sign<0?'left':'right')+'Forearm';upper.name=(sign<0?'left':'right')+'UpperArm'
    arms.push({sign,cuff,arm,upper,moveHand:makeHand(wheel,sign,cloth),solve:armReach(sign),
      wrist:wristOrigin.clone().multiply(V(sign,1,1)),palm:V(.012*sign,-.047,.045).normalize(),back:V(0,.66,.751),seat:V(.205*sign,.6,.185)})
  }
  const from=V(),hand=V(),rest=V(),turned=V(),up=V(),x=V(),y=V(),z=V(),basis=new T.Matrix4()
  // Lay a limb along +z with its seams toward the given side.
  function lay(group,at,to,side){
    z.subVectors(to,at).normalize();x.crossVectors(side,z).normalize();y.crossVectors(z,x)
    group.position.copy(at);group.quaternion.setFromRotationMatrix(basis.makeBasis(x,y,z))
  }
  // sway moves the shoulders by millimetres. The palms stay on the rim.
  return (motion,sway)=>{
    wheel.updateMatrix()
    for(const {sign,cuff,arm,upper,moveHand,solve,wrist,palm,back,seat} of arms){
      const action=sign<0?'drs':motion.right
      moveHand(action,sign<0?motion.leftReach:motion.rightReach,motion[action],sign<0?motion.down:motion.up)
      from.copy(wrist).applyMatrix4(wheel.matrix);hand.copy(palm).applyQuaternion(wheel.quaternion)
      const {elbow,shoulder}=solve(from,rest.copy(seat).add(sway),hand)
      turned.copy(back).applyQuaternion(wheel.quaternion)
      lay(cuff,from,elbow,turned)
      lay(arm,from,elbow,up.copy(back).lerp(turned,.63))
      lay(upper,elbow,shoulder,back)
    }
  }
}
