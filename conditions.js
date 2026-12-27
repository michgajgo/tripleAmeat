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
  snowLight:{label:'적은 눈',cloud:.69,rain:0,wind:.38,snow:.2},
  snowMedium:{label:'중간 눈',cloud:.86,rain:0,wind:.59,snow:.55},
  snowHeavy:{label:'많은 눈',cloud:1,rain:0,wind:.94,snow:.95},
}
for(const w of Object.values(WEATHER))w.snow??=0
// Points on the clock offered by the time menu. The two sunsets share an hour.
export const MOMENTS={
  morning:{label:'아침',time:8/24},
  noon:{label:'낮',time:.5},
  sunset:{label:'노을',time:17.75/24,rose:0},
  rose:{label:'핑크 노을',time:17.75/24,rose:1},
  night:{label:'밤',time:21/24},
}
const ORDER=Object.keys(WEATHER),NORMAL=[.38,.26,.15,.13,.08],WINTER=[.34,.23,.14,.12,.07,.05,.03,.02]
const mix=(a,b,t)=>a+(b-a)*t
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
function smoothstep(a,b,x){const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
const mix3=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]

export function createConditions({random=Math.random,time=8/24,weather='clear',fixedTime=false,fixedWeather=false}={}){
  time=((time%1)+1)%1
  let timeLocked=!!fixedTime,weatherLocked=!!fixedWeather
  if(timeLocked)time=FIXED_TIME
  let current=Object.hasOwn(WEATHER,weather)&&!weatherLocked?weather:'clear'
  let snowEnabled=!!WEATHER[current].snow
  let from={...WEATHER[current]},to={...WEATHER[current]},blend=1
  const rollDuration=()=>WEATHER_MIN+random()*(WEATHER_MAX-WEATHER_MIN)
  let elapsed=0,duration=rollDuration()
  let wet=0,env,fastRain=false,rose=0
  let snowCover=0,slush=0,iceRisk=0,roadTemp=22,seed=317,stationTime=0
  const layerNow=()=>({cloud:env.cloud,rain:env.rain,wind:env.wind,snow:env.snowRate})
  const temperature=(snow,sun,rain)=>mix(22+sun*9-rain*6,2-10*snow,smoothstep(0,.2,snow))
  function settle(dt,snow,rain){
    const target=temperature(snow,env.sunPower,rain)+env.sunPower*3
    roadTemp+=(target-roadTemp)*-Math.expm1(-dt/6)
    if(!(snow||snowCover||iceRisk||slush))return
    const thaw=Math.max(0,roadTemp)*.003+env.sunPower*.008+rain*.022
    const fresh=snow*(1-snowCover)*.055
    const melt=Math.min(snowCover,dt*(thaw+.011)*snowCover)
    snowCover=clamp(snowCover+dt*fresh-melt,0,1)
    const frozen=Math.min(wet,dt*Math.max(0,-roadTemp)*.016*wet)
    const water=Math.min(iceRisk,dt*thaw*iceRisk)
    iceRisk=clamp(iceRisk+frozen-water-dt*.006*iceRisk,0,1)
    slush=clamp(slush+1.9*melt+water-dt*(.053+thaw)*slush,0,1)
    wet=clamp(wet+.72*melt+water-frozen,0,1)
    if(!snow&&snowCover+slush+iceRisk<.001)snowCover=slush=iceRisk=0
  }
  function pick(exclude){
    const pool=snowEnabled?WINTER:NORMAL
    const options=ORDER.slice(0,pool.length).filter(k=>k!==exclude),weights=options.map(k=>pool[ORDER.indexOf(k)])
    let roll=random()*weights.reduce((a,b)=>a+b,0)
    for(let i=0;i<options.length;i++){roll-=weights[i];if(roll<=0)return options[i]}
    return options.at(-1)
  }
  function measure(){
    const t=smoothstep(0,1,blend)
    const cloud=mix(from.cloud,to.cloud,t),rain=mix(from.rain,to.rain,t),wind=mix(from.wind,to.wind,t)
    const snowRate=mix(from.snow,to.snow,t)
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
    const warm=mix3(skyTint,rose?[1.08,.81,.90]:[1.09,.84,.68],twilight*.67)
    const dark=1-smoothstep(.012,.16,elev),rainy=smoothstep(.025,.19,rain+snowRate),lamp=Math.max(dark,rainy)
    const fogDay=mix3([.77,.854,.935],[.475,.523,.59],clamp(cloud*.54+rain*.51,0,1))
    const horizon=mix3([.057,.081,.137],fogDay,day)
    const fogColor=mix3(horizon,rose?[.88,.55,.61]:[.88,.554,.374],twilight*.66)
    const transmission=direct*(1-.94*cloud**1.8)*(1-.55*rain)
    const fogExtinction=.0102*smoothstep(.25,1,rain)+.014*snowRate**1.23
    return {
      time,weather:current,label:WEATHER[current].label,
      cloud,rain,wind,wet,
      snowRate,snowCover,iceRisk,roadTemp,slush,seed,airTemp:temperature(snowRate,transmission,rain),
      visibility:Math.min(1000,1.73/Math.max(.001,fogExtinction)),fogExtinction,
      sunDir:[raw[0]/len,raw[1]/len,raw[2]/len],sunElevation:elev,
      day,night,dusk,rose,lightLevel,skyTint:warm,
      sunIntensity:2.47*transmission,
      sunColor:mix3([1,.95,.895],rose?[1,.52,.43]:[1,.535,.24],twilight),
      hemiIntensity:(.47+.51*day)*(1+.19*cloud-.25*rain),
      hemiSky:mix3(mix3([.32,.43,.69],mix3([.823,.907,1],[.84,.86,.92],cloud),day),rose?[.86,.58,.80]:[.86,.66,.60],twilight*.5),
      hemiGround:mix3([.15,.17,.23],[.41,.37,.35],day),
      envIntensity:(.4+.51*day)*(1-.33*cloud),
      // Rain extinction in inverse metres, independent of the graphics draw distance.
      fogColor:mix3(fogColor,[.78,.84,.92],snowRate*day*.62),rainFog:fogExtinction,
      sunPower:transmission,
      lamp,lightsOn:lamp>.04,
      fixedTime:timeLocked,fixedWeather:weatherLocked,
    }
  }
  env=measure()
  function advance(dt=0,follower=false){
    // Long jumps in replays must drain meltwater and cool the surface in the
    // same order as normal updates. Keep the old dry/rain clock unchanged.
    if(dt>.1&&(from.snow||to.snow||snowCover||iceRisk||slush)){
      while(dt>.1){advance(.1,follower);dt-=.1}
    }
    if(dt>0){
      if(!timeLocked){
        const before=time
        time=(time+dt/DAY_SECONDS)%1
        // Alternate at noon and midnight, when neither horizon is lit.
        if(before<.5&&time>=.5||time<before)rose=1-rose
      }
      if(weatherLocked){
        elapsed=0
        wet+=(0-wet)*(1-Math.exp(-dt/24))
      }else{
        elapsed+=dt
        blend=Math.min(1,blend+dt/(to.rain>from.rain?(fastRain?.72:2.4):6))
        if(!follower&&elapsed>=duration){
          from=layerNow()
          current=pick(current);to={...WEATHER[current]}
          blend=0;elapsed=0;duration=rollDuration();fastRain=false
        }
        // Water follows the visible rain, not the next forecast. Evaporation
        // takes longer under clouds and after sundown.
        const targetWet=clamp(mix(from.rain,to.rain,smoothstep(0,1,blend))*1.12,0,1)
        const dryTime=31-13*env.sunPower-4*env.wind
        wet+=(targetWet-wet)*(1-Math.exp(-dt/(targetWet>wet?3:dryTime)))
        stationTime+=dt
        const t=smoothstep(0,1,blend)
        while(stationTime>=.1){settle(.1,mix(from.snow,to.snow,t),targetWet);stationTime-=.1}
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
  function setMoment(key){
    if(timeLocked||!Object.hasOwn(MOMENTS,key))return env
    time=MOMENTS[key].time;rose=MOMENTS[key].rose??rose
    env=measure()
    return env
  }
  // The HUD steps through the choices in order. Natural changes stay random.
  function cycleWeather(winter=false){
    return changeWeather(ORDER[(ORDER.indexOf(current)+1)%(winter||WEATHER[current].snow?ORDER.length:5)])
  }
  function randomizeWeather(){return weatherLocked?env:changeWeather(pick(current),false)}
  function changeWeather(choice,manual=true){
    if(weatherLocked||!Object.hasOwn(WEATHER,choice))return env
    if(manual)snowEnabled=!!WEATHER[choice].snow
    from=layerNow()
    current=choice;to={...WEATHER[current]}
    fastRain=manual&&to.rain>from.rain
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
      snowEnabled=false
      if(!wasWeather||current!=='clear'||to.rain>0||blend<1){
        current='clear';from={...WEATHER.clear};to={...WEATHER.clear};blend=1;elapsed=0;duration=rollDuration();wet=0
        snowCover=slush=iceRisk=stationTime=0;roadTemp=22
      }
    }else if(wasWeather){
      from=layerNow()
      current='clear';to={...WEATHER.clear};blend=1;elapsed=0;duration=rollDuration()
    }
    env=measure()
    return env
  }
  function snapshot(){
    return {winter:1,rose,snowEnabled,seed,snowCover,iceRisk,roadTemp,slush,stationTime,time,current,from:{...from},to:{...to},fastRain,blend,elapsed,duration,wet,fixedTime:timeLocked,fixedWeather:weatherLocked}
  }
  function applySnapshot(state){
    if(!state||typeof state!=='object')return env
    rose=state.rose?1:0
    if(Number.isFinite(state.time))time=((state.time%1)+1)%1
    const sane=(x,a=0,b=1,d=0)=>Number.isFinite(x)?clamp(x,a,b):d
    const layer=p=>({cloud:sane(p.cloud),rain:sane(p.rain),wind:sane(p.wind),snow:sane(p.snow)})
    snowCover=sane(state.snowCover);iceRisk=sane(state.iceRisk);slush=sane(state.slush)
    roadTemp=sane(state.roadTemp,-20,60,22);stationTime=sane(state.stationTime,0,.1);seed=sane(state.seed,0,65535,317)
    if(state.current&&!Object.hasOwn(WEATHER,state.current)){
      current='cloudy';from=layer(WEATHER.cloudy);to={...from}
    }else{
      if(state.current)current=state.current
      from=layer(state.from||WEATHER[current]);to=layer(state.to||WEATHER[current])
    }
    fastRain=state.fastRain===true
    if(Number.isFinite(state.blend))blend=clamp(state.blend,0,1)
    if(Number.isFinite(state.elapsed))elapsed=Math.max(0,state.elapsed)
    if(Number.isFinite(state.duration))duration=clamp(state.duration,WEATHER_MIN,WEATHER_MAX)
    if(Number.isFinite(state.wet))wet=clamp(state.wet,0,1)
    timeLocked=!!state.fixedTime;weatherLocked=!!state.fixedWeather
    snowEnabled=!weatherLocked&&(state.snowEnabled===true||!!WEATHER[current].snow)
    env=measure()
    return env
  }
  return {advance,randomizeTime,setMoment,cycleWeather,changeWeather,randomizeWeather,setFixed,snapshot,applySnapshot,get env(){return env},get fixedTime(){return timeLocked},get fixedWeather(){return weatherLocked}}
}
