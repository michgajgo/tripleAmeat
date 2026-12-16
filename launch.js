// The gantry and HUD share a monotonic clock, independent of physics catch-up.
export const RED_MS=5000,GREEN_MS=5000
export function startSignal(ms){
  if(ms<0||ms>=RED_MS+GREEN_MS)return 0
  return ms>=RED_MS?6:1+Math.floor(ms/1000)
}

// A little acceleration-induced seat travel, with a longer easing-out phase.
// At cruising speed keep a small amount of the wider view until lift-off.
export function seatLoad(load,car,dt){
  const v=Math.max(0,car.speed)
  const push=Math.min(1,Math.max(0,car.accel)/12)
  const hold=car.accel>=-.25?Math.min(1,v/75)*car.gas:0
  const target=car.braking?0:Math.min(1,v/7)*Math.min(1,.76*push+.55*hold)
  return load+(target-load)*-Math.expm1(-dt/(target>load?.22:.31))
}
