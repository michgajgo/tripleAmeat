let centre,angle,steer=0,sampleAt=0

export function recenter(){centre=undefined;steer=sampleAt=0}
export function tiltAxis(){return performance.now()-sampleAt<350?steer:0}

function orientation(event){
  const screenAngle=screen.orientation?.angle??window.orientation??0
  const lateral=screenAngle%180?event.beta:event.gamma
  if(!Number.isFinite(lateral))return
  const value=screenAngle===90||screenAngle===180?-lateral:lateral
  if(centre===undefined||angle!==screenAngle){angle=screenAngle;centre=value;steer=0}
  const delta=(value-centre+540)%360-180
  const raw=Math.sign(delta)*Math.min(1,Math.max(0,Math.abs(delta)-1.6)/26)
  const now=performance.now()
  steer+=(raw-steer)*(1-Math.exp(-Math.max(1,now-sampleAt)/42));sampleAt=now
}

export async function listenTilt(enabled){
  window.removeEventListener('deviceorientation',orientation)
  recenter()
  if(!enabled)return true
  const sensor=window.DeviceOrientationEvent
  if(!sensor)return false
  try{
    if(sensor.requestPermission&&await sensor.requestPermission()!=='granted')return false
    window.addEventListener('deviceorientation',orientation)
    return true
  }catch{return false}
}
