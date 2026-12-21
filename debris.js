import * as T from 'three'
import {fracture} from './foam.js'
import {reportDebris} from './race-control.js'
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
export function makeDebris(scene,parts,plan=[],factory=makeBoard,scatter){
  const active=[],position=new T.Vector3()
  const updating=new Set(),wheels=new Set()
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
    active.length=0;wheels.clear()
    for(const b of boards){
      b.shards?.dispose();b.shards=null;b.down=false;b.part.visible=b.obj.visible=true
      at(b.s,b.x,.94,b.obj.position)
      b.obj.rotation.set(0,-heading(b.s)-Math.PI/2,0)
    }
  }
  clear()
  function hit(c,owner=c){
    if(c.pit||c.service||(c.air?.height??c.height)>1.4||Math.abs(c.x)<roadHalf-3||Math.abs(c.speed)<.1)return false
    for(const b of boards){
      if(b.down)continue
      const ds=wrap(b.s-c.s+length/2)-length/2,dx=b.x-c.x
      if(Math.abs(ds)>3.1||Math.abs(dx)>4)continue
      const yaw=c.yaw+(c.condition?.rotation||0),sn=Math.sin(yaw),cs=Math.cos(yaw),w=b.width/2
      const across=dx*cs-ds*sn,along=ds*cs+dx*sn
      if(Math.abs(across)>1.04+w*Math.abs(cs)||Math.abs(along-.16)>2.54+w*Math.abs(sn)||
        Math.abs(ds-.16*cs)>2.54*Math.abs(cs)+1.04*Math.abs(sn)+.06||
        Math.abs(dx-.16*sn)>w+2.54*Math.abs(sn)+1.04*Math.abs(cs))continue
      b.down=true
      const speed=Math.abs(c.speed),side=Math.sign(across)||Math.sign(dx)||1
      const contact=clamp(sn*along-dx,-w,w),travel=c.travel??c.yaw,dir=Math.sign(c.speed)
      b.shards=fracture(b,contact,speed)
      for(const cell of b.shards.pieces){
        const u=cell.x-contact,proximity=1/(1+Math.hypot(u,cell.y+.21)*1.65)
        const kick=Math.min(54,speed*(.24+.62*proximity)*(.65+.45*Math.random()))*(cell.leg?.42:1)
        const obj=new T.Group(),part=new T.Group()
        active.push({obj,part,owner,board:b.shards,cell,origin:b.s,s:b.s,x:b.x+cell.x,height:.94+cell.y,
          v:dir*Math.cos(travel)*kick,vx:dir*Math.sin(travel)*kick+kick*(.37*u+.06*side+.24*(Math.random()-.5)),
          vy:Math.min(10,.35+kick*(.1+.27*Math.random())*(1+cell.y*.45)),
          spin:dir*(2+kick*(.22+Math.random()*.59))*(cell.y<-.36?-1:1),
          twist:kick*(u*.59+Math.random()-.5),age:0})
      }
      c.foam={s:b.s,x:b.x+contact,side,speed,travel,direction:dir}
      scatter?.('foam',c.foam);c.speed*=.9996
      return true
    }
    return false
  }
  function hitWheel(c){
    if(!wheels.size||c.service||c.pit||c.air?.height>.7||Math.abs(c.speed)<3)return
    for(const f of wheels){
      if(f.height>.88||f.age<.68||f.age<f.nextContact)continue
      const ds=wrap(f.s-c.s+length/2)-length/2,dx=f.x-c.x
      if(Math.abs(ds)>3.2||Math.abs(dx)>3.2)continue
      const yaw=c.yaw+(c.condition.rotation||0),cs=Math.cos(yaw),sn=Math.sin(yaw)
      const across=dx*cs-ds*sn,along=ds*cs+dx*sn
      if(Math.abs(across)>1.31||Math.abs(along)>2.75)continue
      const relative=c.speed*Math.cos(c.yaw)-f.v,side=Math.sign(across)||1
      if(Math.abs(relative)<3)continue
      const force=Math.min(1,Math.abs(relative)/75),normal=force*(Math.abs(across)>.46?20:10)
      f.asleep=false;f.reported=false;f.age=0;f.nextContact=1.25;f.v+=relative*.61
      f.vx=side*(1.8+force*6);f.vy=1.5+force*5;f.spin=side*(8+force*18);f.tilt=0
      return {side,along:Math.sign(along),wheel:true,normal,force,dv:-relative*.09,dx:-side*.21*force,spin:-side*force,sideSpeed:-side*force*3}
    }
  }
  function release(car,event,source=parts,owner=car){
    const {index,side,normal,speed}=event,c=event.s==null?car:event
    const wheel=index<4,sign=wheel?(index%2?1:-1):side||1
    const obj=source[index].clone(true)
    obj.visible=true;obj.scale.setScalar(1);obj.rotation.set(0,0,0)
    obj.traverse(o=>{o.castShadow=false;if(o.isSprite)o.visible=false})
    const root=new T.Group();root.add(obj);scene.add(root)
    const z=wheel?(index<2?1.54:-1.58):index===4?2.4:-2.08
    const h=wheel?.365:index===4?.18:.73
    obj.position.set(0,0,0)
    // The part starts on the tilted chassis, but inherits the centre of mass
    // velocity, not the direction the spinning nose happens to face.
    const air=c.air,travel=c.travel??c.yaw,omega=clamp(c.omega||0,-9,9)
    const pitch=air?.pitch??c.airPitch??0,roll=air?.roll??c.airRoll??0
    const offset=new T.Vector3(wheel?sign*(z>0?.84:.79):0,h-.36,-z)
    obj.rotation.set(pitch,-c.yaw,roll,'YXZ');offset.applyEuler(obj.rotation)
    const v=speed*(wheel?.92:.71),kick=Math.min(9,normal*.18),impact=wheel?.67:1
    const f={obj:root,part:obj,wheel,source,owner,origin:c.s,s:wrap(c.s-offset.z),x:c.x+offset.x,
      height:Math.max(wheel?.365:.145,.36+offset.y+(air?.height??c.height??0)),
      vx:v*Math.sin(travel)+(c.drift||0)-omega*offset.z*.58+sign*(2+kick*impact),
      vy:clamp((air?.vz||0)+1.85+kick*(wheel?.55:1.05),-4,11),v:v*Math.cos(travel)-omega*offset.x,
      spin:sign*Math.max(6,Math.min(34,Math.abs(speed)*.37+kick)),tilt:0,age:0}
    active.push(f)
    if(wheel)wheels.add(f)
    scatter?.(wheel?'rubber':'carbon',{...f,speed:Math.abs(speed),side:sign,travel,direction:Math.sign(speed),normal})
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
        const tilt=f.tilt||0
        const r=f.part.rotation
        const radius=f.wheel?.364-.17*tilt:f.board?f.cell.depth+.78*f.cell.radius*Math.abs(Math.cos(r.x)):
          .145+Math.abs(Math.sin(r.z)*Math.cos(r.x))*.59+.15*Math.abs(Math.sin(r.x))
        // Broadside foam brakes hard in the air. The centre of pressure moves
        // as it flips, so a clipped corner flutters instead of spinning rigidly.
        if(f.board&&f.height>radius){
          const face=Math.cos(r.x)*Math.cos(r.y),pressure=Math.min(1,f.v*f.v/625)
          f.vy+=h*pressure*9*Math.sin(2*r.x);f.vx+=h*pressure*7*Math.sin(2*r.y)
          f.spin+=h*pressure*17*Math.sin(r.x+.5);f.pressure=.38+.083*Math.abs(f.v)*Math.abs(face)+.08/f.cell.radius
          f.vy-=h*f.vy*(.41+Math.abs(Math.sin(r.x))*.75)
        }
        f.vy-=9.81*h;f.height+=f.vy*h
        const ground=f.height<=radius
        if(ground){
          if(f.vy< -3.5&&!f.wheel&&!f.board)scatter?.('carbon',{...f,height:radius,speed:Math.abs(f.v),side:Math.sign(f.vx),travel:0,direction:Math.sign(f.v),normal:6})
          f.height=radius;f.vy=f.vy<-.8?-f.vy*(f.wheel?.49:f.board?.29:.21):0
          if(f.wheel&&!f.vy)f.tilt=clamp(tilt+h*clamp((24-Math.abs(f.v))*.09,.14,1.9),0,1)
          // Ignore the initial contact, airborne passes and pieces sliding
          // off the road. A leg or a speck of foam is not an obstruction.
          if(f.owner&&!f.reported&&!f.vy&&f.age>.16&&Math.abs(f.vx)<1.4&&Math.abs(f.v)<(f.wheel?12:4)&&
             Math.abs(f.x)<roadHalf&&(!f.board||!f.board.reported&&!f.cell.leg&&f.cell.radius>=.105)){
            reportDebris(f.owner,f.board?'foam':f.wheel?'wheel':'wing',f.s,f.x)
            f.reported=true
            if(f.board)f.board.reported=true
          }
        }
        const drag=Math.exp(-h*(ground?(f.wheel?.74+tilt*2.6:3.7):f.board?f.pressure||.25:f.wheel?.12:.38+.63*Math.abs(Math.sin(r.x))))
        f.v*=drag;f.vx*=drag;f.spin*=drag
        const side=Math.sign(f.x)||1,edge=Math.abs(tracksideX(f.s,side*barrierX))-(f.wheel?.38:f.board?f.cell.radius:.85)
        if(Math.abs(f.x)>edge){
          f.x=side*edge
          if(f.vx*side>0){f.vx*=-.46;f.v*=.81;f.spin*=-.73}
        }
        if(f.wheel){
          r.order='YZX';r.x-=h*Math.hypot(f.v,f.vx)*Math.sign(f.v)/.364
          r.y+=angleDelta(-Math.atan2(f.vx,Math.abs(f.v)+.05)-r.y)*h*(ground?7:2)
          const lean=Math.sign(f.spin)*(tilt*Math.PI/2+.21*(1-tilt)*Math.sin(f.age*12))
          r.z+=angleDelta(lean-r.z)*h*12
        }
        else if(f.board){
          r.order='YXZ';r.y+=h*f.twist;r.x+=h*f.spin
          f.twist*=Math.exp(-h*(ground?5:.82))
          if(!ground)r.z+=h*Math.sin(f.age*11)*f.twist*.31
          else{
            const flat=Math.PI/2+Math.round((r.x-Math.PI/2)/Math.PI)*Math.PI
            r.x+=(flat-r.x)*(1-Math.exp(-h*18));r.z*=Math.exp(-h*16)
          }
        }else{
          r.order='YXZ';r.y+=h*f.spin*.58;r.x+=h*f.spin*.67;r.z+=h*f.spin*.42
          if(ground){
            const settle=1-Math.exp(-h*16)
            r.x+=(Math.round(r.x/Math.PI)*Math.PI-r.x)*settle
            r.z+=(Math.round(r.z/Math.PI)*Math.PI-r.z)*settle
          }
        }
        if(ground&&!f.vy&&Math.hypot(f.v,f.vx,f.spin)<.05&&(!f.wheel||tilt===1)){
          f.asleep=true
          if(f.board){r.x=Math.PI/2+Math.round((r.x-Math.PI/2)/Math.PI)*Math.PI;r.z=0;f.height=f.cell.depth+.005}
        }
      }
      at(f.s,f.x,f.height,position);f.obj.position.copy(position)
      f.obj.rotation.set(Math.atan(hill[Math.floor(f.s)]),-heading(f.s)-Math.PI/2,0,'YXZ')
      if(f.board){f.board.write(f);updating.add(f.board)}
    }
    for(const batch of updating)batch.finish()
    updating.clear()
    return moving
  }
  function drop(source){
    for(let i=active.length-1;i>=0;i--)if(active[i].source===source){wheels.delete(active[i]);scene.remove(active[i].obj);active.splice(i,1)}
  }
  function sweep(s){
    const near=pos=>Math.abs(wrap(pos-s+length/2)-length/2)<90
    for(const f of active)if(f.board&&near(f.s))f.board.swept=true
    for(let i=active.length-1;i>=0;i--){
      const f=active[i]
      if(f.board?!f.board.swept:!near(f.s))continue
      if(!f.board){wheels.delete(f);scene.remove(f.obj)}
      active.splice(i,1)
    }
    for(const b of boards)if(b.shards?.swept){
      b.shards.dispose();b.shards=null;b.obj.visible=false
    }
  }
  return {clear,update,release,drop,hit,hitWheel,sweep}
}
