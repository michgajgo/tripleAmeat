// The gantry and HUD share a monotonic clock, independent of physics catch-up.
export const RED_MS=5000,GREEN_MS=5000
// Only local AI races vary the hold after the fifth red light. Time trials
// and shared sessions preserve the fixed five-second clock.
export const raceRedTime=(random=Math.random)=>4200+Math.floor(2800*random())
export function raceSignal(ms,redMs){
  if(ms<0||ms>=redMs+GREEN_MS)return 0
  return ms>=redMs?6:Math.min(5,1+Math.floor(ms/1000))
}
export const startSignal=ms=>raceSignal(ms,RED_MS)
export function nextSignal(ms,redMs){
  if(ms<0)return 0
  if(ms<4000)return 1000*(1+Math.floor(ms/1000))
  return ms<redMs?redMs:redMs+GREEN_MS
}

// Clutch open: only the sound and wheel display follow the pedal. There is
// no tyre heat, hybrid demand or input carried into the first physics step.
export function gridRev(car,throttle,dt){
  const target=throttle>.04?Math.min(1,throttle):0
  if(!target&&!car.gas&&car.rpm===3800)return false
  car.gas+=(target-car.gas)*-Math.expm1(-dt/(target>car.gas?.054:.092))
  car.revTime=(car.revTime||0)+dt
  const limiter=Math.max(0,(car.gas-.91)/.09)*155*Math.sin(car.revTime*44)
  const rpm=3800+car.gas*7810+limiter
  car.rpm+=(rpm-car.rpm)*-Math.expm1(-dt/(rpm>car.rpm?.063:.098))
  if(!target&&car.rpm<3990){car.gas=0;car.rpm=3800;car.revTime=0}
  return car.gas>0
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
