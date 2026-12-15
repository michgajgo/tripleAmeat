import {length,wrap,clamp,bend,limit,hill,runoff} from './track.js'

export const step=.002
const ratios=[0,29,42,53,63,72,80,88,96]
export function newCar(){
  return {s:0,x:0,speed:0,yaw:0,steer:0,gear:1,rpm:3700,lap:1,elapsed:0,shift:0,impact:0,braking:false,gas:0,rough:false,lock:false}
}
export function advance(c,input,assist,lapCompleted,pulse){
  const i=Math.floor(c.s),v=c.speed,k=bend[i],outside=Math.abs(c.x),off=outside>7.25
  const gravel=off&&runoff(i),grip=off?(gravel?.46:.63):1
  const steerLimit=clamp(1.5-v*.012,.4,1)
  const steerTarget=clamp(input.steer+(assist?bend[Math.floor(wrap(i+v*.15))]*v*v/45:0),-1,1)
  c.steer+=clamp(steerTarget-c.steer,-step*3.85,step*3.85)
  if(!c.lock&&Math.abs(c.steer)>.993){c.lock=true;pulse(.92,92)}
  if(Math.abs(c.steer)<.86)c.lock=false
  if(!input.gas&&!c.elapsed&&!c.speed)return
  const brake=assist&&v>limit[i]?1:input.brake
  c.braking=brake>0;c.gas=brake?0:input.gas
  const drag=.00102*v*v+.49+(off?(gravel?6.8:3.1)+v*.13:0)+Math.abs(c.yaw)*6
  const thrust=(15.3-v*.056)*grip*c.gas*(c.shift>.046?.25:1)
  c.speed=clamp(v+(thrust-brake*(27+v*.105)*grip-drag-hill[i]*9.81)*step,0,96)
  // Local heading relative to the racing line. The assist feeds forward curvature, not throttle.
  const yawRate=clamp(v*.103*c.steer*steerLimit,-(24+.0045*v*v)*grip/Math.max(1,v),(24+.0045*v*v)*grip/Math.max(1,v))
  const requested=assist ? input.steer*clamp(v*.022,0,.36)-c.x*.058 : 0
  const turn=assist?(requested-c.yaw)*5.2+(yawRate-v*k)*.18:yawRate-v*k-c.yaw*1.8
  c.yaw=clamp(c.yaw+turn*step,-.63,.63)
  c.x+=Math.sin(c.yaw)*v*step
  c.impact=Math.max(0,c.impact-step)
  if(Math.abs(c.x)>12.25){
    if(c.impact<=0){pulse(1,130);c.speed*=.56;c.impact=.4}
    c.yaw=-Math.sign(c.x)*.17;c.x=Math.sign(c.x)*12.24
  }
  c.rough=off||outside>6.15&&Math.abs(k)>.0023
  c.shift=Math.max(0,c.shift-step)
  if(!c.shift){
    if(c.gear<8&&v>ratios[c.gear]*.975){c.gear++;c.shift=.09;pulse(.24,22)}
    else if(c.gear>1&&v<ratios[c.gear-1]*.87){c.gear--;c.shift=.075}
  }
  const target=3700+v/ratios[c.gear]*8500+c.gas*450+(c.shift>.035?-710:0)
  c.rpm+=(target-c.rpm)*step*24
  const distance=v*Math.cos(c.yaw)*step
  c.s+=distance;c.elapsed+=step
  if(c.s>=length){c.s-=length;lapCompleted(c.elapsed);c.elapsed=0;c.lap++}
}
