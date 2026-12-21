import * as T from 'three'
import {at,wrap,heading,barrierX,tracksideX,roadHalf,apronEnd,pitEntry,length,clamp,hill,angleDelta} from './track.js'

function makeBoard(label){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#151921';ctx.fillRect(0,0,512,256)
  ctx.fillStyle='white';ctx.fillRect(9,9,494,238)
  ctx.fillStyle='#151921';ctx.font='bold 184px Arial';ctx.textAlign='center';ctx.fillText(label,256,193,456)
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
  const foam=new T.MeshStandardMaterial({color:0xeae9e3,roughness:1})
  const print=new T.MeshStandardMaterial({map,roughness:.92})
  const face=new T.Mesh(new T.BoxGeometry(2,1.15,.095),[foam,foam,foam,foam,print,foam])
  for(const x of [-.62,.62]){
    const leg=new T.Mesh(new T.BoxGeometry(.07,.38,.065),foam)
    leg.position.set(x,-.75,0);face.add(leg)
  }
  return face
}

// Detached meshes share GPU buffers with the car. Each piece gets a free
// trajectory in road coordinates, independent spin and damped bounces.
export function makeDebris(scene,parts,plan=[],factory=makeBoard){
  const active=[],position=new T.Vector3()
  const models=new Map()
  const boards=plan.map(({s,side,label})=>{
    if(side>0&&(s<apronEnd||s>=pitEntry))side=-1
    const edge=Math.abs(tracksideX(s,side*barrierX))
    const width=Math.min(2,Math.max(.55,edge-roadHalf-.12))
    const x=side*Math.min(edge-width/2-.06,roadHalf+(label==='DRS'?1.54:3.38))
    if(!models.has(label))models.set(label,factory(label))
    const part=models.get(label).clone(),obj=new T.Group()
    part.scale.x=width/2;obj.add(part);scene.add(obj)
    return {s,x,width,obj,part}
  })
  function clear(){
    for(const f of active)if(!f.board)scene.remove(f.obj)
    active.length=0
    for(const b of boards){
      b.down=false;b.part.rotation.set(0,0,0);for(const leg of b.part.children)leg.visible=true
      at(b.s,b.x,.94,b.obj.position)
      b.obj.rotation.set(0,-heading(b.s)-Math.PI/2,0)
    }
  }
  clear()
  function hit(c){
    if(c.pit||c.service||c.air?.height>1.4||Math.abs(c.x)<roadHalf-3||Math.abs(c.speed)<.1)return false
    for(const b of boards){
      if(b.down)continue
      const ds=wrap(b.s-c.s+length/2)-length/2,dx=b.x-c.x
      if(Math.abs(ds)>3.1||Math.abs(dx)>4)continue
      const sn=Math.sin(c.yaw),cs=Math.cos(c.yaw),w=b.width/2
      const across=dx*cs-ds*sn,along=ds*cs+dx*sn
      if(Math.abs(across)>1.04+w*Math.abs(cs)||Math.abs(along-.16)>2.54+w*Math.abs(sn)||
        Math.abs(ds-.16*cs)>2.54*Math.abs(cs)+1.04*Math.abs(sn)+.06||
        Math.abs(dx-.16*sn)>w+2.54*Math.abs(sn)+1.04*Math.abs(cs))continue
      b.down=true
      const speed=Math.abs(c.speed),side=Math.sign(across)||Math.sign(dx)||1
      const edge=clamp(Math.abs(across)/(w+1.04),0,1),kick=clamp(speed*(.76-.32*edge),.5,49)
      for(const leg of b.part.children)leg.visible=false
      active.push({...b,board:true,height:.94,v:Math.sign(c.speed)*cs*kick,
        vx:Math.sign(c.speed)*sn*kick+side*kick*(.04+.31*edge),vy:Math.min(9.2,kick*.27),
        spin:Math.sign(c.speed)*(2+kick*.41)*(1-.5*edge),twist:side*edge*kick*.59,age:0})
      c.foam={s:b.s,x:b.x,side,speed};c.speed*=.9996
      return true
    }
    return false
  }
  function hitWheel(c){
    if(c.service||c.pit||c.air?.height>.7||Math.abs(c.speed)<3)return
    for(const f of active){
      if(!f.wheel||f.height>.88||f.age<.68||f.age<f.nextContact)continue
      const ds=wrap(f.s-c.s+length/2)-length/2,dx=f.x-c.x
      if(Math.abs(ds)>3.2||Math.abs(dx)>3.2)continue
      const yaw=c.yaw+(c.condition.rotation||0),cs=Math.cos(yaw),sn=Math.sin(yaw)
      const across=dx*cs-ds*sn,along=ds*cs+dx*sn
      if(Math.abs(across)>1.31||Math.abs(along)>2.75)continue
      const relative=c.speed*Math.cos(c.yaw)-f.v,side=Math.sign(across)||1
      if(Math.abs(relative)<3)continue
      const force=Math.min(1,Math.abs(relative)/75),normal=force*(Math.abs(across)>.46?20:10)
      f.asleep=false;f.age=0;f.nextContact=1.25;f.v+=relative*.61
      f.vx=side*(1.8+force*6);f.vy=1.5+force*5;f.spin=side*(8+force*18)
      return {side,along:Math.sign(along),wheel:true,normal,force,dv:-relative*.09,dx:-side*.21*force,spin:-side*force,sideSpeed:-side*force*3}
    }
  }
  function release(car,event,source=parts){
    const {index,side,normal,speed}=event,c=event.s==null?car:event
    const wheel=index<4,sign=wheel?(index%2?1:-1):side||1
    const obj=source[index].clone(true)
    obj.visible=true;obj.scale.setScalar(1);obj.rotation.set(0,0,0)
    obj.traverse(o=>{o.castShadow=false;if(o.isSprite)o.visible=false})
    const root=new T.Group();root.add(obj);scene.add(root)
    const z=wheel?(index<2?1.54:-1.58):index===4?2.4:-2.08
    const h=wheel?.38:index===4?.24:.75
    obj.position.set(0,0,0)
    const sn=Math.sin(c.yaw),cs=Math.cos(c.yaw),across=wheel?sign*.88:0
    const v=speed*(wheel?.87:.61)
    active.push({obj:root,part:obj,wheel,source,s:wrap(c.s+z*cs-across*sn),x:c.x+across*cs+z*sn,height:h,
      vx:v*sn+sign*(2+Math.min(6,normal*.13)),vy:Math.min(7,2.4+normal*.094),v:v*cs,
      spin:sign*Math.max(6,Math.min(34,Math.abs(speed)*.68)),age:0})
  }
  function update(c,dt){
    for(const e of c.condition.fragments)release(c,e)
    c.condition.fragments.length=0
    let moving=false
    for(const f of active){
      if(f.asleep)continue
      moving=true
      for(let left=dt;left>0&&!f.asleep;left-=1/120){
        const h=Math.min(left,1/120),old=heading(f.s)
        f.age+=h;f.s=wrap(f.s+f.v*h);f.x+=f.vx*h
        const a=angleDelta(heading(f.s)-old),cs=Math.cos(a),sn=Math.sin(a),v=f.v
        f.v=v*cs+f.vx*sn;f.vx=f.vx*cs-v*sn
        const tilt=f.wheel?clamp((f.age-1.55)/.85,0,1):0
        const r=f.part.rotation
        const radius=f.wheel?.364-.17*tilt:f.board?.05+.53*Math.abs(Math.cos(r.x))+.4*Math.abs(Math.sin(r.z)*Math.cos(r.x)):.145
        // Broadside foam brakes hard in the air. The centre of pressure moves
        // as it flips, so a clipped corner flutters instead of spinning rigidly.
        if(f.board&&f.height>radius){
          const face=Math.cos(r.x)*Math.cos(r.y),pressure=Math.min(1,f.v*f.v/625)
          f.vy+=h*pressure*9*Math.sin(2*r.x);f.vx+=h*pressure*7*Math.sin(2*r.y)
          f.spin+=h*pressure*17*Math.sin(r.x+.5);f.pressure=.25+.104*Math.abs(f.v)*Math.abs(face)
        }
        f.vy-=9.81*h;f.height+=f.vy*h
        const ground=f.height<=radius
        if(ground){
          f.height=radius;f.vy=f.vy<-.8?-f.vy*(f.wheel?.49:.32):0
        }
        const drag=Math.exp(-h*(ground?(f.wheel?1.1+tilt*2:3.7):f.board?f.pressure||.25:.16))
        f.v*=drag;f.vx*=drag;f.spin*=drag
        const side=Math.sign(f.x)||1,edge=Math.abs(tracksideX(f.s,side*barrierX))-(f.wheel?.38:.85)
        if(Math.abs(f.x)>edge){
          f.x=side*edge
          if(f.vx*side>0){f.vx*=-.46;f.v*=.81;f.spin*=-.73}
        }
        if(f.wheel){r.order='ZXY';r.x-=h*f.v/.364;r.z=(Math.sign(f.spin)||1)*tilt*Math.PI/2}
        else if(f.board){
          r.order='YXZ';r.y+=h*f.twist;r.x+=h*f.spin
          f.twist*=Math.exp(-h*(ground?5:.82))
          if(!ground)r.z+=h*Math.sin(f.age*11)*f.twist*.31
          else{
            const flat=Math.PI/2+Math.round((r.x-Math.PI/2)/Math.PI)*Math.PI
            r.x+=(flat-r.x)*(1-Math.exp(-h*18));r.z*=Math.exp(-h*16)
          }
        }else{
          r.order='YXZ';r.y+=h*f.spin*.58;r.x+=h*f.spin
          const target=0
          if(ground)r.x+=Math.atan2(Math.sin(target-r.x),Math.cos(target-r.x))*(1-Math.exp(-h*16))
        }
        if(ground&&!f.vy&&Math.hypot(f.v,f.vx,f.spin)<.05&&(!f.wheel||tilt===1)){
          f.asleep=true;if(!f.wheel)r.x=f.board?Math.PI/2+Math.round((r.x-Math.PI/2)/Math.PI)*Math.PI:0
        }
      }
      at(f.s,f.x,f.height,position);f.obj.position.copy(position)
      f.obj.rotation.set(Math.atan(hill[Math.floor(f.s)]),-heading(f.s)-Math.PI/2,0,'YXZ')
    }
    return moving
  }
  function drop(source){
    for(let i=active.length-1;i>=0;i--)if(active[i].source===source){scene.remove(active[i].obj);active.splice(i,1)}
  }
  return {clear,update,release,drop,hit,hitWheel}
}
