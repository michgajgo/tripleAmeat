import {Vector3} from 'three'
import {at,clamp} from './track.js'

// Sample the ribbon the wheels are on, not the nearest point in world space
// (two parts of Suzuka can have identical X/Z). Preserve yaw through spins.
const rear=new Vector3(),nose=new Vector3()
function slope(from,to){
  return (to.y-from.y)/Math.max(1,Math.hypot(to.x-from.x,to.z-from.z))
}
export function roadAttitude(s,x,offset,speed,out){
  const alignment=Math.cos(offset)
  at(s-1.58,x,0,rear);at(s+1.54,x,0,nose)
  const grade=slope(rear,nose)*alignment
  out.grade=grade
  out.preview=0
  if(speed<=0||alignment<=0)return
  // The driver scans slightly further up the hill with speed. Only pitch
  // anticipates a crest; there is no automatic steering or corner yaw.
  const reach=5+Math.min(speed,100)*.29
  at(s+reach,x,0,rear)
  const change=Math.atan(slope(nose,rear)*alignment)-Math.atan(grade)
  out.preview=clamp(change*.56,-.034,.034)*clamp(speed/20,0,1)*alignment
}
