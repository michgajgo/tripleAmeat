// Timings are visual approximations. Only model energy states the game has:
// reduced output, cut-out and sudden slowing. There is no on-track recharge.
export function rearSignals(){
  return {heat:0,glow:0,flame:0,cut:0,mode:0,phase:0,lit:false,powered:false}
}
export function updateRear(r,dt,speed,loaded,overrun,powerFraction,decel,rain){
  const moving=speed>11
  if(!moving){r.heat=r.flame=r.cut=0}
  // The visible metal cools much more slowly than unburnt fuel is spent.
  const target=moving&&loaded?Math.min(1,speed/52):0
  r.glow+=(target-r.glow)*(1-Math.exp(-dt/(target>r.glow?.52:1.6)))
  // Sustained load heats the exhaust. A sudden lift can burn residual fuel
  // once, then a fresh hot run is needed before the next afterfire.
  r.flame=Math.max(0,r.flame-dt/.22)
  if(overrun&&speed>36&&r.heat>.75){
    r.flame=1
    r.heat=0
  }else if(loaded&&speed>32)r.heat=Math.min(1,r.heat+dt*.52)
  else r.heat=Math.max(0,r.heat-dt*.95)

  const powered=powerFraction>.01
  if(moving&&((r.powered&&!powered)||decel>12))r.cut=1.1
  else r.cut=Math.max(0,r.cut-dt)
  r.powered=powered
  const mode=rain?3:!moving?0:r.cut>0?2:powered&&powerFraction<.98?1:0
  r.phase=mode!==r.mode?0:(r.phase+dt)%(mode===3?.4:1.05)
  r.mode=mode
  r.lit=mode===3?r.phase<.2:mode>0&&(r.phase<.13||mode===2&&r.phase>=.24&&r.phase<.37)
}
