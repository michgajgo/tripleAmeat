// The host compares predicted track coordinates at one instant. Along-track
// distance keeps different levels of the Suzuka crossover independent.
export function resolvePairs(cars,length,now,contacts,send){
  for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++){
    const [id,a,ta]=cars[i],[other,b,tb]=cars[j]
    const ageA=(now-ta)*.001,ageB=(now-tb)*.001
    if(ageA>.19||ageB>.19)continue
    const alongA=a.v*Math.cos(a.yaw),alongB=b.v*Math.cos(b.yaw)
    let ds=b.s+alongB*ageB-a.s-alongA*ageA
    ds-=Math.round(ds/length)*length
    const lateralA=a.v*Math.sin(a.yaw),lateralB=b.v*Math.sin(b.yaw)
    const dx=b.x+lateralB*ageB-a.x-lateralA*ageA
    const key=id+'|'+other
    if(Math.abs(ds)>6.3||Math.abs(dx)>2.4){contacts.delete(key);continue}
    if(Math.abs(ds)>=4.95||Math.abs(dx)>=1.95||now<(contacts.get(key)||0))continue
    // Estimate the axis of first contact during the last host tick, even
    // when a fast trailing car has already passed the other car's bumper.
    const closingS=alongA-alongB,closingX=lateralA-lateralB
    const entryS=Math.abs(closingS)<.01?Infinity:(4.95-Math.sign(closingS)*ds)/Math.abs(closingS)
    const entryX=Math.abs(closingX)<.01?Infinity:(1.95-Math.sign(closingX)*dx)/Math.abs(closingX)
    const side=Math.min(entryS,entryX)<=.055?entryX<entryS:Math.abs(dx)/1.95>Math.abs(ds)/4.95
    const sign=(side?dx:ds)>=0?1:-1
    const approach=sign*(side?closingX:closingS)
    if(approach<-.3)continue
    const force=Math.min(1,.12+approach/22)
    const impulse=Math.min(6,Math.max(1.2,approach*.55))
    const push=side?sign*Math.min(.75,(1.95-Math.abs(dx))*.55+.025):0
    const drag=side?Math.min(3,impulse*.18):0
    // Keep the forward kick small. The striking car sheds the remaining
    // closing speed instead of driving straight through the car in front.
    const brake=Math.max(impulse,approach-impulse+1)
    send(id,{dv:side?-drag*Math.sign(a.v):sign>0?-brake:impulse,dx:-push,force})
    send(other,{dv:side?-drag*Math.sign(b.v):sign>0?impulse:-brake,dx:push,force})
    contacts.set(key,now+310)
  }
}
