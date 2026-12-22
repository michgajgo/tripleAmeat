// Swept oriented rectangles on the road ribbon. Checking the four separating
// axes over a whole host interval catches a crossing between two packets.
function sweep(ds,dx,vs,vx,a,b,window){
  let enter=-Infinity,exit=Infinity,axis,nearest,depth=Infinity
  for(const yaw of [a,b])for(const angle of [yaw,yaw+Math.PI/2]){
    const ns=Math.cos(angle),nx=Math.sin(angle)
    const radius=t=>2.47*Math.abs(Math.cos(angle-t))+.97*Math.abs(Math.sin(angle-t))
    const extent=radius(a)+radius(b),gap=ds*ns+dx*nx,closing=vs*ns+vx*nx
    const overlap=extent-Math.abs(gap)
    if(overlap<depth){depth=overlap;nearest={ns,nx,sign:Math.sign(gap)||1}}
    if(Math.abs(closing)<.0001){if(overlap<0)return;continue}
    const start=(gap-Math.sign(closing)*extent)/closing,end=(gap+Math.sign(closing)*extent)/closing
    if(start>enter){enter=start;axis={ns,nx,sign:Math.sign(closing)}}
    exit=Math.min(exit,end)
    if(enter>exit||enter>0||exit< -window)return
  }
  const {ns,nx,sign}=enter>=-window?axis:nearest
  const normal=(ns*vs+nx*vx)*sign
  if(normal<-.15)return
  const t=Math.max(-window,enter)
  return {ns:ns*sign,nx:nx*sign,normal:Math.max(0,normal),s:ds-vs*t,x:dx-vx*t,depth:Math.max(0,depth)}
}

export function resolvePairs(cars,length,now,contacts,send){
  const window=Math.min(.085,Math.max(.012,(now-(contacts.last??now-45))*.001))
  contacts.last=now
  for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++){
    const left=cars[i],right=cars[j],a=left[1],b=right[1],ta=left[2],tb=right[2]
    const ageA=(now-ta)*.001,ageB=(now-tb)*.001
    const gap=Math.abs(a.s-b.s)
    if(!ageA&&!ageB&&Math.min(gap,length-gap)>5.5+(Math.abs(a.v)+Math.abs(b.v))*window)continue
    if(a.service||b.service||ageA>.19||ageB>.19||a.divided!==b.divided||Math.abs((a.air?.height||a.height||0)-(b.air?.height||b.height||0))>1.1)continue
    const id=left[0],other=right[0]
    const alongA=a.v*Math.cos(a.travel??a.yaw),alongB=b.v*Math.cos(b.travel??b.yaw)
    let ds=b.s+alongB*ageB-a.s-alongA*ageA
    ds-=Math.round(ds/length)*length
    const lateralA=a.v*Math.sin(a.travel??a.yaw),lateralB=b.v*Math.sin(b.travel??b.yaw)
    const dx=b.x+lateralB*ageB-a.x-lateralA*ageA
    const key=id+'|'+other,vs=alongA-alongB,vx=lateralA-lateralB
    if(Math.abs(ds)>5.5+Math.abs(vs)*window||Math.abs(dx)>5.5+Math.abs(vx)*window){contacts.delete(key);continue}
    if(now<(contacts.get(key)||0))continue
    const hit=sweep(ds,dx,vs,vx,a.yaw,b.yaw,window)
    if(!hit)continue
    const {ns,nx,normal,s,x,depth}=hit
    if(normal<.35&&contacts.has(key))continue
    const impulse=Math.min(6,Math.max(.45,normal*.56)),brake=Math.max(impulse,normal-impulse+.65)
    const push=Math.min(.86,.035+.48*depth+normal*.025)
    const force=Math.min(1,.08+normal/21)
    function response(car,sign){
      const cs=Math.cos(car.yaw),sn=Math.sin(car.yaw)
      const offset=(x*cs-s*sn)*sign,station=(s*cs+x*sn)*sign
      const along=Math.max(-1,Math.min(1,station/2.5)),side=Math.abs(offset)<.24?0:Math.sign(offset)
      const fore=ns*cs+nx*sn,across=nx*cs-ns*sn
      // Exposed wheels hook on a side hit, converting relative speed to yaw.
      const rearOverlap=station>3.7&&station<5.25&&vs*sign>13
      const hook=rearOverlap&&Math.abs(offset)>1.2&&Math.abs(offset)<1.96
      // Nose riding up a rear tyre produces a pitch moment, unlike two
      // exposed wheels interlocking at a much wider lateral offset.
      const ramp=rearOverlap&&Math.abs(offset)>.5&&Math.abs(offset)<=1.2&&normal>23&&Math.abs(fore)>.88
      const wheel=ramp||hook||Math.abs(offset)>1.28&&Math.abs(station)<3.95&&Math.abs(across)>.54
      const scrub=wheel?Math.min(11,Math.abs(vs*nx-vx*ns)*.23)*Math.min(1,normal/3):0
      const moment=(Math.max(-1,Math.min(1,offset))*fore-Math.max(-1.6,Math.min(1.6,station*.55))*across)*sign
      const spin=Math.max(-3,Math.min(3,moment*normal*.075))
      const dv=-sign*ns*(sign*ns*Math.sign(car.v||1)>0?brake:impulse)-Math.abs(nx)*Math.sign(car.v)*(impulse*.15+scrub*.36)
      return {dv,dx:-sign*nx*push,force,side,along,spin,normal:normal+scrub,wheel,ramp,sideSpeed:-sign*nx*Math.min(9,normal*.48)}
    }
    send(id,response(a,1));send(other,response(b,-1))
    contacts.set(key,now+230)
  }
}
