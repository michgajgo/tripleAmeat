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
  flurry:{label:'적은 눈',cloud:.69,rain:0,snow:.24,wind:.26},
  snow:{label:'중간 눈',cloud:.87,rain:0,snow:.59,wind:.48},
  blizzard:{label:'많은 눈',cloud:.98,rain:0,snow:1,wind:.86},
}
const ORDER=Object.keys(WEATHER),WEIGHTS=[.3,.23,.14,.13,.08,.055,.04,.025]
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
  let wet=0,pack=0,env
  function pick(exclude){
    const options=ORDER.filter(k=>k!==exclude),weights=options.map(k=>WEIGHTS[ORDER.indexOf(k)])
    let roll=random()*weights.reduce((a,b)=>a+b,0)
    for(let i=0;i<options.length;i++){roll-=weights[i];if(roll<=0)return options[i]}
    return options.at(-1)
  }
  function measure(){
    const cloud=mix(from.cloud,to.cloud,blend),rain=mix(from.rain,to.rain,blend),wind=mix(from.wind,to.wind,blend)
    const snow=mix(from.snow||0,to.snow||0,blend)
    const angle=(time-.25)*Math.PI*2,elev=Math.sin(angle)
    const raw=[-Math.cos(angle),elev*1.5,.10+.05*Math.cos(angle)],len=Math.hypot(...raw)
    const day=smoothstep(-.06,.22,elev)
    const dusk=Math.max(0,1-Math.abs(elev)/.34)**1.2
    const night=1-day
    const lightLevel=(.245+.755*day)*(1-.30*cloud)*(1-.15*rain)
    const skyTint=mix3([.62,.75,1.08],[1,1,1],day)
    const warm=mix3(skyTint,[1,.80,.66],clamp(dusk*(1-cloud*.75)*.55,0,1))
    const dark=clamp((.12-elev)/.09,0,1),rainy=clamp((rain+snow-.03)/.12,0,1),lamp=Math.max(dark,rainy)
    const fogDay=mix3([.74,.813,.87],[.46,.51,.57],clamp(cloud*.55+rain*.55,0,1))
    const fogColor=mix3([.05,.072,.118],mix3(fogDay,[.78,.84,.89],snow),day)
    const warmFog=dusk*(1-cloud*.65)*.55
    fogColor[0]+=warmFog*.24;fogColor[1]+=warmFog*.10;fogColor[2]+=warmFog*.015
    return {
      time,weather:current,label:WEATHER[current].label,
      cloud,rain,wind,wet,snow,pack,
      sunDir:[raw[0]/len,raw[1]/len,raw[2]/len],sunElevation:elev,
      day,night,dusk,lightLevel,skyTint:warm,
      sunIntensity:2.5*day*(1-.78*cloud)*(1-.25*rain),
      sunColor:mix3([1,.945,.867],[1,.58,.30],clamp(dusk*(1-.6*cloud),0,1)),
      hemiIntensity:(.52+.46*day)*(1-.22*cloud),
      hemiSky:mix3([.34,.44,.68],[.878,.925,1],day),
      hemiGround:mix3([.15,.17,.23],mix3([.41,.37,.35],[.78,.82,.9],pack),day),
      envIntensity:(.4+.51*day)*(1-.33*cloud)+.095*pack,
      // Rain extinction in inverse metres, independent of the graphics draw distance.
      fogColor,rainFog:.0115*smoothstep(.25,1,rain)+.014*snow**1.35,
      sunPower:day*(1-.7*cloud)*(1-.2*rain),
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
          from={cloud:env.cloud,rain:env.rain,snow:env.snow,wind:env.wind}
          current=pick(current);to={...WEATHER[current]}
          blend=0;elapsed=0;duration=rollDuration()
        }
        // Loose powder compacts into a slower-changing layer. Rain washes it away.
        const targetPack=to.snow||0
        pack+=(targetPack-pack)*(1-Math.exp(-dt/(targetPack>pack?5:to.rain?7:22)))
        if(pack<.0001&&!targetPack)pack=0
        const targetWet=clamp(to.rain*1.12,0,1)
        wet+=(targetWet-wet)*(1-Math.exp(-dt/(targetWet>wet?3:20)))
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
    from={cloud:env.cloud,rain:env.rain,snow:env.snow,wind:env.wind}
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
        current='clear';from={...WEATHER.clear};to={...WEATHER.clear};blend=1;elapsed=0;duration=rollDuration();wet=pack=0
      }
    }else if(wasWeather){
      from={cloud:env.cloud,rain:env.rain,snow:env.snow,wind:env.wind}
      current='clear';to={...WEATHER.clear};blend=1;elapsed=0;duration=rollDuration()
    }
    env=measure()
    return env
  }
  function snapshot(){
    return {time,current,from:{...from},to:{...to},blend,elapsed,duration,wet,pack,fixedTime:timeLocked,fixedWeather:weatherLocked}
  }
  function applySnapshot(state){
    if(!state||typeof state!=='object')return env
    if(Number.isFinite(state.time))time=((state.time%1)+1)%1
    if(Object.hasOwn(WEATHER,state.current))current=state.current
    if(state.from)from={cloud:+state.from.cloud||0,rain:+state.from.rain||0,wind:+state.from.wind||0,snow:clamp(+state.from.snow||0,0,1)}
    if(state.to)to={cloud:+state.to.cloud||0,rain:+state.to.rain||0,wind:+state.to.wind||0,snow:clamp(+state.to.snow||0,0,1)}
    if(Number.isFinite(state.blend))blend=clamp(state.blend,0,1)
    if(Number.isFinite(state.elapsed))elapsed=Math.max(0,state.elapsed)
    if(Number.isFinite(state.duration))duration=clamp(state.duration,WEATHER_MIN,WEATHER_MAX)
    if(Number.isFinite(state.wet))wet=clamp(state.wet,0,1)
    pack=Number.isFinite(state.pack)?clamp(state.pack,0,1):0
    timeLocked=!!state.fixedTime;weatherLocked=!!state.fixedWeather
    env=measure()
    return env
  }
  return {advance,randomizeTime,cycleWeather,randomizeWeather,setFixed,snapshot,applySnapshot,get env(){return env},get fixedTime(){return timeLocked},get fixedWeather(){return weatherLocked}}
}
