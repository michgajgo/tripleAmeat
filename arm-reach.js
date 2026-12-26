import * as T from 'three'

// Two bones of fixed length from a palm glued to the wheel to a shoulder in the
// seat. The palm never moves to suit the arm: beyond full stretch the shoulder
// comes forward instead, as a driver's does. Everything is in cabin space.
export const FOREARM=.36,UPPER=.315
export function armReach(sign){
  const axis=new T.Vector3(),hang=new T.Vector3(.4*sign,-.8,-.1),pole=hang.clone(),next=new T.Vector3(),ahead=new T.Vector3()
  const elbow=new T.Vector3(),shoulder=new T.Vector3()
  // wrist and seat: where the palm ends and the shoulder rests. hand: unit
  // vector out of the back of the palm, the way a straight wrist would point.
  return (wrist,seat,hand)=>{
    shoulder.copy(seat);axis.subVectors(shoulder,wrist)
    const span=axis.length(),reach=Math.min(FOREARM+UPPER-.004,Math.max(Math.abs(FOREARM-UPPER)+.02,span))
    axis.divideScalar(span)
    if(reach!==span)shoulder.copy(wrist).addScaledVector(axis,reach)
    const along=(FOREARM*FOREARM-UPPER*UPPER+reach*reach)/(2*reach),rise=Math.sqrt(Math.max(0,FOREARM*FOREARM-along*along))
    // Let the elbow follow the hand as the upper grip rises. This keeps the
    // wrist below 65 degrees of flexion even at full lock under lateral load.
    next.copy(hang).addScaledVector(hand,.55).addScaledVector(axis,-axis.dot(next))
    // Close to a straight line every elbow fits. Keep the last one.
    if(next.lengthSq()>.02)pole.copy(next)
    pole.addScaledVector(axis,-pole.dot(axis)).normalize()
    elbow.copy(wrist).addScaledVector(axis,along).addScaledVector(pole,rise)
    ahead.subVectors(elbow,wrist).divideScalar(FOREARM)
    return {elbow,shoulder,along:ahead,bend:Math.acos(Math.max(-1,Math.min(1,ahead.dot(hand))))}
  }
}
