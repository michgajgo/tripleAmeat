// World clock and weather. A full day lasts DAY_SECONDS of real driving time.
// Weather holds for a random WEATHER_MIN..WEATHER_MAX seconds, then changes.
// Settings can lock time to sunny noon or lock weather to clear; unlocking
// resumes the normal flow from that exact moment.
export const DAY_SECONDS=1200
export const WEATHER_MIN=180
export const WEATHER_MAX=300
export const FIXED_TIME=.5
export const WEATHER={
  clear:{label:'맑음',cloud:.15,rain:0,wind:.18},
  cloudy:{label:'흐림',cloud:.62,rain:0,wind:.34},
  light:{label:'적은 비',cloud:.72,rain:.21,wind:.39},
  rain:{label:'중간 비',cloud:.88,rain:.61,wind:.55},
  storm:{label:'강한 비',cloud:1,rain:1,wind:.92},
}
const ORDER=Object.keys(WEATHER),WEIGHTS=[.38,.26,.15,.13,.08]
const mix=(a,b,t)=>a+(b-a)*t
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
function smoothstep(a,b,x){const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
const mix3=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]

export function createConditions({random=Math.random,time=8/24,weather='clear',fixedTime=false,fixedWeather=false}={}){
  time=((time%1)+1)%1
  let timeLocked=!!fixedTime,weatherLocked=!!fixedWeather
  if(timeLocked)time=FIXED_TIME
  let current=Object.hasOwn(WEATHER,weather)&&!weatherLocked?weather:'clear'
  let from={...WEATHER[current]},to={...WEATHER[current]},blend=1
  const rollDuration=()=>WEATHER_MIN+random()*(WEATHER_MAX-WEATHER_MIN)
  let elapsed=0,duration=rollDuration()
  let wet=0,env
  function pick(exclude){
    const options=ORDER.filter(k=>k!==exclude),weights=options.map(k=>WEIGHTS[ORDER.indexOf(k)])
    let roll=random()*weights.reduce((a,b)=>a+b,0)
    for(let i=0;i<options.length;i++){roll-=weights[i];if(roll<=0)return options[i]}
    return options.at(-1)
  }
  function measure(){
    const t=smoothstep(0,1,blend)
    const cloud=mix(from.cloud,to.cloud,t),rain=mix(from.rain,to.rain,t),wind=mix(from.wind,to.wind,t)
    const angle=(time-.25)*Math.PI*2,elev=Math.sin(angle)
    // An inclined solar arc keeps the direction of illumination continuous
    // through noon. Diffuse twilight outlasts direct sun after sunset.
    const raw=[-Math.cos(angle),elev*.84,elev*.54259],len=Math.hypot(...raw)
    const day=smoothstep(-.17,.24,elev)
    const direct=smoothstep(-.012,.22,elev)
    const dusk=smoothstep(-.19,.025,elev)*(1-smoothstep(.025,.38,elev))
    const twilight=dusk*(1-.81*cloud)
    const night=1-day
    const lightLevel=(.23+.77*day)*(1-.28*cloud)*(1-.16*rain)
    const skyTint=mix3([.66,.76,1.06],[1-.09*rain,1-.045*rain,1],day)
    const warm=mix3(skyTint,[1.09,.84,.68],twilight*.67)
    const dark=1-smoothstep(.012,.16,elev),rainy=smoothstep(.025,.19,rain),lamp=Math.max(dark,rainy)
    const fogDay=mix3([.77,.854,.935],[.475,.523,.59],clamp(cloud*.54+rain*.51,0,1))
    const horizon=mix3([.057,.081,.137],fogDay,day)
    const fogColor=mix3(horizon,[.88,.554,.374],twilight*.66)
    const transmission=direct*(1-.94*cloud**1.8)*(1-.55*rain)
    return {
      time,weather:current,label:WEATHER[current].label,
      cloud,rain,wind,wet,
      sunDir:[raw[0]/len,raw[1]/len,raw[2]/len],sunElevation:elev,
      day,night,dusk,lightLevel,skyTint:warm,
      sunIntensity:2.47*transmission,
      sunColor:mix3([1,.95,.895],[1,.535,.24],twilight),
      hemiIntensity:(.47+.51*day)*(1+.19*cloud-.25*rain),
      hemiSky:mix3([.32,.43,.69],mix3([.823,.907,1],[.84,.86,.92],cloud),day),
      hemiGround:mix3([.15,.17,.23],[.41,.37,.35],day),
      envIntensity:(.4+.51*day)*(1-.33*cloud),
      // Rain extinction in inverse metres, independent of the graphics draw distance.
      fogColor,rainFog:.0102*smoothstep(.25,1,rain),
      sunPower:transmission,
      lamp,lightsOn:lamp>.04,
      fixedTime:timeLocked,fixedWeather:weatherLocked,
    }
  }
  env=measure()
  function advance(dt=0){
    if(dt>0){
      if(!timeLocked)time=(time+dt/DAY_SECONDS)%1
      if(weatherLocked){
        elapsed=0
        wet+=(0-wet)*(1-Math.exp(-dt/24))
      }else{
        elapsed+=dt
        blend=Math.min(1,blend+dt/6)
        if(elapsed>=duration){
          from={cloud:env.cloud,rain:env.rain,wind:env.wind}
          current=pick(current);to={...WEATHER[current]}
          blend=0;elapsed=0;duration=rollDuration()
        }
        // Water follows the visible rain, not the next forecast. Evaporation
        // takes longer under clouds and after sundown.
        const targetWet=clamp(mix(from.rain,to.rain,smoothstep(0,1,blend))*1.12,0,1)
        const dryTime=31-13*env.sunPower-4*env.wind
        wet+=(targetWet-wet)*(1-Math.exp(-dt/(targetWet>wet?3:dryTime)))
      }
    }
    env=measure()
    return env
  }
  // Jump the clock to a clearly different random time. Time keeps flowing afterwards.
  function randomizeTime(){
    if(timeLocked)return env
    let next=random()
    for(let i=0;i<10;i++){
      const gap=Math.abs(next-time)
      if(Math.min(gap,1-gap)>=.08)break
      next=random()
    }
    const gap=Math.abs(next-time)
    if(Math.min(gap,1-gap)<.08)next=(time+.5)%1
    time=next
    env=measure()
    return env
  }
  // The HUD steps through the choices in order. Natural changes stay random.
  function cycleWeather(){
    return changeWeather(ORDER[(ORDER.indexOf(current)+1)%ORDER.length])
  }
  function randomizeWeather(){return weatherLocked?env:changeWeather(pick(current))}
  function changeWeather(choice){
    if(weatherLocked)return env
    from={cloud:env.cloud,rain:env.rain,wind:env.wind}
    current=choice;to={...WEATHER[current]}
    blend=0;elapsed=0;duration=rollDuration()
    env=measure()
    return env
  }
  // Fixed means sunny noon and clear skies. Turning a lock off lets the normal
  // clock and weather cycle continue from the current state without a jump.
  function setFixed({time:lockTime=timeLocked,weather:lockWeather=weatherLocked}={}){
    const wasTime=timeLocked,wasWeather=weatherLocked
    timeLocked=!!lockTime;weatherLocked=!!lockWeather
    if(timeLocked&&!wasTime)time=FIXED_TIME
    if(weatherLocked){
      if(!wasWeather||current!=='clear'||to.rain>0||blend<1){
        current='clear';from={...WEATHER.clear};to={...WEATHER.clear};blend=1;elapsed=0;duration=rollDuration();wet=0
      }
    }else if(wasWeather){
      from={cloud:env.cloud,rain:env.rain,wind:env.wind}
      current='clear';to={...WEATHER.clear};blend=1;elapsed=0;duration=rollDuration()
    }
    env=measure()
    return env
  }
  function snapshot(){
    return {time,current,from:{...from},to:{...to},blend,elapsed,duration,wet,fixedTime:timeLocked,fixedWeather:weatherLocked}
  }
  function applySnapshot(state){
    if(!state||typeof state!=='object')return env
    if(Number.isFinite(state.time))time=((state.time%1)+1)%1
    const layer=p=>({cloud:clamp(+p.cloud||0,0,1),rain:clamp(+p.rain||0,0,1),wind:clamp(+p.wind||0,0,1)})
    if(state.current&&!Object.hasOwn(WEATHER,state.current)){
      current='cloudy';from=layer(WEATHER.cloudy);to={...from}
    }else{
      if(state.current)current=state.current
      if(state.from)from=layer(state.from)
      if(state.to)to=layer(state.to)
    }
    if(Number.isFinite(state.blend))blend=clamp(state.blend,0,1)
    if(Number.isFinite(state.elapsed))elapsed=Math.max(0,state.elapsed)
    if(Number.isFinite(state.duration))duration=clamp(state.duration,WEATHER_MIN,WEATHER_MAX)
    if(Number.isFinite(state.wet))wet=clamp(state.wet,0,1)
    timeLocked=!!state.fixedTime;weatherLocked=!!state.fixedWeather
    env=measure()
    return env
  }
  return {advance,randomizeTime,cycleWeather,randomizeWeather,setFixed,snapshot,applySnapshot,get env(){return env},get fixedTime(){return timeLocked},get fixedWeather(){return weatherLocked}}
}
